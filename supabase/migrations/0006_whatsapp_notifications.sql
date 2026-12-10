-- 0006_whatsapp_notifications.sql
-- Pengaturan & log pengiriman notifikasi WhatsApp saat jadwal akses berakhir

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create table if not exists public.app_notification_settings (
  id text primary key default 'default' check (id = 'default'),
  wa_enabled boolean not null default true,
  wa_target_number text not null default '+6281389198792'
    check (char_length(trim(wa_target_number)) between 8 and 25),
  updated_by uuid references public.profiles(id),
  updated_at timestamptz not null default now()
);

insert into public.app_notification_settings (id, wa_enabled, wa_target_number)
values ('default', true, '+6281389198792')
on conflict (id) do nothing;

drop trigger if exists app_notification_settings_set_updated_at on public.app_notification_settings;
create trigger app_notification_settings_set_updated_at
  before update on public.app_notification_settings
  for each row execute function public.set_updated_at();

create table if not exists public.wa_dispatch_logs (
  id uuid primary key default gen_random_uuid(),
  access_log_id uuid not null references public.access_logs(id) on delete cascade,
  scheduled_logout_at timestamptz not null,
  target_number text not null,
  provider text not null,
  status text not null check (status in ('sent', 'failed')),
  response_summary text,
  sent_at timestamptz not null default now(),
  unique (access_log_id, scheduled_logout_at)
);

create index if not exists wa_dispatch_logs_sent_idx
  on public.wa_dispatch_logs (sent_at desc);

alter table public.app_notification_settings enable row level security;
alter table public.wa_dispatch_logs enable row level security;

drop policy if exists "app_notification_settings_select_active" on public.app_notification_settings;
create policy "app_notification_settings_select_active"
  on public.app_notification_settings for select
  to authenticated
  using (public.is_active_member());

drop policy if exists "wa_dispatch_logs_select_active" on public.wa_dispatch_logs;
create policy "wa_dispatch_logs_select_active"
  on public.wa_dispatch_logs for select
  to authenticated
  using (public.is_active_member());

grant select on public.app_notification_settings, public.wa_dispatch_logs to authenticated;
revoke insert, update, delete on public.app_notification_settings from authenticated, anon;
revoke insert, update, delete on public.wa_dispatch_logs from authenticated, anon;

grant usage on schema public to service_role;
grant select on public.accounts, public.account_slots, public.access_logs, public.profiles to service_role;
grant select, insert, update, delete on public.app_notification_settings, public.wa_dispatch_logs to service_role;

create or replace function public.owner_update_wa_settings(
  p_wa_enabled boolean,
  p_wa_target_number text
)
returns public.app_notification_settings
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor uuid := auth.uid();
  v_row public.app_notification_settings;
begin
  if not public.is_owner() then
    raise exception 'FORBIDDEN: Hanya Owner yang dapat mengubah pengaturan notifikasi WhatsApp.' using errcode = '42501';
  end if;

  if char_length(trim(coalesce(p_wa_target_number, ''))) < 8 then
    raise exception 'VALIDATION: Nomor WhatsApp tujuan tidak valid.' using errcode = '22023';
  end if;

  insert into public.app_notification_settings (id, wa_enabled, wa_target_number, updated_by)
  values ('default', p_wa_enabled, trim(p_wa_target_number), v_actor)
  on conflict (id) do update
  set
    wa_enabled = excluded.wa_enabled,
    wa_target_number = excluded.wa_target_number,
    updated_by = v_actor
  returning * into v_row;

  insert into public.audit_logs (
    actor_id,
    action,
    entity_type,
    changed_fields,
    metadata_redacted
  )
  values (
    v_actor,
    'UPDATE_WA_SETTINGS',
    'app_notification_settings',
    jsonb_build_object('wa_enabled', p_wa_enabled),
    jsonb_build_object('wa_target_masked', right(trim(p_wa_target_number), 4))
  );

  return v_row;
end;
$$;

revoke all on function public.owner_update_wa_settings(boolean, text) from public;
grant execute on function public.owner_update_wa_settings(boolean, text) to authenticated;

create or replace function public.record_wa_dispatch_log(
  p_access_log_id uuid,
  p_scheduled_logout_at timestamptz,
  p_target_number text,
  p_provider text,
  p_status text,
  p_response_summary text default null
)
returns public.wa_dispatch_logs
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.wa_dispatch_logs;
begin
  if not public.is_active_member() then
    raise exception 'FORBIDDEN: Keanggotaan tidak aktif.' using errcode = '42501';
  end if;

  insert into public.wa_dispatch_logs (
    access_log_id,
    scheduled_logout_at,
    target_number,
    provider,
    status,
    response_summary
  )
  values (
    p_access_log_id,
    p_scheduled_logout_at,
    p_target_number,
    p_provider,
    p_status,
    p_response_summary
  )
  on conflict (access_log_id, scheduled_logout_at) do update
  set
    status = excluded.status,
    provider = excluded.provider,
    target_number = excluded.target_number,
    response_summary = excluded.response_summary,
    sent_at = now()
  returning * into v_row;

  return v_row;
end;
$$;

revoke all on function public.record_wa_dispatch_log(uuid, timestamptz, text, text, text, text) from public;
grant execute on function public.record_wa_dispatch_log(uuid, timestamptz, text, text, text, text) to authenticated;
