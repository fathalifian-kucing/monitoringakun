import type {
  AccessLog,
  AccessStatus,
  Account,
  AccountAdminStatus,
  PackageType,
} from "@/types/domain";

export const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;
export const WIB_TIMEZONE = "Asia/Jakarta";

const ID_MONTHS_SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "Mei",
  "Jun",
  "Jul",
  "Agu",
  "Sep",
  "Okt",
  "Nov",
  "Des",
] as const;

const ID_MONTHS_LONG = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
] as const;

/**
 * Validasi apakah string YYYY-MM-DD merupakan tanggal kalender yang valid.
 */
export function isValidCalendarDate(dateStr: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const dt = new Date(Date.UTC(year, month - 1, day));
  return (
    dt.getUTCFullYear() === year &&
    dt.getUTCMonth() === month - 1 &&
    dt.getUTCDate() === day
  );
}

/**
 * Validasi apakah string HH:mm merupakan jam 24-jam yang valid (00:00 - 23:59).
 */
export function isValidTime24(timeStr: string): boolean {
  const match = /^(\d{2}):(\d{2})$/.exec(timeStr);
  if (!match) return false;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  return hour >= 0 && hour <= 23 && minute >= 0 && minute <= 59;
}

/**
 * Konversi tanggal YYYY-MM-DD dan jam HH:mm lokal WIB (Asia/Jakarta) ke Date UTC.
 * Tidak bergantung pada timezone browser/OS.
 */
export function parseWibToUtc(dateStr: string, timeStr: string): Date {
  if (!isValidCalendarDate(dateStr)) {
    throw new Error(`Tanggal kalender tidak valid: ${dateStr}`);
  }
  if (!isValidTime24(timeStr)) {
    throw new Error(`Format jam WIB tidak valid: ${timeStr}`);
  }
  const [y, m, d] = dateStr.split("-").map(Number);
  const [hh, mm] = timeStr.split(":").map(Number);
  const utcMs = Date.UTC(y, m - 1, d, hh, mm, 0, 0) - WIB_OFFSET_MS;
  return new Date(utcMs);
}

/**
 * Ambil komponen tanggal/jam WIB dari Date atau ISO string.
 */
export function getWibParts(input: Date | string): {
  year: number;
  month: number; // 1..12
  day: number; // 1..31
  hour: number;
  minute: number;
  second: number;
  dateStr: string; // YYYY-MM-DD
  timeStr: string; // HH:mm
} {
  const dt = typeof input === "string" ? new Date(input) : input;
  const shifted = new Date(dt.getTime() + WIB_OFFSET_MS);
  const year = shifted.getUTCFullYear();
  const month = shifted.getUTCMonth() + 1;
  const day = shifted.getUTCDate();
  const hour = shifted.getUTCHours();
  const minute = shifted.getUTCMinutes();
  const second = shifted.getUTCSeconds();

  const pad = (n: number) => String(n).padStart(2, "0");
  return {
    year,
    month,
    day,
    hour,
    minute,
    second,
    dateStr: `${year}-${pad(month)}-${pad(day)}`,
    timeStr: `${pad(hour)}:${pad(minute)}`,
  };
}

/**
 * Format instant UTC ke tampilan WIB eksplisit: "08 Des 2026, 10:30 WIB"
 */
export function formatWibDateTime(input: Date | string): string {
  const p = getWibParts(input);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(p.day)} ${ID_MONTHS_SHORT[p.month - 1]} ${p.year}, ${p.timeStr} WIB`;
}

/**
 * Format instant UTC ke tanggal WIB: "08 Des 2026"
 */
export function formatWibDate(input: Date | string): string {
  const p = getWibParts(input);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(p.day)} ${ID_MONTHS_SHORT[p.month - 1]} ${p.year}`;
}

/**
 * Format YYYY-MM-DD ke "08 Des 2026"
 */
export function formatDateStrShort(dateStr: string): string {
  if (!isValidCalendarDate(dateStr)) return dateStr;
  const [y, m, d] = dateStr.split("-").map(Number);
  return `${String(d).padStart(2, "0")} ${ID_MONTHS_SHORT[m - 1]} ${y}`;
}

/**
 * Format YYYY-MM-DD ke "dd/MM/yyyy"
 */
export function formatDateStrSlash(dateStr: string): string {
  if (!isValidCalendarDate(dateStr)) return dateStr;
  const [y, m, d] = dateStr.split("-");
  return `${d}/${m}/${y}`;
}

export function getMonthNameId(month: number): string {
  return ID_MONTHS_LONG[month - 1] ?? "";
}

/**
 * Hitung waktu logout otomatis berdasarkan paket.
 * Harian: 24 jam, Mingguan: 168 jam, Bulanan: 720 jam (30 hari).
 */
export function calculatePackageLogoutUtc(
  loginUtc: Date,
  packageType: Exclude<PackageType, "custom">
): Date {
  const hours =
    packageType === "daily" ? 24 : packageType === "weekly" ? 168 : 720;
  return new Date(loginUtc.getTime() + hours * 3600 * 1000);
}

/**
 * Batas hari WIB D: [D 00:00 WIB, D+1 00:00 WIB) dalam UTC Date.
 */
export function getWibDayBoundsUtc(dateStr: string): {
  start: Date;
  end: Date;
} {
  const start = parseWibToUtc(dateStr, "00:00");
  const end = new Date(start.getTime() + 24 * 3600 * 1000);
  return { start, end };
}

/**
 * Jumlah hari pada bulan kalender tertentu (month: 1..12).
 */
export function getDaysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/**
 * Daftar tanggal YYYY-MM-DD untuk satu bulan penuh.
 */
export function getWibMonthDays(year: number, month: number): string[] {
  const count = getDaysInMonth(year, month);
  const pad = (n: number) => String(n).padStart(2, "0");
  const days: string[] = [];
  for (let d = 1; d <= count; d++) {
    days.push(`${year}-${pad(month)}-${pad(d)}`);
  }
  return days;
}

export interface WeekBlock {
  weekNumber: 1 | 2 | 3 | 4 | 5;
  label: string;
  startDay: number;
  endDay: number;
  dates: string[];
}

/**
 * Blok minggu sesuai Excel: 1–7, 8–14, 15–21, 22–28, 29–akhir bulan.
 * Minggu 5 hanya ada jika bulan memiliki > 28 hari.
 */
export function getWibWeekBlocks(year: number, month: number): WeekBlock[] {
  const days = getWibMonthDays(year, month);
  const ranges: Array<{ weekNumber: 1 | 2 | 3 | 4 | 5; start: number; end: number }> = [
    { weekNumber: 1, start: 1, end: 7 },
    { weekNumber: 2, start: 8, end: 14 },
    { weekNumber: 3, start: 15, end: 21 },
    { weekNumber: 4, start: 22, end: 28 },
  ];
  if (days.length > 28) {
    ranges.push({ weekNumber: 5, start: 29, end: days.length });
  }
  return ranges.map((r) => ({
    weekNumber: r.weekNumber,
    label: `Minggu ${r.weekNumber}`,
    startDay: r.start,
    endDay: Math.min(r.end, days.length),
    dates: days.slice(r.start - 1, r.end),
  }));
}

/**
 * Hitung status akses secara dinamis dari waktu server `now`.
 */
export function computeAccessStatus(
  now: Date,
  loginAt: Date | string,
  logoutAt: Date | string,
  options?: {
    manualLogoutAt?: string | null;
    notes?: string | null;
  }
): AccessStatus {
  const start = typeof loginAt === "string" ? new Date(loginAt) : loginAt;
  const end = typeof logoutAt === "string" ? new Date(logoutAt) : logoutAt;
  const nowMs = now.getTime();
  if (nowMs < start.getTime()) return "TERJADWAL";
  if (nowMs >= end.getTime()) {
    if (
      options?.manualLogoutAt ||
      (options?.notes && options.notes.includes("[Logout Manual:"))
    ) {
      return "LOGOUT_MANUAL";
    }
    return "MASA_AKSES_HABIS";
  }
  const todayWib = getWibParts(now).dateStr;
  const endWib = getWibParts(end).dateStr;
  if (endWib === todayWib) return "LOGOUT_HARI_INI";
  return "AKTIF";
}

/**
 * Ekstrak metadata logout manual baik dari kolom terstruktur maupun fallback catatan.
 */
export function extractManualLogoutMeta(
  log: Pick<
    AccessLog,
    "manual_logout_at" | "manual_logout_reason" | "original_logout_at" | "notes"
  >
): {
  isManualLogout: boolean;
  reason: string | null;
  originalLogoutLabel: string | null;
} {
  if (log.manual_logout_at) {
    return {
      isManualLogout: true,
      reason: log.manual_logout_reason ?? null,
      originalLogoutLabel: log.original_logout_at
        ? formatWibDateTime(log.original_logout_at)
        : null,
    };
  }

  const notes = log.notes ?? "";
  const match = /\[Logout Manual:\s*([^|\]]+?)(?:\s*\|\s*Jadwal awal:\s*([^\]]+))?\]/.exec(
    notes
  );
  if (match) {
    return {
      isManualLogout: true,
      reason: match[1]?.trim() || null,
      originalLogoutLabel: match[2]?.trim() || null,
    };
  }

  return {
    isManualLogout: false,
    reason: null,
    originalLogoutLabel: null,
  };
}

/**
 * Cek irisan dua interval half-open [aStart, aEnd) dan [bStart, bEnd).
 * Exact adjacency (aEnd === bStart atau bEnd === aStart) TIDAK bentrok.
 */
export function intervalsOverlap(
  aStart: Date | string,
  aEnd: Date | string,
  bStart: Date | string,
  bEnd: Date | string
): boolean {
  const as = (typeof aStart === "string" ? new Date(aStart) : aStart).getTime();
  const ae = (typeof aEnd === "string" ? new Date(aEnd) : aEnd).getTime();
  const bs = (typeof bStart === "string" ? new Date(bStart) : bStart).getTime();
  const be = (typeof bEnd === "string" ? new Date(bEnd) : bEnd).getTime();
  return as < be && ae > bs;
}

/**
 * Batas eksklusif masa berlaku akun (00:00 WIB hari setelah expiration_date).
 */
export function getAccountExpirationExclusiveUtc(expirationDateStr: string): Date {
  const { end } = getWibDayBoundsUtc(expirationDateStr);
  return end;
}

/**
 * Evaluasi status efektif akun.
 * - Jika status administratif 'Aktif' dan masa berlaku sudah lewat -> 'Expired'.
 * - Status On Hold / Restricted / Tidak Aktif tidak ditimpa oleh Expired.
 */
export function evaluateAccountStatus(
  account: Pick<Account, "status" | "expiration_date" | "archived_at">,
  now: Date = new Date()
): {
  effectiveStatus: AccountAdminStatus;
  isExpiredByDate: boolean;
  isEligibleForNewLog: boolean;
} {
  const expEnd = getAccountExpirationExclusiveUtc(account.expiration_date);
  const isExpiredByDate = now.getTime() >= expEnd.getTime();

  let effectiveStatus: AccountAdminStatus = account.status;
  if (account.status === "Aktif" && isExpiredByDate) {
    effectiveStatus = "Expired";
  }

  const isEligibleForNewLog =
    account.archived_at === null && effectiveStatus === "Aktif";

  return { effectiveStatus, isExpiredByDate, isEligibleForNewLog };
}

/**
 * Durasi dalam jam (desimal 2 angka) dan format ramah baca.
 */
export function computeDurationHours(
  loginAt: Date | string,
  logoutAt: Date | string
): number {
  const start = typeof loginAt === "string" ? new Date(loginAt) : loginAt;
  const end = typeof logoutAt === "string" ? new Date(logoutAt) : logoutAt;
  const diffMs = Math.max(0, end.getTime() - start.getTime());
  return Math.round((diffMs / 3600000) * 100) / 100;
}

export function formatCountdownMs(diffMs: number): string {
  const clamped = Math.max(0, diffMs);
  const totalMinutes = Math.floor(clamped / 60000);
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const minutes = totalMinutes % 60;
  if (days > 0) return `${days} hari ${hours} jam ${minutes} mnt`;
  if (hours > 0) return `${hours} jam ${minutes} mnt`;
  return `${minutes} mnt`;
}
