-- =====================================================================
-- Migration 004: Activity / Meetings Calendar Planner
-- =====================================================================

create table if not exists public.activities (
  id             bigint generated always as identity primary key,
  activity_date  date not null,
  start_time     varchar(20) null,
  title          varchar(150) not null,
  description    varchar(1000) null,
  category       varchar(20) not null default 'activity' check (category in ('activity', 'meeting', 'reminder', 'task')),
  color          varchar(15) not null default 'blue' check (color in ('blue', 'green', 'red', 'amber', 'purple')),
  is_completed   boolean not null default false,
  created_by     bigint not null references public.admins(id) on delete restrict,
  updated_by     bigint null references public.admins(id) on delete set null,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  deleted_at     timestamptz null
);

create index if not exists idx_activities_date
  on public.activities (activity_date, id)
  where deleted_at is null;

create index if not exists idx_activities_created_by on public.activities (created_by);
create index if not exists idx_activities_updated_by on public.activities (updated_by);

drop trigger if exists trg_activities_updated_at on public.activities;
create trigger trg_activities_updated_at
  before update on public.activities
  for each row execute function public.set_updated_at();

revoke all on public.activities from anon;
grant select, insert, update, delete on public.activities to authenticated;
grant usage, select on all sequences in schema public to authenticated;

alter table public.activities enable row level security;

drop policy if exists "activities_admin_all" on public.activities;
create policy "activities_admin_all" on public.activities
  for all to authenticated
  using (exists (select 1 from public.admins a where a.auth_user_id = (select auth.uid()) and a.is_active = true))
  with check (exists (select 1 from public.admins a where a.auth_user_id = (select auth.uid()) and a.is_active = true));
