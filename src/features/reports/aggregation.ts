import {
  getWibDayBoundsUtc,
  getWibWeekBlocks,
} from "@/lib/time/wib";
import type { AccessLogWithRelation } from "@/types/domain";

export interface DailyMetric {
  date: string; // YYYY-MM-DD
  occupiedSlotDays: number;
  emptySlotDays: number;
  loginCount: number;
  logoutCount: number;
  occupancyPercent: number | null;
}

export interface WeekBlockMetric {
  weekNumber: 1 | 2 | 3 | 4 | 5;
  label: string;
  startDay: number;
  endDay: number;
  occupiedSlotDays: number;
  nominalCapacity: number;
  emptySlotDays: number;
  occupancyPercent: number | null;
  loginCount: number;
  logoutCount: number;
}

export interface PeriodSummary {
  accountCount: number;
  daysCount: number;
  nominalCapacity: number;
  occupiedSlotDays: number;
  emptySlotDays: number;
  occupancyPercent: number | null;
  loginCount: number;
  logoutCount: number;
  accessPeriodCount: number;
  avgDurationHours: number | null;
  daily: DailyMetric[];
}

/**
 * Hitung ringkasan periode untuk daftar tanggal WIB yang berurutan (`dates`: YYYY-MM-DD[]).
 * Menggunakan definisi §9.1:
 * - Slot-hari terisi = pasangan unik (slot_id, tanggal) dengan irisan positif [day_start, day_end).
 * - Kapasitas nominal = accountCount * 5 * dates.length.
 * - Logout tepat 00:00 tidak mengisi hari baru karena irisan dengan [00:00, 24:00) kosong.
 */
export function computePeriodSummary(
  logs: Pick<
    AccessLogWithRelation,
    "id" | "slot_id" | "login_at" | "logout_at" | "deleted_at"
  >[],
  dates: string[],
  accountCount: number,
  totalDailyCapacity?: number
): PeriodSummary {
  const activeLogs = logs
    .filter((l) => l.deleted_at === null)
    .map((l) => {
      const startMs = new Date(l.login_at).getTime();
      const endMs = new Date(l.logout_at).getTime();
      return {
        slotId: l.slot_id,
        startMs,
        endMs,
        durationHours: Math.round((Math.max(0, endMs - startMs) / 3600000) * 100) / 100,
      };
    });
  const daysCount = dates.length;
  const dailyCapacity = totalDailyCapacity ?? accountCount * 5;
  const nominalCapacity = dailyCapacity * daysCount;

  if (daysCount === 0) {
    return {
      accountCount,
      daysCount: 0,
      nominalCapacity: 0,
      occupiedSlotDays: 0,
      emptySlotDays: 0,
      occupancyPercent: null,
      loginCount: 0,
      logoutCount: 0,
      accessPeriodCount: 0,
      avgDurationHours: null,
      daily: [],
    };
  }

  const periodStartMs = getWibDayBoundsUtc(dates[0]).start.getTime();
  const periodEndMs = getWibDayBoundsUtc(dates[dates.length - 1]).end.getTime();

  let totalLogins = 0;
  let totalLogouts = 0;
  let totalDurationHours = 0;
  let accessPeriodCount = 0;

  for (const log of activeLogs) {
    if (log.startMs >= periodStartMs && log.startMs < periodEndMs) {
      totalLogins++;
      totalDurationHours += log.durationHours;
    }
    if (log.endMs >= periodStartMs && log.endMs < periodEndMs) {
      totalLogouts++;
    }
    if (log.startMs < periodEndMs && log.endMs > periodStartMs) {
      accessPeriodCount++;
    }
  }

  const slotDayPairs = new Set<string>();
  const daily: DailyMetric[] = dates.map((date) => {
    const { start, end } = getWibDayBoundsUtc(date);
    const dStart = start.getTime();
    const dEnd = end.getTime();

    const daySlots = new Set<string>();
    let dayLogins = 0;
    let dayLogouts = 0;

    for (const log of activeLogs) {
      if (log.startMs < dEnd && log.endMs > dStart) {
        daySlots.add(log.slotId);
        slotDayPairs.add(`${log.slotId}::${date}`);
      }
      if (log.startMs >= dStart && log.startMs < dEnd) {
        dayLogins++;
      }
      if (log.endMs >= dStart && log.endMs < dEnd) {
        dayLogouts++;
      }
    }

    const dayCap = dailyCapacity;
    const occupied = daySlots.size;
    const empty = Math.max(0, dayCap - occupied);
    const occPct =
      dayCap === 0 ? null : Math.round((occupied / dayCap) * 10000) / 100;

    return {
      date,
      occupiedSlotDays: occupied,
      emptySlotDays: empty,
      loginCount: dayLogins,
      logoutCount: dayLogouts,
      occupancyPercent: occPct,
    };
  });

  const occupiedSlotDays = slotDayPairs.size;
  const emptySlotDays = Math.max(0, nominalCapacity - occupiedSlotDays);
  const occupancyPercent =
    nominalCapacity === 0
      ? null
      : Math.round((occupiedSlotDays / nominalCapacity) * 10000) / 100;
  const avgDurationHours =
    totalLogins === 0
      ? null
      : Math.round((totalDurationHours / totalLogins) * 100) / 100;

  return {
    accountCount,
    daysCount,
    nominalCapacity,
    occupiedSlotDays,
    emptySlotDays,
    occupancyPercent,
    loginCount: totalLogins,
    logoutCount: totalLogouts,
    accessPeriodCount,
    avgDurationHours,
    daily,
  };
}

/**
 * Rekap per blok minggu 1–5 sesuai Excel untuk satu bulan kalender WIB.
 */
export function computeMonthlyWeekBlocks(
  logs: Pick<
    AccessLogWithRelation,
    "id" | "slot_id" | "login_at" | "logout_at" | "deleted_at"
  >[],
  year: number,
  month: number,
  accountCount: number,
  totalDailyCapacity?: number
): WeekBlockMetric[] {
  const blocks = getWibWeekBlocks(year, month);
  return blocks.map((b) => {
    const summary = computePeriodSummary(
      logs,
      b.dates,
      accountCount,
      totalDailyCapacity
    );
    return {
      weekNumber: b.weekNumber,
      label: b.label,
      startDay: b.startDay,
      endDay: b.endDay,
      occupiedSlotDays: summary.occupiedSlotDays,
      nominalCapacity: summary.nominalCapacity,
      emptySlotDays: summary.emptySlotDays,
      occupancyPercent: summary.occupancyPercent,
      loginCount: summary.loginCount,
      logoutCount: summary.logoutCount,
    };
  });
}

/**
 * Cegah CSV formula injection (awalan =, +, -, @, tab, CR).
 */
export function sanitizeCsvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return '""';
  let str = String(value);
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  const escaped = str.replace(/"/g, '""');
  return `"${escaped}"`;
}
