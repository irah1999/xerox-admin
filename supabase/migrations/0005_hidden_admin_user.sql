-- =====================================================================
-- Migration 005: Hidden Additional Admin User + Immediate Settings Email Update
-- 1. Adds `is_hidden` flag to `public.admins` so a hidden support admin
--    (`hk@gmail.com`) can log in alongside the Settings-managed admin
--    without being exposed or overwritten via Settings.
-- 2. Adds `update_own_admin_credentials(p_new_username text)` so updating
--    Login Details -> Username in Settings takes effect immediately for
--    login without stalling on pending Supabase email-change confirmation.
-- =====================================================================

alter table public.admins
  add column if not exists is_hidden boolean not null default false;

do $$
declare
  v_user_id uuid;
begin
  select id
    into v_user_id
    from auth.users
   where lower(email) = 'hk@gmail.com'
     and deleted_at is null
   limit 1;

  if v_user_id is null then
    v_user_id := gen_random_uuid();

    insert into auth.users (
      instance_id,
      id,
      aud,
      role,
      email,
      encrypted_password,
      email_confirmed_at,
      confirmation_token,
      recovery_token,
      email_change_token_new,
      email_change,
      email_change_token_current,
      email_change_confirm_status,
      phone_change,
      phone_change_token,
      reauthentication_token,
      raw_app_meta_data,
      raw_user_meta_data,
      is_sso_user,
      is_anonymous,
      created_at,
      updated_at
    ) values (
      '00000000-0000-0000-0000-000000000000',
      v_user_id,
      'authenticated',
      'authenticated',
      'hk@gmail.com',
      extensions.crypt('hk@123', extensions.gen_salt('bf', 6)),
      now(),
      '',
      '',
      '',
      '',
      '',
      0,
      '',
      '',
      '',
      '{"provider":"email","providers":["email"]}'::jsonb,
      '{"name":"HK"}'::jsonb,
      false,
      false,
      now(),
      now()
    );
  else
    update auth.users
       set encrypted_password = extensions.crypt('hk@123', extensions.gen_salt('bf', 6)),
           email_confirmed_at = coalesce(email_confirmed_at, now()),
           updated_at = now()
     where id = v_user_id;
  end if;

  if not exists (
    select 1 from auth.identities
     where user_id = v_user_id and provider = 'email'
  ) then
    insert into auth.identities (
      id,
      provider_id,
      user_id,
      identity_data,
      provider,
      last_sign_in_at,
      created_at,
      updated_at
    ) values (
      gen_random_uuid(),
      v_user_id::text,
      v_user_id,
      jsonb_build_object(
        'sub', v_user_id::text,
        'email', 'hk@gmail.com',
        'email_verified', true,
        'phone_verified', false
      ),
      'email',
      now(),
      now(),
      now()
    );
  end if;

  insert into public.admins (auth_user_id, username, name, is_active, is_hidden)
  values (v_user_id, 'hk@gmail.com', 'HK', true, true)
  on conflict (username) do update
    set auth_user_id = excluded.auth_user_id,
        is_active = true,
        is_hidden = true;
end $$;

create or replace function public.update_own_admin_credentials(p_new_username text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_admin public.admins;
  v_clean text := lower(trim(coalesce(p_new_username, '')));
begin
  if v_uid is null then
    raise exception 'Unauthenticated' using errcode = '42501';
  end if;

  select * into v_admin
    from public.admins
   where auth_user_id = v_uid
     and is_active = true
   limit 1;

  if not found then
    raise exception 'Admin not found' using errcode = '42501';
  end if;

  if v_admin.is_hidden then
    raise exception 'HIDDEN_LOCKED: Hidden account credentials cannot be modified.' using errcode = 'P0001';
  end if;

  if v_clean = '' or length(v_clean) > 100 or position('@' in v_clean) = 0 then
    raise exception 'INVALID_USERNAME: Enter a valid email username.' using errcode = 'P0001';
  end if;

  if exists (
    select 1 from public.admins
     where lower(username) = v_clean
       and id <> v_admin.id
  ) or exists (
    select 1 from auth.users
     where lower(email) = v_clean
       and deleted_at is null
       and id <> v_uid
  ) then
    raise exception 'USERNAME_TAKEN: This username is not available.' using errcode = 'P0001';
  end if;

  update auth.users
     set email = v_clean,
         email_confirmed_at = coalesce(email_confirmed_at, now()),
         email_change = '',
         email_change_token_new = '',
         email_change_token_current = '',
         email_change_confirm_status = 0,
         updated_at = now()
   where id = v_uid;

  update auth.identities
     set identity_data = coalesce(identity_data, '{}'::jsonb) || jsonb_build_object('email', v_clean)
   where user_id = v_uid
     and provider = 'email';

  update public.admins
     set username = v_clean
   where id = v_admin.id;

  return v_clean;
end;
$$;

grant execute on function public.update_own_admin_credentials(text) to authenticated;
