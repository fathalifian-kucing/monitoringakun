"use server";

import { getVerifiedUser } from "@/lib/auth/session";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import {
  getWibDayBoundsUtc,
  getWibMonthDays,
  isValidCalendarDate,
} from "@/lib/time/wib";
import type { AccessLog } from "@/types/domain";

/**
 * Query semua log non-arsip untuk akun & bulan atau rentang tanggal tertentu
 * yang beririsan dengan range ATAU memiliki event logout tepat pada batas awal range.
 */
export async function fetchCalendarLogs(params: {
  slotIds?: string[];
  accountId?: string;
  year: number;
  month: number;
  startDate?: string;
  endDate?: string;
}): Promise<AccessLog[]> {
  const verified = await getVerifiedUser();
  if (!verified) return [];
  if (params.slotIds && params.slotIds.length === 0) return [];

  const supabase = await createServerSupabaseClient();
  if (!supabase) return [];

  let firstDay: string;
  let lastDay: string;

  if (
    params.startDate &&
    params.endDate &&
    isValidCalendarDate(params.startDate) &&
    isValidCalendarDate(params.endDate)
  ) {
    firstDay =
      params.startDate <= params.endDate ? params.startDate : params.endDate;
    lastDay =
      params.startDate <= params.endDate ? params.endDate : params.startDate;
  } else {
    const days = getWibMonthDays(params.year, params.month);
    firstDay = days[0];
    lastDay = days[days.length - 1];
  }

  const rangeStart = getWibDayBoundsUtc(firstDay).start.toISOString();
  const rangeEnd = getWibDayBoundsUtc(lastDay).end.toISOString();

  let query = supabase
    .from("access_logs")
    .select(
      params.accountId
        ? "id, slot_id, customer_name, whatsapp_number, location, package_type, login_at, logout_at, notes, created_by, updated_by, created_at, updated_at, deleted_at, deleted_by, deletion_reason, slot:account_slots!inner(account_id)"
        : "*"
    )
    .is("deleted_at", null)
    .lt("login_at", rangeEnd)
    .gte("logout_at", rangeStart)
    .order("login_at", { ascending: true });

  if (params.slotIds) {
    query = query.in("slot_id", params.slotIds);
  } else if (params.accountId) {
    query = query.eq("slot.account_id", params.accountId);
  }

  const { data } = await query;
  if (!data) return [];

  return data.map((row) => {
    const record = row as unknown as Record<string, unknown>;
    if ("slot" in record) {
      const { slot: _unused, ...rest } = record;
      void _unused;
      return rest as unknown as AccessLog;
    }
    return record as unknown as AccessLog;
  });
}
