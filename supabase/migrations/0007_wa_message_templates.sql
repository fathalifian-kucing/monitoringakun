-- 0007_wa_message_templates.sql
-- Dukungan kustomisasi struktur/template pesan WhatsApp dari halaman Kelola Notifikasi

alter table public.app_notification_settings
  add column if not exists wa_template_single text,
  add column if not exists wa_template_batch text;

create or replace function public.owner_update_wa_notifications(
  p_wa_enabled boolean,
  p_wa_target_number text,
  p_wa_template_single text default null,
  p_wa_template_batch text default null
)
returns public.app_notification_settings
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor uuid := auth.uid();
  v_row public.app_notification_settings;
  v_single text := nullif(trim(coalesce(p_wa_template_single, '')), '');
  v_batch text := nullif(trim(coalesce(p_wa_template_batch, '')), '');
begin
  if not public.is_owner() then
    raise exception 'FORBIDDEN: Hanya Owner yang dapat mengubah pengaturan notifikasi WhatsApp.' using errcode = '42501';
  end if;

  if char_length(trim(coalesce(p_wa_target_number, ''))) < 8 then
    raise exception 'VALIDATION: Nomor WhatsApp tujuan tidak valid.' using errcode = '22023';
  end if;

  if v_single is not null and char_length(v_single) > 2000 then
    raise exception 'VALIDATION: Template pesan tunggal maksimal 2000 karakter.' using errcode = '22023';
  end if;

  if v_batch is not null and char_length(v_batch) > 2000 then
    raise exception 'VALIDATION: Template pesan gabungan maksimal 2000 karakter.' using errcode = '22023';
  end if;

  insert into public.app_notification_settings (
    id,
    wa_enabled,
    wa_target_number,
    wa_template_single,
    wa_template_batch,
    updated_by
  )
  values (
    'default',
    p_wa_enabled,
    trim(p_wa_target_number),
    v_single,
    v_batch,
    v_actor
  )
  on conflict (id) do update
  set
    wa_enabled = excluded.wa_enabled,
    wa_target_number = excluded.wa_target_number,
    wa_template_single = excluded.wa_template_single,
    wa_template_batch = excluded.wa_template_batch,
    updated_by = v_actor
  returning * into v_row;

  return v_row;
end;
$$;

revoke all on function public.owner_update_wa_notifications(boolean, text, text, text) from public;
grant execute on function public.owner_update_wa_notifications(boolean, text, text, text) to authenticated;
