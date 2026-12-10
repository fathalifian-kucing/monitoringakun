-- 0005_manual_logout.sql
-- Dukungan fitur Logout Manual oleh admin saat pengguna melanggar Syarat & Ketentuan

alter table public.access_logs
  add column if not exists manual_logout_at timestamptz,
  add column if not exists manual_logout_by uuid references public.profiles(id),
  add column if not exists manual_logout_reason text,
  add column if not exists original_logout_at timestamptz;

create or replace function public.manual_logout_access_log_safe(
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
  v_now timestamptz := now();
  v_existing public.access_logs;
  v_updated public.access_logs;
  v_actual_logout timestamptz;
begin
  if not public.is_active_member() then
    raise exception 'FORBIDDEN: Keanggotaan tidak aktif.' using errcode = '42501';
  end if;

  if char_length(trim(coalesce(p_reason, ''))) < 3 then
    raise exception 'VALIDATION: Alasan logout manual wajib diisi minimal 3 karakter.' using errcode = '22023';
  end if;

  if char_length(trim(coalesce(p_reason, ''))) > 500 then
    raise exception 'VALIDATION: Alasan logout manual maksimal 500 karakter.' using errcode = '22023';
  end if;

  select * into v_existing
  from public.access_logs
  where id = p_log_id and deleted_at is null
  for update;

  if not found then
    raise exception 'NOT_FOUND: Log akses tidak ditemukan atau sudah diarsip.' using errcode = 'P0002';
  end if;

  if v_existing.login_at > v_now then
    raise exception 'CONFLICT: Jadwal belum dimulai. Gunakan fitur Arsip untuk membatalkan jadwal.' using errcode = '23514';
  end if;

  if v_existing.logout_at <= v_now then
    raise exception 'CONFLICT: Masa akses pengguna ini sudah berakhir.' using errcode = '23514';
  end if;

  v_actual_logout := greatest(v_now, v_existing.login_at + interval '1 second');

  update public.access_logs
  set
    original_logout_at = coalesce(v_existing.original_logout_at, v_existing.logout_at),
    logout_at = v_actual_logout,
    manual_logout_at = v_now,
    manual_logout_by = v_actor,
    manual_logout_reason = trim(p_reason),
    updated_by = v_actor
  where id = p_log_id
  returning * into v_updated;

  -- Tandai notifikasi pengingat yang belum dibaca untuk log ini sebagai sudah dibaca
  update public.notifications
  set is_read = true
  where access_log_id = p_log_id
    and is_read = false;

  insert into public.audit_logs (
    actor_id,
    action,
    entity_type,
    entity_id,
    changed_fields,
    metadata_redacted
  )
  values (
    v_actor,
    'MANUAL_LOGOUT_ACCESS_LOG',
    'access_log',
    v_updated.id,
    jsonb_build_object(
      'logout_before', v_existing.logout_at,
      'logout_after', v_updated.logout_at
    ),
    jsonb_build_object('reason', trim(p_reason))
  );

  return v_updated;
end;
$$;

revoke all on function public.manual_logout_access_log_safe(uuid, text) from public;
grant execute on function public.manual_logout_access_log_safe(uuid, text) to authenticated;
