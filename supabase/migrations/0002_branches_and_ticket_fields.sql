-- =====================================================================
-- Migration 002: Master Branches + Ticket Branch, Drive Link & Optional Total
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. branches (Master table for ticket branch dropdown)
-- ---------------------------------------------------------------------
create table if not exists public.branches (
  id            bigint generated always as identity primary key,
  name          varchar(100) not null,
  is_published  boolean not null default true,
  created_by    bigint not null references public.admins(id) on delete restrict,
  updated_by    bigint null references public.admins(id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  deleted_at    timestamptz null
);

create unique index if not exists uq_branches_name
  on public.branches (lower(name))
  where deleted_at is null;

create index if not exists idx_branches_active
  on public.branches (is_published, deleted_at, name);

create index if not exists idx_branches_created_by on public.branches (created_by);
create index if not exists idx_branches_updated_by on public.branches (updated_by);

drop trigger if exists trg_branches_updated_at on public.branches;
create trigger trg_branches_updated_at
  before update on public.branches
  for each row execute function public.set_updated_at();

grant select, insert, update, delete on public.branches to authenticated;
grant usage, select on all sequences in schema public to authenticated;

alter table public.branches enable row level security;

drop policy if exists "branches_admin_all" on public.branches;
create policy "branches_admin_all" on public.branches
  for all to authenticated
  using (exists (select 1 from public.admins a where a.auth_user_id = (select auth.uid()) and a.is_active = true))
  with check (exists (select 1 from public.admins a where a.auth_user_id = (select auth.uid()) and a.is_active = true));

-- ---------------------------------------------------------------------
-- 2. tickets: add branch_id, drive_link, and allow total_amount = 0 as open
-- ---------------------------------------------------------------------
alter table public.tickets
  add column if not exists branch_id bigint null references public.branches(id) on delete set null,
  add column if not exists drive_link varchar(500) null;

create index if not exists idx_tickets_branch_id on public.tickets (branch_id);

alter table public.tickets
  alter column total_amount set default 0;

alter table public.tickets drop constraint if exists chk_tickets_status;
alter table public.tickets add constraint chk_tickets_status
  check (
    status in ('open', 'paid')
    and (
      (status = 'paid' and total_amount > 0 and balance_amount = 0)
      or (status = 'open' and (total_amount = 0 or balance_amount > 0))
    )
  );

-- ---------------------------------------------------------------------
-- 3. Update ticket RPCs for branch_id, drive_link, optional total_amount
-- ---------------------------------------------------------------------
drop function if exists public.create_ticket_with_payment(text, text, text, numeric, numeric, text, date);
create or replace function public.create_ticket_with_payment(
  p_name text,
  p_mobile_no text,
  p_application_no text,
  p_total_amount numeric default 0,
  p_advance_amount numeric default 0,
  p_address text default null,
  p_ticket_date date default current_date,
  p_branch_id bigint default null,
  p_drive_link text default null
)
returns public.tickets
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_admin_id bigint := public.current_admin_id();
  v_tot numeric(10,2) := round(coalesce(p_total_amount, 0)::numeric, 2);
  v_adv numeric(10,2) := round(coalesce(p_advance_amount, 0)::numeric, 2);
  v_bal numeric(10,2) := round((v_tot - v_adv)::numeric, 2);
  v_paid boolean := (v_tot > 0) and (v_bal <= 0);
  v_drive text := nullif(trim(coalesce(p_drive_link, '')), '');
  v_row public.tickets;
begin
  if v_admin_id is null then
    raise exception 'Unauthenticated' using errcode = '42501';
  end if;

  if p_branch_id is not null and not exists (
    select 1 from public.branches where id = p_branch_id and deleted_at is null
  ) then
    raise exception 'INVALID_BRANCH: Selected branch was not found.' using errcode = 'P0001';
  end if;

  insert into public.tickets (
    name, mobile_no, application_no, total_amount, advance_amount, balance_amount,
    address, ticket_date, branch_id, drive_link, status, closed_at, created_by
  ) values (
    trim(p_name),
    trim(p_mobile_no),
    trim(p_application_no),
    v_tot,
    v_adv,
    greatest(0, v_bal),
    nullif(trim(coalesce(p_address, '')), ''),
    p_ticket_date,
    p_branch_id,
    v_drive,
    case when v_paid then 'paid' else 'open' end,
    case when v_paid then now() else null end,
    v_admin_id
  )
  returning * into v_row;

  select * into v_row from public.tickets where id = v_row.id;

  if v_adv > 0 then
    insert into public.ticket_payments (ticket_id, amount, paid_on, method, note, created_by)
    values (v_row.id, v_adv, p_ticket_date, 'cash', case when v_paid then 'Paid in full' else 'Advance' end, v_admin_id);
  end if;

  insert into public.audit_logs (admin_id, action, entity, entity_id, new_values)
  values (v_admin_id, 'create', 'ticket', v_row.id, to_jsonb(v_row));

  return v_row;
end;
$$;

drop function if exists public.update_ticket_safe(bigint, text, text, text, numeric, text, date);
create or replace function public.update_ticket_safe(
  p_id bigint,
  p_name text,
  p_mobile_no text,
  p_application_no text,
  p_total_amount numeric default 0,
  p_address text default null,
  p_ticket_date date default current_date,
  p_branch_id bigint default null,
  p_drive_link text default null
)
returns public.tickets
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_admin_id bigint := public.current_admin_id();
  v_old public.tickets;
  v_new public.tickets;
  v_tot numeric(10,2) := round(coalesce(p_total_amount, 0)::numeric, 2);
  v_paid_so_far numeric(10,2);
  v_bal numeric(10,2);
  v_paid_now boolean;
  v_drive text := nullif(trim(coalesce(p_drive_link, '')), '');
begin
  if v_admin_id is null then
    raise exception 'Unauthenticated' using errcode = '42501';
  end if;

  select * into v_old
  from public.tickets
  where id = p_id and deleted_at is null
  for update;

  if not found then
    raise exception 'Ticket not found' using errcode = 'P0002';
  end if;

  if v_old.status = 'paid' then
    raise exception 'LOCKED: This ticket is fully paid and locked.' using errcode = 'P0001';
  end if;

  if p_branch_id is not null and not exists (
    select 1 from public.branches where id = p_branch_id and deleted_at is null
  ) then
    raise exception 'INVALID_BRANCH: Selected branch was not found.' using errcode = 'P0001';
  end if;

  select coalesce(sum(amount), 0)::numeric(10,2) into v_paid_so_far
  from public.ticket_payments
  where ticket_id = p_id;

  if v_tot < v_paid_so_far then
    raise exception 'MIN_TOTAL: Total cannot be less than the amount already paid (Rs. %)', to_char(v_paid_so_far, 'FM999999990.00') using errcode = 'P0001';
  end if;

  v_bal := round((v_tot - v_paid_so_far)::numeric, 2);
  v_paid_now := (v_tot > 0) and (v_bal <= 0);

  update public.tickets set
    name = trim(p_name),
    mobile_no = trim(p_mobile_no),
    application_no = trim(p_application_no),
    total_amount = v_tot,
    advance_amount = v_paid_so_far,
    balance_amount = greatest(0, v_bal),
    address = nullif(trim(coalesce(p_address, '')), ''),
    ticket_date = p_ticket_date,
    branch_id = p_branch_id,
    drive_link = v_drive,
    status = case when v_paid_now then 'paid' else 'open' end,
    closed_at = case when v_paid_now then coalesce(v_old.closed_at, now()) else null end,
    updated_by = v_admin_id
  where id = p_id
  returning * into v_new;

  insert into public.audit_logs (admin_id, action, entity, entity_id, old_values, new_values)
  values (v_admin_id, 'update', 'ticket', p_id, to_jsonb(v_old), to_jsonb(v_new));

  return v_new;
end;
$$;

create or replace function public.add_ticket_payment(
  p_ticket_id bigint,
  p_amount numeric,
  p_paid_on date,
  p_method text,
  p_note text
)
returns public.tickets
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_admin_id bigint := public.current_admin_id();
  v_t public.tickets;
  v_amt numeric(10,2) := round(p_amount::numeric, 2);
  v_paid_sum numeric(10,2);
  v_bal numeric(10,2);
  v_paid_now boolean;
  v_pid bigint;
begin
  if v_admin_id is null then
    raise exception 'Unauthenticated' using errcode = '42501';
  end if;

  select * into v_t
  from public.tickets
  where id = p_ticket_id and deleted_at is null
  for update;

  if not found then
    raise exception 'Ticket not found' using errcode = 'P0002';
  end if;

  if v_t.status = 'paid' then
    raise exception 'LOCKED: This ticket is fully paid and locked.' using errcode = 'P0001';
  end if;

  if v_t.total_amount <= 0 then
    raise exception 'NO_TOTAL: Set a total amount on this ticket before adding payments.' using errcode = 'P0001';
  end if;

  if v_amt <= 0 or v_amt > v_t.balance_amount then
    raise exception 'AMOUNT_EXCEEDS: Amount cannot exceed balance (Rs. %)', to_char(v_t.balance_amount, 'FM999999990.00') using errcode = 'P0001';
  end if;

  insert into public.ticket_payments (ticket_id, amount, paid_on, method, note, created_by)
  values (p_ticket_id, v_amt, p_paid_on, p_method, nullif(trim(coalesce(p_note, '')), ''), v_admin_id)
  returning id into v_pid;

  select coalesce(sum(amount), 0)::numeric(10,2) into v_paid_sum
  from public.ticket_payments
  where ticket_id = p_ticket_id;

  v_bal := round((v_t.total_amount - v_paid_sum)::numeric, 2);
  v_paid_now := (v_t.total_amount > 0) and (v_bal <= 0);

  update public.tickets set
    advance_amount = v_paid_sum,
    balance_amount = greatest(0, v_bal),
    status = case when v_paid_now then 'paid' else 'open' end,
    closed_at = case when v_paid_now then coalesce(v_t.closed_at, now()) else null end,
    updated_by = v_admin_id
  where id = p_ticket_id
  returning * into v_t;

  insert into public.audit_logs (admin_id, action, entity, entity_id, new_values)
  values (v_admin_id, 'create', 'ticket_payment', v_pid, jsonb_build_object('ticket_id', p_ticket_id, 'amount', v_amt, 'paid_on', p_paid_on, 'method', p_method));

  return v_t;
end;
$$;

create or replace function public.remove_ticket_payment(
  p_ticket_id bigint,
  p_payment_id bigint
)
returns public.tickets
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_admin_id bigint := public.current_admin_id();
  v_t public.tickets;
  v_p public.ticket_payments;
  v_paid_sum numeric(10,2);
  v_bal numeric(10,2);
  v_paid_now boolean;
begin
  if v_admin_id is null then
    raise exception 'Unauthenticated' using errcode = '42501';
  end if;

  select * into v_t
  from public.tickets
  where id = p_ticket_id and deleted_at is null
  for update;

  if not found then
    raise exception 'Ticket not found' using errcode = 'P0002';
  end if;

  if v_t.status = 'paid' then
    raise exception 'LOCKED: This ticket is fully paid and locked.' using errcode = 'P0001';
  end if;

  delete from public.ticket_payments
  where id = p_payment_id and ticket_id = p_ticket_id
  returning * into v_p;

  if not found then
    raise exception 'Payment not found' using errcode = 'P0002';
  end if;

  select coalesce(sum(amount), 0)::numeric(10,2) into v_paid_sum
  from public.ticket_payments
  where ticket_id = p_ticket_id;

  v_bal := round((v_t.total_amount - v_paid_sum)::numeric, 2);
  v_paid_now := (v_t.total_amount > 0) and (v_bal <= 0);

  update public.tickets set
    advance_amount = v_paid_sum,
    balance_amount = greatest(0, v_bal),
    status = case when v_paid_now then 'paid' else 'open' end,
    closed_at = case when v_paid_now then coalesce(v_t.closed_at, now()) else null end,
    updated_by = v_admin_id
  where id = p_ticket_id
  returning * into v_t;

  insert into public.audit_logs (admin_id, action, entity, entity_id, old_values)
  values (v_admin_id, 'delete', 'ticket_payment', p_payment_id, to_jsonb(v_p));

  return v_t;
end;
$$;

grant execute on function public.create_ticket_with_payment(text, text, text, numeric, numeric, text, date, bigint, text) to authenticated;
grant execute on function public.update_ticket_safe(bigint, text, text, text, numeric, text, date, bigint, text) to authenticated;
grant execute on function public.add_ticket_payment(bigint, numeric, date, text, text) to authenticated;
grant execute on function public.remove_ticket_payment(bigint, bigint) to authenticated;
