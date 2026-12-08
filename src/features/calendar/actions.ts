"use server";

import { getAuthContext } from "@/lib/auth/session";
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
  slotIds: string[];
  year: number;
  month: number;
  startDate?: string;
  endDate?: string;
}): Promise<AccessLog[]> {
  const ctx = await getAuthContext();
  if (ctx.status !== "ok" || params.slotIds.length === 0) return [];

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

  const { data } = await supabase
    .from("access_logs")
    .select("*")
    .in("slot_id", params.slotIds)
    .is("deleted_at", null)
    .lt("login_at", rangeEnd)
    .gte("logout_at", rangeStart)
    .order("login_at", { ascending: true });

  return (data ?? []) as AccessLog[];
}
