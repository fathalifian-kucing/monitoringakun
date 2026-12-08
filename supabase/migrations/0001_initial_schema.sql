-- 0001_initial_schema.sql
-- Monitoring Akun Claude — Skema inti, constraint bentrok atomik, dan index

create extension if not exists pgcrypto;
create extension if not exists btree_gist;

-- Trigger helper untuk updated_at
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- 1. Profiles (keanggotaan internal Ngampus)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null check (char_length(trim(full_name)) >= 2 and char_length(full_name) <= 120),
  role text not null check (role in ('owner', 'admin')),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- 2. Accounts (Akun Claude yang dikelola admin)
create table if not exists public.accounts (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) >= 2 and char_length(name) <= 120),
  email text not null check (char_length(trim(email)) >= 3 and char_length(email) <= 255),
  plan text not null check (plan in ('Pro', 'Max 5x', 'Max 20x', 'Lainnya')),
  activation_date date not null,
  expiration_date date not null,
  slot_capacity integer not null default 5 check (slot_capacity = 5),
  status text not null default 'Aktif' check (status in ('Aktif', 'Tidak Aktif', 'On Hold', 'Restricted', 'Expired')),
  notes text,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived_at timestamptz,
  constraint accounts_valid_dates check (expiration_date >= activation_date)
);

create unique index if not exists accounts_live_email_unique
  on public.accounts (lower(email)) where archived_at is null;

create index if not exists accounts_status_exp_idx
  on public.accounts (status, expiration_date) where archived_at is null;

drop trigger if exists accounts_set_updated_at on public.accounts;
create trigger accounts_set_updated_at
  before update on public.accounts
  for each row execute function public.set_updated_at();

-- 3. Account Slots (5 slot tetap per akun pada v1)
create table if not exists public.account_slots (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts(id) on delete restrict,
  slot_number integer not null check (slot_number between 1 and 5),
  created_at timestamptz not null default now(),
  unique (account_id, slot_number)
);

-- 4. Access Logs (Jadwal akses pengguna)
create table if not exists public.access_logs (
  id uuid primary key default gen_random_uuid(),
  slot_id uuid not null references public.account_slots(id) on delete restrict,
  customer_name text not null check (char_length(trim(customer_name)) >= 2 and char_length(customer_name) <= 120),
  whatsapp_number text not null check (char_length(trim(whatsapp_number)) >= 8 and char_length(whatsapp_number) <= 25),
  location text not null check (char_length(trim(location)) >= 2 and char_length(location) <= 120),
  package_type text not null check (package_type in ('daily', 'weekly', 'monthly', 'custom')),
  login_at timestamptz not null,
  logout_at timestamptz not null,
  notes text,
  created_by uuid references public.profiles(id),
  updated_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  deleted_by uuid references public.profiles(id),
  deletion_reason text,
  constraint access_logs_positive_duration check (logout_at > login_at)
);

-- Exclusion constraint atomik: cegah overlap interval half-open [login_at, logout_at) pada slot sama
alter table public.access_logs
  drop constraint if exists access_logs_no_overlap;

alter table public.access_logs
  add constraint access_logs_no_overlap
  exclude using gist (
    slot_id with =,
    tstzrange(login_at, logout_at, '[)') with &&
  ) where (deleted_at is null);

create index if not exists access_logs_slot_login_idx
  on public.access_logs (slot_id, login_at) where deleted_at is null;

create index if not exists access_logs_logout_idx
  on public.access_logs (logout_at) where deleted_at is null;

drop trigger if exists access_logs_set_updated_at on public.access_logs;
create trigger access_logs_set_updated_at
  before update on public.access_logs
  for each row execute function public.set_updated_at();

-- 5. Notifications (Pengingat internal per admin)
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  access_log_id uuid not null references public.access_logs(id) on delete cascade,
  scheduled_logout_at timestamptz not null,
  notification_type text not null check (notification_type in ('24h', '6h', '1h', 'expired')),
  title text not null,
  message text not null,
  is_read boolean not null default false,
  created_at timestamptz not null default now(),
  unique (user_id, access_log_id, scheduled_logout_at, notification_type)
);

create index if not exists notifications_user_unread_idx
  on public.notifications (user_id, is_read, created_at desc);

-- 6. Audit Logs (Append-only, tanpa secret/raw WA)
create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles(id),
  action text not null,
  entity_type text not null,
  entity_id uuid,
  changed_fields jsonb,
  metadata_redacted jsonb,
  created_at timestamptz not null default now()
);

create index if not exists audit_logs_created_idx
  on public.audit_logs (created_at desc);
