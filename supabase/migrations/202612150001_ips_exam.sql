-- V1 study-state.sql and content-admin.sql are prerequisites. Apply to a test project first.
begin;
alter table public.study_state add constraint ips_value_limit check (
  octet_length(value::text)<=600000 and
  case when key like 'topic:%' then jsonb_typeof(value)='boolean'
       when key like 'quiz-history:%' then jsonb_typeof(value)='object' and
         jsonb_typeof(value->'score')='number' and jsonb_typeof(value->'total')='number'
         and (value->>'score')::numeric between 0 and (value->>'total')::numeric
         and (value->>'total')::numeric<=10000
       when key like 'done-topics%' then jsonb_typeof(value)='array'
       when key like 'practice:saved:%' then jsonb_typeof(value) in ('string','boolean')
       else jsonb_typeof(value) in ('array','object') end is true
) not valid;

-- Provisioning is a trusted DB operation. No grants to edit roles, assignments, keys or scores.
create table private.ips_teachers(
 id uuid primary key references auth.users(id) on delete cascade
);
create table private.ips_assignments(
 id uuid primary key default gen_random_uuid(),
 teacher uuid not null references private.ips_teachers on delete cascade,
 student uuid not null references auth.users on delete cascade,
 title text not null check(length(title) between 1 and 180),
 seconds integer not null check(seconds between 30 and 18000),
 questions jsonb not null check(jsonb_typeof(questions)='array' and jsonb_array_length(questions) between 1 and 200 and octet_length(questions::text)<300000),
 answer_key jsonb not null check(jsonb_typeof(answer_key)='array' and jsonb_array_length(answer_key)=jsonb_array_length(questions)),
 check(teacher<>student)
);
create table private.ips_sessions(
 assignment uuid primary key references private.ips_assignments on delete cascade,
 started timestamptz not null, deadline timestamptz not null,
 answers jsonb not null default '{}', revision integer not null default 0,
 finished timestamptz, score integer
);
create table private.ips_operations(
 assignment uuid references private.ips_sessions on delete cascade,
 operation uuid, primary key(assignment,operation)
);
alter table private.ips_teachers enable row level security;
alter table private.ips_assignments enable row level security;
alter table private.ips_sessions enable row level security;
alter table private.ips_operations enable row level security;
revoke all on private.ips_teachers,private.ips_assignments,private.ips_sessions,private.ips_operations from public,anon,authenticated;

create function public.ips_exam(exam uuid,action text default 'read',operation uuid default null,
  expected integer default null, response jsonb default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  a private.ips_assignments;
  s private.ips_sessions;
  moment timestamptz;
  result jsonb;
  is_student boolean;
begin
  select * into a from private.ips_assignments
    where id=exam and auth.uid() in (student,teacher) for update;
  if not found then raise exception 'Unavailable' using errcode='42501'; end if;
  is_student := auth.uid()=a.student;
  if action is null or action not in ('read','start','save','submit') or (not is_student and action<>'read')
    then raise exception 'Unavailable' using errcode='42501'; end if;
  moment := clock_timestamp();
  if action='start' then
    insert into private.ips_sessions(assignment,started,deadline)
      values(exam,moment,moment+make_interval(secs=>a.seconds)) on conflict do nothing;
  end if;
  select * into s from private.ips_sessions where assignment=exam;
  if s.started is null and action<>'read' then raise exception 'Start first'; end if;
  if action='save' and s.finished is null and moment<s.deadline and
      not exists(select 1 from private.ips_operations o where o.assignment=exam and o.operation=ips_exam.operation) then
    if expected is distinct from s.revision or operation is null or s.revision>=2000
       then raise exception 'Refresh attempt'; end if;
    if jsonb_typeof(response) is distinct from 'object' or octet_length(response::text)>5000
       then raise exception 'Invalid answers'; end if;
    if exists(select from jsonb_each(response) x where
       x.key !~ '^(0|[1-9][0-9]{0,2})$' or x.key::integer>=jsonb_array_length(a.questions)
       or x.value::text !~ '^[0-9]$' or (x.value::text)::int>=jsonb_array_length(a.questions->(x.key::int)->'options'))
       then raise exception 'Invalid answers'; end if;
    insert into private.ips_operations values(exam,operation);
    update private.ips_sessions set answers=response, revision=revision+1 where assignment=exam returning * into s;
  end if;
  if s.started is not null and s.finished is null and (moment>=s.deadline or action='submit') then
    update private.ips_sessions set finished=least(moment,s.deadline),score=(
      select count(*) from jsonb_array_elements(a.answer_key) with ordinality k(answer,n)
        where s.answers->((n-1)::text)=k.answer
    ) where assignment=exam returning * into s;
  end if;
  result:=jsonb_build_object('phase',case when s.started is null then 'Ready'
    when s.finished=s.deadline then 'Expired' when s.finished is not null then 'Completed' else 'InProgress' end,
    'title',a.title,'total',jsonb_array_length(a.questions),'seconds',a.seconds,'score',s.score,
    'remaining',greatest(0,ceil(extract(epoch from (s.deadline-moment)))),'revision',s.revision,'student',is_student);
  if is_student and s.started is not null and s.finished is null then
    result:=result || jsonb_build_object('answers',s.answers,'questions',(
      select jsonb_agg(jsonb_build_object('prompt',q->>'prompt','options',q->'options') order by n)
       from jsonb_array_elements(a.questions) with ordinality x(q,n)));
  end if;
  return result;
end $$;
revoke all on function public.ips_exam(uuid,text,uuid,integer,jsonb) from public,anon;
grant execute on function public.ips_exam(uuid,text,uuid,integer,jsonb) to authenticated;
commit;
