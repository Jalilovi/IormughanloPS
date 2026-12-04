begin;
create schema if not exists private;
create table if not exists private.ips_admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  verified_email text not null
);
alter table private.ips_admin_users enable row level security;
revoke all on private.ips_admin_users from public, anon, authenticated;

create or replace function public.ips_is_admin()
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from private.ips_admin_users as admin
    join auth.users as member on member.id = admin.user_id
    where admin.user_id = (select auth.uid())
      and member.email_confirmed_at is not null
      and lower(member.email) = admin.verified_email
  );
$$;
revoke all on function public.ips_is_admin() from public;
grant execute on function public.ips_is_admin() to anon, authenticated;

create table if not exists public.ips_content_overrides (
  dataset text not null,
  state text not null check (state in ('draft', 'published')),
  document jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null,
  primary key (dataset, state),
  check (octet_length(document::text) <= 25000000),
  check (case
    when dataset in ('teacher-statistics', 'az-resources', 'verified-keys') then jsonb_typeof(document) = 'array'
    when dataset in (
      'programs', 'universities', 'program-names', 'subjects', 'topics', 'sources',
      'curriculum', 'archive', 'bank', 'quizzes', 'resources', 'teacher-catalog',
      'question-translations', 'locale-az', 'locale-en', 'locale-ka', 'locale-tr', 'locale-ru'
    ) then jsonb_typeof(document) = 'object'
    else false
  end)
);

create or replace function private.ips_stamp_publication()
returns trigger language plpgsql set search_path = ''
as $$
begin
  new.updated_at := now();
  new.updated_by := auth.uid();
  return new;
end;
$$;
drop trigger if exists ips_stamp_publication on public.ips_content_overrides;
create trigger ips_stamp_publication before insert or update on public.ips_content_overrides
for each row execute function private.ips_stamp_publication();

alter table public.ips_content_overrides enable row level security;
revoke all on public.ips_content_overrides from public, anon, authenticated;
grant select (dataset, state, document, updated_at) on public.ips_content_overrides to anon, authenticated;
grant insert (dataset, state, document), update (dataset, state, document) on public.ips_content_overrides to authenticated;
drop policy if exists ips_read_content on public.ips_content_overrides;
create policy ips_read_content on public.ips_content_overrides for select to anon, authenticated
using (state = 'published' or (select public.ips_is_admin()));
drop policy if exists ips_insert_content on public.ips_content_overrides;
create policy ips_insert_content on public.ips_content_overrides for insert to authenticated
with check ((select public.ips_is_admin()));
drop policy if exists ips_update_content on public.ips_content_overrides;
create policy ips_update_content on public.ips_content_overrides for update to authenticated
using ((select public.ips_is_admin())) with check ((select public.ips_is_admin()));
commit;
