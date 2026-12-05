-- =====================================================================
-- Migration 006: Date Range (Between Date) Support for Common Activities
-- Adds `end_date` to `public.activities` so a single activity/task/meeting
-- can span from `activity_date` to `end_date` cleanly.
-- =====================================================================

alter table public.activities
  add column if not exists end_date date;

update public.activities
   set end_date = activity_date
 where end_date is null;

alter table public.activities
  alter column end_date set not null;

alter table public.activities
  drop constraint if exists chk_activities_end_date;

alter table public.activities
  add constraint chk_activities_end_date check (end_date >= activity_date);

create index if not exists idx_activities_range
  on public.activities (activity_date, end_date, id)
  where deleted_at is null;
