-- 0002_rls_and_rpcs.sql
-- RLS policies, helper membership aman, dan RPC transaksi atomik

-- Helper keanggotaan (SECURITY DEFINER dengan search_path aman)
create or replace function public.is_active_member()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles
    where id = auth.uid()
      and is_active = true
  );
$$;

create or replace function public.is_owner()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles
    where id = auth.uid()
      and is_active = true
      and role = 'owner'
  );
$$;

revoke all on function public.is_active_member() from public;
grant execute on function public.is_active_member() to authenticated;

revoke all on function public.is_owner() from public;
grant execute on function public.is_owner() to authenticated;

-- Aktifkan RLS di semua tabel
alter table public.profiles enable row level security;
alter table public.accounts enable row level security;
alter table public.account_slots enable row level security;
alter table public.access_logs enable row level security;
alter table public.notifications enable row level security;
alter table public.audit_logs enable row level security;

-- Policies: profiles
drop policy if exists "profiles_select_own_or_owner" on public.profiles;
create policy "profiles_select_own_or_owner"
  on public.profiles for select
  to authenticated
  using (
    (id = auth.uid() and is_active = true)
    or public.is_owner()
  );

-- Policies: accounts, account_slots, access_logs (hanya anggota aktif dapat membaca; mutasi lewat RPC)
drop policy if exists "accounts_select_active_member" on public.accounts;
create policy "accounts_select_active_member"
  on public.accounts for select
  to authenticated
  using (public.is_active_member());

drop policy if exists "account_slots_select_active_member" on public.account_slots;
create policy "account_slots_select_active_member"
  on public.account_slots for select
  to authenticated
  using (public.is_active_member());

drop policy if exists "access_logs_select_active_member" on public.access_logs;
create policy "access_logs_select_active_member"
  on public.access_logs for select
  to authenticated
  using (public.is_active_member());

-- Policies: notifications (hanya milik sendiri)
drop policy if exists "notifications_select_own" on public.notifications;
create policy "notifications_select_own"
  on public.notifications for select
  to authenticated
  using (public.is_active_member() and user_id = auth.uid());

drop policy if exists "notifications_update_own" on public.notifications;
create policy "notifications_update_own"
  on public.notifications for update
  to authenticated
  using (public.is_active_member() and user_id = auth.uid())
  with check (public.is_active_member() and user_id = auth.uid());

drop policy if exists "notifications_insert_own" on public.notifications;
create policy "notifications_insert_own"
  on public.notifications for insert
  to authenticated
  with check (public.is_active_member() and user_id = auth.uid());

-- Policies: audit_logs (hanya Owner dapat membaca; append-only lewat RPC)
drop policy if exists "audit_logs_select_owner" on public.audit_logs;
create policy "audit_logs_select_owner"
  on public.audit_logs for select
  to authenticated
  using (public.is_owner());

-- Pastikan hak SELECT aktif untuk authenticated dan cabut write langsung pada tabel bisnis
grant usage on schema public to authenticated;
grant select on public.profiles, public.accounts, public.account_slots, public.access_logs, public.notifications, public.audit_logs to authenticated;
grant insert, update (is_read) on public.notifications to authenticated;

revoke insert, update, delete on public.profiles from authenticated, anon;
revoke insert, update, delete on public.accounts from authenticated, anon;
revoke insert, update, delete on public.account_slots from authenticated, anon;
revoke insert, update, delete on public.access_logs from authenticated, anon;
revoke insert, update, delete on public.audit_logs from authenticated, anon;

-- Helper batas akhir langganan eksklusif (00:00 WIB hari berikutnya)
create or replace function public.account_expiration_exclusive_utc(p_expiration_date date)
returns timestamptz
language sql
immutable
as $$
  select ((p_expiration_date + 1)::timestamp at time zone 'Asia/Jakarta');
$$;

-- RPC 1: Buat akun + 5 slot dalam satu transaksi atomik
create or replace function public.create_account_with_slots(
  p_name text,
  p_email text,
  p_plan text,
  p_activation_date date,
  p_expiration_date date,
  p_status text,
  p_notes text default null
)
returns public.accounts
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor uuid := auth.uid();
  v_account public.accounts;
  v_i integer;
begin
  if not public.is_active_member() then
    raise exception 'FORBIDDEN: Keanggotaan tidak aktif atau belum login.' using errcode = '42501';
  end if;

  if p_expiration_date < p_activation_date then
    raise exception 'VALIDATION: Tanggal akhir harus >= tanggal aktivasi.' using errcode = '22023';
  end if;

  insert into public.accounts (
    name, email, plan, activation_date, expiration_date, slot_capacity, status, notes, created_by
  ) values (
    trim(p_name), lower(trim(p_email)), p_plan, p_activation_date, p_expiration_date, 5, p_status, nullif(trim(coalesce(p_notes, '')), ''), v_actor
  )
  returning * into v_account;

  for v_i in 1..5 loop
    insert into public.account_slots (account_id, slot_number)
    values (v_account.id, v_i);
  end loop;

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, changed_fields, metadata_redacted)
  values (
    v_actor,
    'CREATE_ACCOUNT',
    'account',
    v_account.id,
    jsonb_build_object('name', v_account.name, 'plan', v_account.plan, 'status', v_account.status),
    jsonb_build_object('slot_capacity', 5)
  );

  return v_account;
end;
$$;

revoke all on function public.create_account_with_slots(text, text, text, date, date, text, text) from public;
grant execute on function public.create_account_with_slots(text, text, text, date, date, text, text) to authenticated;

-- RPC 2: Update akun dengan lock & validasi jadwal aktif/mendatang
create or replace function public.update_account_safe(
  p_account_id uuid,
  p_name text,
  p_email text,
  p_plan text,
  p_activation_date date,
  p_expiration_date date,
  p_status text,
  p_notes text default null,
  p_expected_updated_at timestamptz default null
)
returns public.accounts
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor uuid := auth.uid();
  v_existing public.accounts;
  v_updated public.accounts;
  v_exp_end timestamptz;
  v_invalid_count integer;
begin
  if not public.is_active_member() then
    raise exception 'FORBIDDEN: Keanggotaan tidak aktif.' using errcode = '42501';
  end if;

  select * into v_existing
  from public.accounts
  where id = p_account_id and archived_at is null
  for update;

  if not found then
    raise exception 'NOT_FOUND: Akun tidak ditemukan.' using errcode = 'P0002';
  end if;

  if p_expected_updated_at is not null and v_existing.updated_at <> p_expected_updated_at then
    raise exception 'STALE: Data akun telah diubah oleh admin lain.' using errcode = '40001';
  end if;

  if p_expiration_date < p_activation_date then
    raise exception 'VALIDATION: Tanggal akhir harus >= tanggal aktivasi.' using errcode = '22023';
  end if;

  v_exp_end := public.account_expiration_exclusive_utc(p_expiration_date);

  -- Cek apakah ada jadwal non-arsip yang masih aktif/mendatang melebihi masa berlaku baru
  select count(*) into v_invalid_count
  from public.access_logs al
  join public.account_slots s on s.id = al.slot_id
  where s.account_id = p_account_id
    and al.deleted_at is null
    and al.logout_at > now()
    and al.logout_at > v_exp_end;

  if v_invalid_count > 0 then
    raise exception 'CONFLICT: Terdapat % jadwal aktif/mendatang yang melebihi tanggal akhir langganan baru.', v_invalid_count using errcode = '23514';
  end if;

  update public.accounts
  set
    name = trim(p_name),
    email = lower(trim(p_email)),
    plan = p_plan,
    activation_date = p_activation_date,
    expiration_date = p_expiration_date,
    status = p_status,
    notes = nullif(trim(coalesce(p_notes, '')), '')
  where id = p_account_id
  returning * into v_updated;

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, changed_fields)
  values (
    v_actor,
    'UPDATE_ACCOUNT',
    'account',
    v_updated.id,
    jsonb_build_object(
      'status_before', v_existing.status,
      'status_after', v_updated.status,
      'expiration_before', v_existing.expiration_date,
      'expiration_after', v_updated.expiration_date
    )
  );

  return v_updated;
end;
$$;

revoke all on function public.update_account_safe(uuid, text, text, text, date, date, text, text, timestamptz) from public;
grant execute on function public.update_account_safe(uuid, text, text, text, date, date, text, text, timestamptz) to authenticated;

-- RPC 3: Arsip akun (hanya jika tidak ada jadwal aktif/mendatang)
create or replace function public.archive_account_safe(p_account_id uuid)
returns public.accounts
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor uuid := auth.uid();
  v_existing public.accounts;
  v_active_logs integer;
  v_updated public.accounts;
begin
  if not public.is_active_member() then
    raise exception 'FORBIDDEN: Keanggotaan tidak aktif.' using errcode = '42501';
  end if;

  select * into v_existing
  from public.accounts
  where id = p_account_id and archived_at is null
  for update;

  if not found then
    raise exception 'NOT_FOUND: Akun tidak ditemukan atau sudah diarsip.' using errcode = 'P0002';
  end if;

  select count(*) into v_active_logs
  from public.access_logs al
  join public.account_slots s on s.id = al.slot_id
  where s.account_id = p_account_id
    and al.deleted_at is null
    and al.logout_at > now();

  if v_active_logs > 0 then
    raise exception 'CONFLICT: Akun masih memiliki % jadwal aktif atau mendatang.', v_active_logs using errcode = '23514';
  end if;

  update public.accounts
  set archived_at = now()
  where id = p_account_id
  returning * into v_updated;

  insert into public.audit_logs (actor_id, action, entity_type, entity_id)
  values (v_actor, 'ARCHIVE_ACCOUNT', 'account', v_updated.id);

  return v_updated;
end;
$$;

revoke all on function public.archive_account_safe(uuid) from public;
grant execute on function public.archive_account_safe(uuid) to authenticated;

-- RPC 4: Buat access_log atomik (lock akun + validasi status/expiry + GIST exclusion constraint)
create or replace function public.create_access_log_safe(
  p_slot_id uuid,
  p_customer_name text,
  p_whatsapp_number text,
  p_location text,
  p_package_type text,
  p_login_at timestamptz,
  p_logout_at timestamptz,
  p_notes text default null
)
returns public.access_logs
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor uuid := auth.uid();
  v_account public.accounts;
  v_exp_end timestamptz;
  v_log public.access_logs;
begin
  if not public.is_active_member() then
    raise exception 'FORBIDDEN: Keanggotaan tidak aktif.' using errcode = '42501';
  end if;

  if p_logout_at <= p_login_at then
    raise exception 'VALIDATION: Waktu logout harus lebih besar dari waktu login.' using errcode = '22023';
  end if;

  select a.* into v_account
  from public.account_slots s
  join public.accounts a on a.id = s.account_id
  where s.id = p_slot_id
  for update of a;

  if not found or v_account.archived_at is not null then
    raise exception 'NOT_FOUND: Slot atau akun tidak ditemukan.' using errcode = 'P0002';
  end if;

  v_exp_end := public.account_expiration_exclusive_utc(v_account.expiration_date);

  if v_account.status <> 'Aktif' or now() >= v_exp_end then
    raise exception 'FORBIDDEN: Akun berstatus % atau masa langganan sudah berakhir.', v_account.status using errcode = '42501';
  end if;

  if p_logout_at > v_exp_end then
    raise exception 'VALIDATION: Jadwal logout melebihi masa berlaku akun (%).', v_account.expiration_date using errcode = '22023';
  end if;

  insert into public.access_logs (
    slot_id, customer_name, whatsapp_number, location, package_type,
    login_at, logout_at, notes, created_by, updated_by
  ) values (
    p_slot_id, trim(p_customer_name), trim(p_whatsapp_number), trim(p_location), p_package_type,
    p_login_at, p_logout_at, nullif(trim(coalesce(p_notes, '')), ''), v_actor, v_actor
  )
  returning * into v_log;

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, changed_fields)
  values (
    v_actor,
    'CREATE_ACCESS_LOG',
    'access_log',
    v_log.id,
    jsonb_build_object('slot_id', p_slot_id, 'package_type', p_package_type, 'login_at', p_login_at, 'logout_at', p_logout_at)
  );

  return v_log;
end;
$$;

revoke all on function public.create_access_log_safe(uuid, text, text, text, text, timestamptz, timestamptz, text) from public;
grant execute on function public.create_access_log_safe(uuid, text, text, text, text, timestamptz, timestamptz, text) to authenticated;

-- RPC 5: Update access_log atomik (lock akun, optimistic concurrency, GIST exclusion)
create or replace function public.update_access_log_safe(
  p_log_id uuid,
  p_slot_id uuid,
  p_customer_name text,
  p_whatsapp_number text,
  p_location text,
  p_package_type text,
  p_login_at timestamptz,
  p_logout_at timestamptz,
  p_notes text default null,
  p_expected_updated_at timestamptz default null
)
returns public.access_logs
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor uuid := auth.uid();
  v_existing public.access_logs;
  v_account public.accounts;
  v_exp_end timestamptz;
  v_updated public.access_logs;
begin
  if not public.is_active_member() then
    raise exception 'FORBIDDEN: Keanggotaan tidak aktif.' using errcode = '42501';
  end if;

  if p_logout_at <= p_login_at then
    raise exception 'VALIDATION: Waktu logout harus lebih besar dari waktu login.' using errcode = '22023';
  end if;

  select * into v_existing
  from public.access_logs
  where id = p_log_id and deleted_at is null
  for update;

  if not found then
    raise exception 'NOT_FOUND: Log akses tidak ditemukan.' using errcode = 'P0002';
  end if;

  if p_expected_updated_at is not null and v_existing.updated_at <> p_expected_updated_at then
    raise exception 'STALE: Log akses telah diperbarui oleh admin lain.' using errcode = '40001';
  end if;

  select a.* into v_account
  from public.account_slots s
  join public.accounts a on a.id = s.account_id
  where s.id = p_slot_id
  for update of a;

  if not found or v_account.archived_at is not null then
    raise exception 'NOT_FOUND: Slot atau akun tujuan tidak ditemukan.' using errcode = 'P0002';
  end if;

  v_exp_end := public.account_expiration_exclusive_utc(v_account.expiration_date);

  if p_slot_id <> v_existing.slot_id then
    if v_account.status <> 'Aktif' or now() >= v_exp_end then
      raise exception 'FORBIDDEN: Akun tujuan tidak aktif atau sudah berakhir.' using errcode = '42501';
    end if;
  end if;

  if p_logout_at > v_exp_end then
    raise exception 'VALIDATION: Jadwal logout melebihi masa berlaku akun (%).', v_account.expiration_date using errcode = '22023';
  end if;

  update public.access_logs
  set
    slot_id = p_slot_id,
    customer_name = trim(p_customer_name),
    whatsapp_number = trim(p_whatsapp_number),
    location = trim(p_location),
    package_type = p_package_type,
    login_at = p_login_at,
    logout_at = p_logout_at,
    notes = nullif(trim(coalesce(p_notes, '')), ''),
    updated_by = v_actor
  where id = p_log_id
  returning * into v_updated;

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, changed_fields)
  values (
    v_actor,
    'UPDATE_ACCESS_LOG',
    'access_log',
    v_updated.id,
    jsonb_build_object(
      'slot_before', v_existing.slot_id,
      'slot_after', v_updated.slot_id,
      'login_before', v_existing.login_at,
      'login_after', v_updated.login_at,
      'logout_before', v_existing.logout_at,
      'logout_after', v_updated.logout_at
    )
  );

  return v_updated;
end;
$$;

revoke all on function public.update_access_log_safe(uuid, uuid, text, text, text, text, timestamptz, timestamptz, text, timestamptz) from public;
grant execute on function public.update_access_log_safe(uuid, uuid, text, text, text, text, timestamptz, timestamptz, text, timestamptz) to authenticated;

-- RPC 6: Soft delete / arsip access_log
create or replace function public.archive_access_log_safe(
  p_log_id uuid,
  p_reason text
)
returns public.access_logs
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor uuid := auth.uid();
  v_updated public.access_logs;
begin
  if not public.is_active_member() then
    raise exception 'FORBIDDEN: Keanggotaan tidak aktif.' using errcode = '42501';
  end if;

  if char_length(trim(coalesce(p_reason, ''))) < 3 then
    raise exception 'VALIDATION: Alasan arsip wajib diisi minimal 3 karakter.' using errcode = '22023';
  end if;

  update public.access_logs
  set
    deleted_at = now(),
    deleted_by = v_actor,
    deletion_reason = trim(p_reason),
    updated_by = v_actor
  where id = p_log_id and deleted_at is null
  returning * into v_updated;

  if not found then
    raise exception 'NOT_FOUND: Log tidak ditemukan atau sudah diarsip.' using errcode = 'P0002';
  end if;

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, metadata_redacted)
  values (
    v_actor,
    'ARCHIVE_ACCESS_LOG',
    'access_log',
    v_updated.id,
    jsonb_build_object('reason', trim(p_reason))
  );

  return v_updated;
end;
$$;

revoke all on function public.archive_access_log_safe(uuid, text) from public;
grant execute on function public.archive_access_log_safe(uuid, text) to authenticated;

-- RPC 7: Manajemen anggota oleh Owner (melindungi Owner terakhir)
create or replace function public.owner_update_member(
  p_target_user_id uuid,
  p_role text,
  p_is_active boolean
)
returns public.profiles
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor uuid := auth.uid();
  v_target public.profiles;
  v_other_owners integer;
  v_updated public.profiles;
begin
  if not public.is_owner() then
    raise exception 'FORBIDDEN: Hanya Owner yang dapat mengelola anggota.' using errcode = '42501';
  end if;

  if p_role not in ('owner', 'admin') then
    raise exception 'VALIDATION: Role tidak valid.' using errcode = '22023';
  end if;

  select * into v_target
  from public.profiles
  where id = p_target_user_id
  for update;

  if not found then
    raise exception 'NOT_FOUND: Anggota tidak ditemukan.' using errcode = 'P0002';
  end if;

  if v_target.role = 'owner' and (p_role <> 'owner' or p_is_active = false) then
    select count(*) into v_other_owners
    from public.profiles
    where role = 'owner' and is_active = true and id <> p_target_user_id;

    if v_other_owners = 0 then
      raise exception 'CONFLICT: Owner aktif terakhir tidak dapat didemote atau dinonaktifkan.' using errcode = '23514';
    end if;
  end if;

  update public.profiles
  set role = p_role, is_active = p_is_active
  where id = p_target_user_id
  returning * into v_updated;

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, changed_fields)
  values (
    v_actor,
    'UPDATE_MEMBER',
    'profile',
    v_updated.id,
    jsonb_build_object('role', p_role, 'is_active', p_is_active)
  );

  return v_updated;
end;
$$;

revoke all on function public.owner_update_member(uuid, text, boolean) from public;
grant execute on function public.owner_update_member(uuid, text, boolean) to authenticated;

-- RPC 8: Bootstrap Owner pertama (hanya dapat dijalankan oleh operator DB / service_role)
create or replace function public.bootstrap_first_owner(
  p_user_id uuid,
  p_full_name text
)
returns public.profiles
language plpgsql
security definer
set search_path = public
as $$
declare
  v_owner_count integer;
  v_profile public.profiles;
begin
  select count(*) into v_owner_count
  from public.profiles
  where role = 'owner' and is_active = true;

  if v_owner_count > 0 then
    raise exception 'CONFLICT: Owner sudah ada. Gunakan panel Owner untuk menambah anggota.' using errcode = '23514';
  end if;

  insert into public.profiles (id, full_name, role, is_active)
  values (p_user_id, trim(p_full_name), 'owner', true)
  on conflict (id) do update
    set role = 'owner', is_active = true, full_name = trim(p_full_name)
  returning * into v_profile;

  return v_profile;
end;
$$;

revoke all on function public.bootstrap_first_owner(uuid, text) from public, authenticated, anon;
