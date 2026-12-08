-- 0003_flexible_slot_capacity.sql
-- Mendukung kapasitas User fleksibel per akun (1..50, mis. 3, 4, 5, dst.)

-- 1. Longgarkan CHECK constraint pada accounts & account_slots
alter table public.accounts
  drop constraint if exists accounts_slot_capacity_check;

alter table public.accounts
  add constraint accounts_slot_capacity_check
  check (slot_capacity >= 1 and slot_capacity <= 50);

alter table public.account_slots
  drop constraint if exists account_slots_slot_number_check;

alter table public.account_slots
  add constraint account_slots_slot_number_check
  check (slot_number >= 1 and slot_number <= 50);

-- 2. Perbarui RPC create_account_with_slots agar menerima p_slot_capacity (default 5)
drop function if exists public.create_account_with_slots(text, text, text, date, date, text, text);
drop function if exists public.create_account_with_slots(text, text, text, date, date, text, text, integer);

create or replace function public.create_account_with_slots(
  p_name text,
  p_email text,
  p_plan text,
  p_activation_date date,
  p_expiration_date date,
  p_status text,
  p_notes text default null,
  p_slot_capacity integer default 5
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
  v_cap integer := coalesce(p_slot_capacity, 5);
begin
  if not public.is_active_member() then
    raise exception 'FORBIDDEN: Keanggotaan tidak aktif atau belum login.' using errcode = '42501';
  end if;

  if v_cap < 1 or v_cap > 50 then
    raise exception 'VALIDATION: Kapasitas user harus antara 1 sampai 50.' using errcode = '22023';
  end if;

  if p_expiration_date < p_activation_date then
    raise exception 'VALIDATION: Tanggal akhir harus >= tanggal aktivasi.' using errcode = '22023';
  end if;

  insert into public.accounts (
    name, email, plan, activation_date, expiration_date, slot_capacity, status, notes, created_by
  ) values (
    trim(p_name), lower(trim(p_email)), p_plan, p_activation_date, p_expiration_date, v_cap, p_status, nullif(trim(coalesce(p_notes, '')), ''), v_actor
  )
  returning * into v_account;

  for v_i in 1..v_cap loop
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
    jsonb_build_object('slot_capacity', v_cap)
  );

  return v_account;
end;
$$;

revoke all on function public.create_account_with_slots(text, text, text, date, date, text, text, integer) from public;
grant execute on function public.create_account_with_slots(text, text, text, date, date, text, text, integer) to authenticated;

-- 3. Perbarui RPC update_account_safe agar mendukung perubahan p_slot_capacity dengan aman
drop function if exists public.update_account_safe(uuid, text, text, text, date, date, text, text, timestamptz);
drop function if exists public.update_account_safe(uuid, text, text, text, date, date, text, text, timestamptz, integer);

create or replace function public.update_account_safe(
  p_account_id uuid,
  p_name text,
  p_email text,
  p_plan text,
  p_activation_date date,
  p_expiration_date date,
  p_status text,
  p_notes text default null,
  p_expected_updated_at timestamptz default null,
  p_slot_capacity integer default null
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
  v_new_cap integer;
  v_busy_extra integer;
  v_i integer;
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

  v_new_cap := coalesce(p_slot_capacity, v_existing.slot_capacity);
  if v_new_cap < 1 or v_new_cap > 50 then
    raise exception 'VALIDATION: Kapasitas user harus antara 1 sampai 50.' using errcode = '22023';
  end if;

  -- Jika kapasitas dikurangi, pastikan user yang dipotong tidak memiliki jadwal aktif/mendatang
  if v_new_cap < v_existing.slot_capacity then
    select count(*) into v_busy_extra
    from public.access_logs al
    join public.account_slots s on s.id = al.slot_id
    where s.account_id = p_account_id
      and s.slot_number > v_new_cap
      and al.deleted_at is null
      and al.logout_at > now();

    if v_busy_extra > 0 then
      raise exception 'CONFLICT: Terdapat % jadwal aktif/mendatang pada User di atas batas kapasitas baru (%).', v_busy_extra, v_new_cap using errcode = '23514';
    end if;

    -- Hapus baris account_slots berlebih hanya jika belum memiliki histori log
    delete from public.account_slots s
    where s.account_id = p_account_id
      and s.slot_number > v_new_cap
      and not exists (
        select 1 from public.access_logs al where al.slot_id = s.id
      );
  end if;

  -- Pastikan baris account_slots 1..v_new_cap tersedia
  for v_i in 1..v_new_cap loop
    insert into public.account_slots (account_id, slot_number)
    values (p_account_id, v_i)
    on conflict (account_id, slot_number) do nothing;
  end loop;

  v_exp_end := public.account_expiration_exclusive_utc(p_expiration_date);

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
    slot_capacity = v_new_cap,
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
      'capacity_before', v_existing.slot_capacity,
      'capacity_after', v_updated.slot_capacity,
      'expiration_before', v_existing.expiration_date,
      'expiration_after', v_updated.expiration_date
    )
  );

  return v_updated;
end;
$$;

revoke all on function public.update_account_safe(uuid, text, text, text, date, date, text, text, timestamptz, integer) from public;
grant execute on function public.update_account_safe(uuid, text, text, text, date, date, text, text, timestamptz, integer) to authenticated;
