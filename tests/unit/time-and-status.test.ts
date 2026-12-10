import { describe, expect, it } from "vitest";
import {
  calculatePackageLogoutUtc,
  computeAccessStatus,
  evaluateAccountStatus,
  extractManualLogoutMeta,
  formatWibDateTime,
  getAccountExpirationExclusiveUtc,
  getWibWeekBlocks,
  intervalsOverlap,
  parseWibToUtc,
} from "@/lib/time/wib";
import { manualLogoutSchema } from "@/lib/validation/schemas";

describe("Aturan Waktu WIB & Paket (T01–T04, T11–T16)", () => {
  it("T01: Paket Harian mulai 8 Des 2026 10:30 WIB berakhir 9 Des 2026 10:30 WIB", () => {
    const start = parseWibToUtc("2026-12-08", "10:30");
    const end = calculatePackageLogoutUtc(start, "daily");
    expect(formatWibDateTime(end)).toBe("09 Des 2026, 10:30 WIB");
  });

  it("T02: Paket Mingguan mulai 8 Des 2026 10:30 WIB berakhir 15 Des 2026 10:30 WIB", () => {
    const start = parseWibToUtc("2026-12-08", "10:30");
    const end = calculatePackageLogoutUtc(start, "weekly");
    expect(formatWibDateTime(end)).toBe("15 Des 2026, 10:30 WIB");
  });

  it("T03: Paket Bulanan 30 hari (720 jam) lintas tahun berakhir 7 Jan 2027 10:30 WIB", () => {
    const start = parseWibToUtc("2026-12-08", "10:30");
    const end = calculatePackageLogoutUtc(start, "monthly");
    expect(formatWibDateTime(end)).toBe("07 Jan 2027, 10:30 WIB");
  });

  it("T04: Validasi batas tanggal kalender tidak valid ditolak", () => {
    expect(() => parseWibToUtc("2026-02-29", "10:00")).toThrow();
    expect(() => parseWibToUtc("2028-02-29", "10:00")).not.toThrow();
  });

  it("T05–T06: Interval half-open [login, logout) — adjacent sah, overlap ditolak", () => {
    const aStart = parseWibToUtc("2026-12-08", "08:00");
    const aEnd = parseWibToUtc("2026-12-08", "10:00");
    const bValidStart = parseWibToUtc("2026-12-08", "10:00");
    const bValidEnd = parseWibToUtc("2026-12-08", "12:00");
    const bOverlapStart = parseWibToUtc("2026-12-08", "09:59");

    expect(intervalsOverlap(aStart, aEnd, bValidStart, bValidEnd)).toBe(false);
    expect(intervalsOverlap(aStart, aEnd, bOverlapStart, bValidEnd)).toBe(true);
  });

  it("T11: Sekarang tepat login -> AKTIF atau LOGOUT_HARI_INI", () => {
    const start = parseWibToUtc("2026-12-08", "10:00");
    const endSameDay = parseWibToUtc("2026-12-08", "18:00");
    const endNextDay = parseWibToUtc("2026-12-09", "10:00");

    expect(computeAccessStatus(start, start, endSameDay)).toBe("LOGOUT_HARI_INI");
    expect(computeAccessStatus(start, start, endNextDay)).toBe("AKTIF");
  });

  it("T12: Sekarang tepat logout -> MASA_AKSES_HABIS", () => {
    const start = parseWibToUtc("2026-12-08", "10:00");
    const end = parseWibToUtc("2026-12-08", "18:00");
    expect(computeAccessStatus(end, start, end)).toBe("MASA_AKSES_HABIS");
  });

  it("T16: Feb 2027 (28 hari, 4 minggu) & Feb 2028 (29 hari, 5 minggu)", () => {
    const feb2027 = getWibWeekBlocks(2027, 2);
    expect(feb2027).toHaveLength(4);
    expect(feb2027[3].endDay).toBe(28);

    const feb2028 = getWibWeekBlocks(2028, 2);
    expect(feb2028).toHaveLength(5);
    expect(feb2028[4].startDay).toBe(29);
    expect(feb2028[4].endDay).toBe(29);
  });

  it("T20–T21: Evaluasi status efektif akun & batas masa berlaku WIB", () => {
    const expEnd = getAccountExpirationExclusiveUtc("2026-12-31");
    expect(formatWibDateTime(expEnd)).toBe("01 Jan 2027, 00:00 WIB");

    const activeAcc = evaluateAccountStatus(
      { status: "Aktif", expiration_date: "2026-12-31", archived_at: null },
      parseWibToUtc("2026-12-31", "23:59")
    );
    expect(activeAcc.effectiveStatus).toBe("Aktif");
    expect(activeAcc.isEligibleForNewLog).toBe(true);

    const expiredAcc = evaluateAccountStatus(
      { status: "Aktif", expiration_date: "2026-12-31", archived_at: null },
      parseWibToUtc("2027-01-01", "00:00")
    );
    expect(expiredAcc.effectiveStatus).toBe("Expired");
    expect(expiredAcc.isEligibleForNewLog).toBe(false);

    const onHoldAcc = evaluateAccountStatus(
      { status: "On Hold", expiration_date: "2026-12-01", archived_at: null },
      parseWibToUtc("2026-12-10", "10:00")
    );
    expect(onHoldAcc.effectiveStatus).toBe("On Hold");
    expect(onHoldAcc.isExpiredByDate).toBe(true);
    expect(onHoldAcc.isEligibleForNewLog).toBe(false);
  });

  it("Logout manual: status LOGOUT_MANUAL, ekstraksi metadata, dan validasi alasan", () => {
    const start = parseWibToUtc("2026-12-08", "10:00");
    const actualLogout = parseWibToUtc("2026-12-08", "14:00");
    const afterLogout = parseWibToUtc("2026-12-08", "14:01");

    expect(
      computeAccessStatus(afterLogout, start, actualLogout, {
        manualLogoutAt: actualLogout.toISOString(),
      })
    ).toBe("LOGOUT_MANUAL");

    expect(
      computeAccessStatus(afterLogout, start, actualLogout, {
        notes: "[Logout Manual: Melanggar S&K | Jadwal awal: 09 Des 2026, 10:00 WIB]",
      })
    ).toBe("LOGOUT_MANUAL");

    expect(computeAccessStatus(afterLogout, start, actualLogout)).toBe(
      "MASA_AKSES_HABIS"
    );

    const structured = extractManualLogoutMeta({
      manual_logout_at: actualLogout.toISOString(),
      manual_logout_reason: "Melanggar S&K",
      original_logout_at: parseWibToUtc("2026-12-09", "10:00").toISOString(),
      notes: null,
    });
    expect(structured).toEqual({
      isManualLogout: true,
      reason: "Melanggar S&K",
      originalLogoutLabel: "09 Des 2026, 10:00 WIB",
    });

    const fallback = extractManualLogoutMeta({
      notes:
        "Catatan awal\n[Logout Manual: Login 2 perangkat | Jadwal awal: 10 Des 2026, 21:10 WIB]",
    });
    expect(fallback).toEqual({
      isManualLogout: true,
      reason: "Login 2 perangkat",
      originalLogoutLabel: "10 Des 2026, 21:10 WIB",
    });

    expect(
      manualLogoutSchema.safeParse({
        logId: "550e8400-e29b-41d4-a716-446655440000",
        reason: "ab",
      }).success
    ).toBe(false);

    expect(
      manualLogoutSchema.safeParse({
        logId: "550e8400-e29b-41d4-a716-446655440000",
        reason: "Melanggar Syarat & Ketentuan",
      }).success
    ).toBe(true);
  });

  it("Pemisahan status Aktif + Logout Hari Ini vs Masa Akses Habis setelah lewat waktu logout", () => {
    const loginAt = parseWibToUtc("2026-12-09", "20:12");
    const logoutAt = parseWibToUtc("2026-12-10", "20:12");

    const beforeMidnight = parseWibToUtc("2026-12-09", "21:00");
    expect(computeAccessStatus(beforeMidnight, loginAt, logoutAt)).toBe("AKTIF");

    const sameDayBeforeLogout = parseWibToUtc("2026-12-10", "10:43");
    expect(computeAccessStatus(sameDayBeforeLogout, loginAt, logoutAt)).toBe(
      "LOGOUT_HARI_INI"
    );

    const exactLogout = parseWibToUtc("2026-12-10", "20:12");
    expect(computeAccessStatus(exactLogout, loginAt, logoutAt)).toBe(
      "MASA_AKSES_HABIS"
    );

    const afterLogout = parseWibToUtc("2026-12-10", "20:13");
    expect(computeAccessStatus(afterLogout, loginAt, logoutAt)).toBe(
      "MASA_AKSES_HABIS"
    );
  });
});
