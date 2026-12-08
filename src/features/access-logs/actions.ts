"use server";

import { revalidatePath } from "next/cache";
import { getAuthContext, getVerifiedUser } from "@/lib/auth/session";
import { mapDbError } from "@/lib/errors/map-db-error";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { formatWibDateTime, parseWibToUtc } from "@/lib/time/wib";
import {
  accessLogSchema,
  archiveLogSchema,
  type AccessLogFormValues,
} from "@/lib/validation/schemas";
import { normalizeWhatsappNumber } from "@/lib/validation/whatsapp";
import type {
  AccessLog,
  AccessLogWithRelation,
  MutationResult,
} from "@/types/domain";

export interface FetchAccessLogsParams {
  accountId?: string;
  slotNumber?: number;
  packageType?: string;
  search?: string;
  onlyArchived?: boolean;
  includeArchived?: boolean;
  includeCount?: boolean;
  page?: number;
  pageSize?: number;
}

export async function fetchAccessLogs(params: FetchAccessLogsParams = {}): Promise<{
  items: AccessLogWithRelation[];
  total: number;
}> {
  const verified = await getVerifiedUser();
  if (!verified) return { items: [], total: 0 };

  const supabase = await createServerSupabaseClient();
  if (!supabase) return { items: [], total: 0 };

  const page = Math.max(1, params.page ?? 1);
  const pageSize = [25, 50, 100].includes(params.pageSize ?? 25)
    ? (params.pageSize ?? 25)
    : 25;
  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;

  const selectFields = `
      *,
      slot:account_slots!inner(
        id,
        slot_number,
        account_id,
        account:accounts!inner(
          id,
          name,
          email,
          status,
          expiration_date,
          archived_at
        )
      )
    `;

  let query = supabase
    .from("access_logs")
    .select(
      selectFields,
      params.includeCount === false ? undefined : { count: "exact" }
    );

  if (params.onlyArchived) {
    query = query.not("deleted_at", "is", null);
  } else if (!params.includeArchived) {
    query = query.is("deleted_at", null);
  }

  if (params.accountId) {
    query = query.eq("slot.account_id", params.accountId);
  }
  if (params.slotNumber) {
    query = query.eq("slot.slot_number", params.slotNumber);
  }
  if (params.packageType && params.packageType !== "ALL") {
    query = query.eq("package_type", params.packageType);
  }
  if (params.search && params.search.trim()) {
    const q = params.search.trim().replace(/[%_]/g, "");
    query = query.or(
      `customer_name.ilike.%${q}%,whatsapp_number.ilike.%${q}%,location.ilike.%${q}%`
    );
  }

  query = query.order("login_at", { ascending: false }).range(from, to);

  const { data, count } = await query;
  if (!data) return { items: [], total: 0 };

  const items: AccessLogWithRelation[] = data.map((row) => {
    const slotRel = Array.isArray(row.slot) ? row.slot[0] : row.slot;
    const accRel = slotRel
      ? Array.isArray(slotRel.account)
        ? slotRel.account[0]
        : slotRel.account
      : null;

    return {
      id: row.id,
      slot_id: row.slot_id,
      customer_name: row.customer_name,
      whatsapp_number: row.whatsapp_number,
      location: row.location,
      package_type: row.package_type,
      login_at: row.login_at,
      logout_at: row.logout_at,
      notes: row.notes,
      created_by: row.created_by,
      updated_by: row.updated_by,
      created_at: row.created_at,
      updated_at: row.updated_at,
      deleted_at: row.deleted_at,
      deleted_by: row.deleted_by,
      deletion_reason: row.deletion_reason,
      slot_number: slotRel?.slot_number ?? 1,
      account_id: accRel?.id ?? "",
      account_name: accRel?.name ?? "Akun",
      account_email: accRel?.email ?? "",
      account_status: accRel?.status ?? "Aktif",
      account_expiration_date: accRel?.expiration_date ?? "2026-12-31",
      account_archived_at: accRel?.archived_at ?? null,
    };
  });

  return { items, total: count ?? items.length };
}

async function formatOverlapConflictMessage(
  slotId: string,
  loginIso: string,
  logoutIso: string,
  excludeLogId?: string
): Promise<string> {
  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    return "Jadwal bentrok pada slot yang sama. Pilih slot atau waktu lain.";
  }

  let q = supabase
    .from("access_logs")
    .select("id, login_at, logout_at, slot:account_slots(slot_number)")
    .eq("slot_id", slotId)
    .is("deleted_at", null)
    .lt("login_at", logoutIso)
    .gt("logout_at", loginIso)
    .limit(1);

  if (excludeLogId) {
    q = q.neq("id", excludeLogId);
  }

  const { data } = await q;
  const hit = data?.[0];
  if (!hit) {
    return "Jadwal bentrok pada slot yang sama. Pilih slot atau waktu lain.";
  }

  const slotRel = Array.isArray(hit.slot) ? hit.slot[0] : hit.slot;
  const slotNum = slotRel?.slot_number ?? "?";
  return `User ${slotNum} sudah memiliki jadwal pada ${formatWibDateTime(
    hit.login_at
  )} – ${formatWibDateTime(hit.logout_at)}. Pilih user atau waktu lain.`;
}

export async function checkSlotConflictPreview(params: {
  slotId: string;
  loginDate: string;
  loginTime: string;
  logoutDate: string;
  logoutTime: string;
  excludeLogId?: string;
}): Promise<{ conflict: boolean; message?: string }> {
  const ctx = await getAuthContext();
  if (ctx.status !== "ok") return { conflict: false };

  try {
    const loginUtc = parseWibToUtc(params.loginDate, params.loginTime);
    const logoutUtc = parseWibToUtc(params.logoutDate, params.logoutTime);
    if (logoutUtc.getTime() <= loginUtc.getTime()) {
      return { conflict: false };
    }

    const supabase = await createServerSupabaseClient();
    if (!supabase) return { conflict: false };

    let q = supabase
      .from("access_logs")
      .select("id, login_at, logout_at, slot:account_slots(slot_number)")
      .eq("slot_id", params.slotId)
      .is("deleted_at", null)
      .lt("login_at", logoutUtc.toISOString())
      .gt("logout_at", loginUtc.toISOString())
      .limit(1);

    if (params.excludeLogId) {
      q = q.neq("id", params.excludeLogId);
    }

    const { data } = await q;
    const hit = data?.[0];
    if (!hit) return { conflict: false };

    const slotRel = Array.isArray(hit.slot) ? hit.slot[0] : hit.slot;
    const slotNum = slotRel?.slot_number ?? "?";
    return {
      conflict: true,
      message: `User ${slotNum} sudah memiliki jadwal pada ${formatWibDateTime(
        hit.login_at
      )} – ${formatWibDateTime(hit.logout_at)}. Pilih user atau waktu lain.`,
    };
  } catch {
    return { conflict: false };
  }
}

export interface SlotAvailabilityInfo {
  slotId: string;
  slotNumber: number;
  isCurrentlyOccupied: boolean;
  isOverlappingRange: boolean;
  occupiedBy: string | null;
  occupiedUntilWib: string | null;
}

/**
 * Ambil status ketersediaan 5 slot untuk akun tertentu:
 * - isCurrentlyOccupied: sedang terisi saat ini (login_at <= now < logout_at)
 * - isOverlappingRange: beririsan dengan kandidat [login, logout)
 */
export async function fetchAccountSlotsStatus(params: {
  accountId: string;
  loginDate?: string;
  loginTime?: string;
  logoutDate?: string;
  logoutTime?: string;
  excludeLogId?: string;
}): Promise<SlotAvailabilityInfo[]> {
  const ctx = await getAuthContext();
  if (ctx.status !== "ok" || !params.accountId) return [];

  const supabase = await createServerSupabaseClient();
  if (!supabase) return [];

  const { data: accRow } = await supabase
    .from("accounts")
    .select("slot_capacity")
    .eq("id", params.accountId)
    .maybeSingle();

  const { data: rawSlots } = await supabase
    .from("account_slots")
    .select("id, slot_number")
    .eq("account_id", params.accountId)
    .order("slot_number", { ascending: true });

  const cap = (accRow as { slot_capacity?: number } | null)?.slot_capacity ?? 50;
  const slots = (rawSlots ?? []).filter((s) => s.slot_number <= cap);
  if (slots.length === 0) return [];

  const slotIds = slots.map((s) => s.id);
  const now = new Date();
  const nowIso = now.toISOString();

  let candidateStartIso: string | null = null;
  let candidateEndIso: string | null = null;
  try {
    if (
      params.loginDate &&
      params.loginTime &&
      params.logoutDate &&
      params.logoutTime
    ) {
      const s = parseWibToUtc(params.loginDate, params.loginTime);
      const e = parseWibToUtc(params.logoutDate, params.logoutTime);
      if (e.getTime() > s.getTime()) {
        candidateStartIso = s.toISOString();
        candidateEndIso = e.toISOString();
      }
    }
  } catch {
    // Abaikan tanggal tidak valid saat preview
  }

  let logQuery = supabase
    .from("access_logs")
    .select("id, slot_id, customer_name, login_at, logout_at")
    .in("slot_id", slotIds)
    .is("deleted_at", null)
    .gt("logout_at", nowIso);

  if (params.excludeLogId) {
    logQuery = logQuery.neq("id", params.excludeLogId);
  }

  const { data: logs } = await logQuery;

  // Juga cek overlap untuk log historis/mendatang jika range kandidat di luar > now
  let rangeOverlapLogs = logs ?? [];
  if (candidateStartIso && candidateEndIso && candidateStartIso < nowIso) {
    let pastQ = supabase
      .from("access_logs")
      .select("id, slot_id, customer_name, login_at, logout_at")
      .in("slot_id", slotIds)
      .is("deleted_at", null)
      .lt("login_at", candidateEndIso)
      .gt("logout_at", candidateStartIso);

    if (params.excludeLogId) {
      pastQ = pastQ.neq("id", params.excludeLogId);
    }
    const { data: pastData } = await pastQ;
    if (pastData) {
      rangeOverlapLogs = pastData;
    }
  }

  return slots.map((slot) => {
    const currentHit = (logs ?? []).find(
      (l) =>
        l.slot_id === slot.id &&
        new Date(l.login_at).getTime() <= now.getTime() &&
        now.getTime() < new Date(l.logout_at).getTime()
    );

    const overlapHit =
      candidateStartIso && candidateEndIso
        ? rangeOverlapLogs.find(
            (l) =>
              l.slot_id === slot.id &&
              l.login_at < candidateEndIso! &&
              l.logout_at > candidateStartIso!
          )
        : undefined;

    const primaryHit = currentHit ?? overlapHit;

    return {
      slotId: slot.id,
      slotNumber: slot.slot_number,
      isCurrentlyOccupied: Boolean(currentHit),
      isOverlappingRange: Boolean(overlapHit),
      occupiedBy: primaryHit?.customer_name ?? null,
      occupiedUntilWib: primaryHit ? formatWibDateTime(primaryHit.logout_at) : null,
    };
  });
}

function revalidateDomainPaths() {
  revalidatePath("/users");
  revalidatePath("/calendar");
  revalidatePath("/dashboard");
  revalidatePath("/logout-schedule");
  revalidatePath("/history");
  revalidatePath("/reports");
  revalidatePath("/accounts");
}

export async function createAccessLogAction(
  input: AccessLogFormValues
): Promise<MutationResult<AccessLog>> {
  const ctx = await getAuthContext();
  if (ctx.status !== "ok") {
    return {
      ok: false,
      code: "UNAUTHENTICATED",
      message: "Sesi tidak valid. Silakan login kembali.",
    };
  }

  const parsed = accessLogSchema.safeParse(input);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      fieldErrors[String(issue.path[0] ?? "form")] = issue.message;
    }
    return {
      ok: false,
      code: "VALIDATION",
      message: "Periksa kembali input jadwal akses.",
      fieldErrors,
    };
  }

  const wa = normalizeWhatsappNumber(parsed.data.whatsappNumber);
  if (!wa.ok) {
    return {
      ok: false,
      code: "VALIDATION",
      message: wa.message,
      fieldErrors: { whatsappNumber: wa.message },
    };
  }

  const loginIso = parseWibToUtc(
    parsed.data.loginDate,
    parsed.data.loginTime
  ).toISOString();
  const logoutIso = parseWibToUtc(
    parsed.data.logoutDate,
    parsed.data.logoutTime
  ).toISOString();

  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    return {
      ok: false,
      code: "SERVER_ERROR",
      message: "Supabase belum dikonfigurasi.",
    };
  }

  // Tolak jika slot saat ini masih berstatus Terisi
  const nowIso = new Date().toISOString();
  const { data: activeInSlot } = await supabase
    .from("access_logs")
    .select("id, customer_name, logout_at, slot:account_slots(slot_number)")
    .eq("slot_id", parsed.data.slotId)
    .is("deleted_at", null)
    .lte("login_at", nowIso)
    .gt("logout_at", nowIso)
    .limit(1);

  if (activeInSlot && activeInSlot.length > 0) {
    const hit = activeInSlot[0];
    const slotRel = Array.isArray(hit.slot) ? hit.slot[0] : hit.slot;
    const slotNum = slotRel?.slot_number ?? "?";
    return {
      ok: false,
      code: "CONFLICT",
      message: `User ${slotNum} masih berstatus Terisi (${hit.customer_name} hingga ${formatWibDateTime(
        hit.logout_at
      )}) dan tidak dapat diinput kembali sebelum masa akses selesai.`,
    };
  }

  const { data, error } = await supabase.rpc("create_access_log_safe", {
    p_slot_id: parsed.data.slotId,
    p_customer_name: parsed.data.customerName,
    p_whatsapp_number: wa.value,
    p_location: parsed.data.location,
    p_package_type: parsed.data.packageType,
    p_login_at: loginIso,
    p_logout_at: logoutIso,
    p_notes: parsed.data.notes || null,
  });

  if (error) {
    if (error.code === "23P01") {
      const msg = await formatOverlapConflictMessage(
        parsed.data.slotId,
        loginIso,
        logoutIso
      );
      return { ok: false, code: "CONFLICT", message: msg };
    }
    const mapped = mapDbError(error);
    return { ok: false, code: mapped.code, message: mapped.message };
  }

  revalidateDomainPaths();
  return { ok: true, data: data as AccessLog };
}

export async function updateAccessLogAction(
  logId: string,
  input: AccessLogFormValues
): Promise<MutationResult<AccessLog>> {
  const ctx = await getAuthContext();
  if (ctx.status !== "ok") {
    return { ok: false, code: "UNAUTHENTICATED", message: "Sesi tidak valid." };
  }

  const parsed = accessLogSchema.safeParse(input);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      fieldErrors[String(issue.path[0] ?? "form")] = issue.message;
    }
    return {
      ok: false,
      code: "VALIDATION",
      message: "Periksa kembali input jadwal akses.",
      fieldErrors,
    };
  }

  const wa = normalizeWhatsappNumber(parsed.data.whatsappNumber);
  if (!wa.ok) {
    return {
      ok: false,
      code: "VALIDATION",
      message: wa.message,
      fieldErrors: { whatsappNumber: wa.message },
    };
  }

  const loginIso = parseWibToUtc(
    parsed.data.loginDate,
    parsed.data.loginTime
  ).toISOString();
  const logoutIso = parseWibToUtc(
    parsed.data.logoutDate,
    parsed.data.logoutTime
  ).toISOString();

  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    return {
      ok: false,
      code: "SERVER_ERROR",
      message: "Supabase belum dikonfigurasi.",
    };
  }

  const { data, error } = await supabase.rpc("update_access_log_safe", {
    p_log_id: logId,
    p_slot_id: parsed.data.slotId,
    p_customer_name: parsed.data.customerName,
    p_whatsapp_number: wa.value,
    p_location: parsed.data.location,
    p_package_type: parsed.data.packageType,
    p_login_at: loginIso,
    p_logout_at: logoutIso,
    p_notes: parsed.data.notes || null,
    p_expected_updated_at: parsed.data.expectedUpdatedAt ?? null,
  });

  if (error) {
    if (error.code === "23P01") {
      const msg = await formatOverlapConflictMessage(
        parsed.data.slotId,
        loginIso,
        logoutIso,
        logId
      );
      return { ok: false, code: "CONFLICT", message: msg };
    }
    const mapped = mapDbError(error);
    return { ok: false, code: mapped.code, message: mapped.message };
  }

  revalidateDomainPaths();
  return { ok: true, data: data as AccessLog };
}

export async function archiveAccessLogAction(input: {
  logId: string;
  reason: string;
  confirmActiveOverride?: boolean;
}): Promise<MutationResult<AccessLog>> {
  const ctx = await getAuthContext();
  if (ctx.status !== "ok") {
    return { ok: false, code: "UNAUTHENTICATED", message: "Sesi tidak valid." };
  }

  const parsed = archiveLogSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      code: "VALIDATION",
      message: parsed.error.issues[0]?.message ?? "Alasan arsip tidak valid.",
    };
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    return {
      ok: false,
      code: "SERVER_ERROR",
      message: "Supabase belum dikonfigurasi.",
    };
  }

  const { data: existing } = await supabase
    .from("access_logs")
    .select("login_at, logout_at")
    .eq("id", parsed.data.logId)
    .is("deleted_at", null)
    .maybeSingle();

  if (existing) {
    const nowMs = Date.now();
    const isRunning =
      new Date(existing.login_at).getTime() <= nowMs &&
      nowMs < new Date(existing.logout_at).getTime();

    if (isRunning && !parsed.data.confirmActiveOverride) {
      return {
        ok: false,
        code: "CONFLICT",
        message:
          "Jadwal ini sedang berjalan. Centang konfirmasi koreksi darurat sebelum mengarsipkan.",
      };
    }
  }

  const { data, error } = await supabase.rpc("archive_access_log_safe", {
    p_log_id: parsed.data.logId,
    p_reason: parsed.data.reason,
  });

  if (error) {
    const mapped = mapDbError(error);
    return { ok: false, code: mapped.code, message: mapped.message };
  }

  revalidateDomainPaths();
  return { ok: true, data: data as AccessLog };
}
