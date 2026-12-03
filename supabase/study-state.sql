create table if not exists public.study_state (
  user_id uuid not null references auth.users(id) on delete cascade,
  key text not null check (length(key) between 1 and 240 and key ~ '^(topic:|done-topics(-v2)?$|practice:|quiz-history:)'),
  value jsonb not null,
  primary key (user_id, key)
);

alter table public.study_state enable row level security;
revoke all on public.study_state from anon;
grant select, insert, update on public.study_state to authenticated;

create policy "users read own progress" on public.study_state for select
  to authenticated using ((select auth.uid()) = user_id);
create policy "users create own progress" on public.study_state for insert
  to authenticated with check ((select auth.uid()) = user_id);
create policy "users update own progress" on public.study_state for update
  to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
