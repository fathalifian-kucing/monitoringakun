import { describe, expect, it } from "vitest";
import {
  computeMonthlyWeekBlocks,
  computePeriodSummary,
  sanitizeCsvCell,
} from "@/features/reports/aggregation";
import { getWibMonthDays, parseWibToUtc } from "@/lib/time/wib";
import { normalizeWhatsappNumber } from "@/lib/validation/whatsapp";
import {
  DEFAULT_WA_NOTIFY_TARGET,
  formatExpiredAccessWaMessage,
} from "@/lib/notifications/whatsapp-gateway";

describe("Normalisasi WhatsApp, Agregasi Okupansi, dan Keamanan CSV", () => {
  it("T25: Normalisasi nomor WA Indonesia dan internasional", () => {
    const id1 = normalizeWhatsappNumber("0812-3456-7890");
    expect(id1).toEqual({ ok: true, value: "+6281234567890" });

    const id2 = normalizeWhatsappNumber("6281234567890");
    expect(id2).toEqual({ ok: true, value: "+6281234567890" });

    const sg = normalizeWhatsappNumber("+65 9123 4567");
    expect(sg).toEqual({ ok: true, value: "+6591234567" });

    const invalid = normalizeWhatsappNumber("91234567");
    expect(invalid.ok).toBe(false);
  });

  it("T26: CSV formula injection dinetralkan", () => {
    expect(sanitizeCsvCell("=CMD()")).toBe(`"'=CMD()"`);
    expect(sanitizeCsvCell("+628123")).toBe(`"'+628123"`);
    expect(sanitizeCsvCell("-1+1")).toBe(`"'-1+1"`);
    expect(sanitizeCsvCell("@SUM(A1)")).toBe(`"'@SUM(A1)"`);
    expect(sanitizeCsvCell("Normal Text")).toBe(`"Normal Text"`);
  });

  it("T14 & T17: Logout tepat 00:00 tidak mengisi hari baru; dua log non-overlap di slot-hari sama = 1 slot-hari", () => {
    const logs = [
      {
        id: "1",
        slot_id: "slot-1",
        login_at: parseWibToUtc("2026-12-08", "08:00").toISOString(),
        logout_at: parseWibToUtc("2026-12-08", "10:00").toISOString(),
        deleted_at: null,
      },
      {
        id: "2",
        slot_id: "slot-1",
        login_at: parseWibToUtc("2026-12-08", "10:00").toISOString(),
        logout_at: parseWibToUtc("2026-12-09", "00:00").toISOString(),
        deleted_at: null,
      },
    ];

    const summary = computePeriodSummary(logs, ["2026-12-08", "2026-12-09"], 1);
    expect(summary.loginCount).toBe(2);
    expect(summary.logoutCount).toBe(2);
    expect(summary.occupiedSlotDays).toBe(1); // Hanya 8 Des yang terisi, 9 Des 0
    expect(summary.daily[0].occupiedSlotDays).toBe(1);
    expect(summary.daily[1].occupiedSlotDays).toBe(0);
    expect(summary.daily[1].logoutCount).toBe(1);
  });

  it("T18 & T34: Kapasitas Des 2026 = 155, total minggu = bulanan", () => {
    const decDays = getWibMonthDays(2026, 12);
    expect(decDays).toHaveLength(31);

    const logs = [
      {
        id: "1",
        slot_id: "slot-1",
        login_at: parseWibToUtc("2026-12-01", "09:00").toISOString(),
        logout_at: parseWibToUtc("2026-12-21", "00:00").toISOString(), // 20 hari (1..20 Des)
        deleted_at: null,
      },
    ];

    const monthly = computePeriodSummary(logs, decDays, 1);
    expect(monthly.nominalCapacity).toBe(155);
    expect(monthly.occupiedSlotDays).toBe(20);
    expect(monthly.emptySlotDays).toBe(135);
    expect(monthly.occupancyPercent).toBe(12.9);

    const weeks = computeMonthlyWeekBlocks(logs, 2026, 12, 1);
    const sumWeekOccupied = weeks.reduce((acc, w) => acc + w.occupiedSlotDays, 0);
    const sumWeekLogins = weeks.reduce((acc, w) => acc + w.loginCount, 0);
    const sumWeekLogouts = weeks.reduce((acc, w) => acc + w.logoutCount, 0);
    expect(sumWeekOccupied).toBe(monthly.occupiedSlotDays);
    expect(sumWeekLogins).toBe(monthly.loginCount);
    expect(sumWeekLogouts).toBe(monthly.logoutCount);
  });

  it("T19: Tidak ada akun -> kapasitas 0 dan okupansi null (ditampilkan —)", () => {
    const decDays = getWibMonthDays(2026, 12);
    const empty = computePeriodSummary([], decDays, 0);
    expect(empty.nominalCapacity).toBe(0);
    expect(empty.occupancyPercent).toBeNull();
  });

  it("Kapasitas User fleksibel (3 user & 4 user): hitung kapasitas nominal sesuai input", () => {
    const decDays = getWibMonthDays(2026, 12);
    const summary3 = computePeriodSummary([], decDays, 1, 3);
    expect(summary3.nominalCapacity).toBe(3 * 31);

    const summary7 = computePeriodSummary([], decDays, 2, 3 + 4);
    expect(summary7.nominalCapacity).toBe(7 * 31);
  });

  it("Notifikasi WA jadwal habis: default target 081389198792 -> +6281389198792 & format pesan WIB", () => {
    expect(normalizeWhatsappNumber("081389198792")).toEqual({
      ok: true,
      value: DEFAULT_WA_NOTIFY_TARGET,
    });

    const now = parseWibToUtc("2026-12-10", "21:00");
    const singleMsg = formatExpiredAccessWaMessage(
      [
        {
          id: "log-1",
          customerName: "Zay",
          customerWhatsapp: "+6281227113609",
          accountName: "Kucing",
          slotNumber: 5,
          loginAt: parseWibToUtc("2026-12-09", "20:12").toISOString(),
          logoutAt: parseWibToUtc("2026-12-10", "20:12").toISOString(),
        },
      ],
      now
    );

    expect(singleMsg).toContain("Zay");
    expect(singleMsg).toContain("Kucing (User 5)");
    expect(singleMsg).toContain("10 Des 2026, 20:12 WIB");

    const batchMsg = formatExpiredAccessWaMessage(
      [
        {
          id: "log-1",
          customerName: "Zay",
          customerWhatsapp: "+6281227113609",
          accountName: "Kucing",
          slotNumber: 5,
          loginAt: parseWibToUtc("2026-12-09", "20:12").toISOString(),
          logoutAt: parseWibToUtc("2026-12-10", "20:12").toISOString(),
        },
        {
          id: "log-2",
          customerName: "Yia",
          customerWhatsapp: "+6285936722602",
          accountName: "Kucing",
          slotNumber: 3,
          loginAt: parseWibToUtc("2026-12-06", "21:10").toISOString(),
          logoutAt: parseWibToUtc("2026-12-10", "21:10").toISOString(),
        },
      ],
      now
    );

    expect(batchMsg).toContain("2 jadwal akses");
    expect(batchMsg).toContain("Zay");
    expect(batchMsg).toContain("Yia");

    const customSingle = formatExpiredAccessWaMessage(
      [
        {
          id: "log-1",
          customerName: "Zay",
          customerWhatsapp: "+6281227113609",
          accountName: "Kucing",
          slotNumber: 5,
          loginAt: parseWibToUtc("2026-12-09", "20:12").toISOString(),
          logoutAt: parseWibToUtc("2026-12-10", "20:12").toISOString(),
        },
      ],
      now,
      { single: "Halo admin, {nama} di {akun} ({user}) habis pada {logout}." }
    );
    expect(customSingle).toBe(
      "Halo admin, Zay di Kucing (User 5) habis pada 10 Des 2026, 20:12 WIB."
    );

    const customBatch = formatExpiredAccessWaMessage(
      [
        {
          id: "log-1",
          customerName: "Zay",
          customerWhatsapp: "+6281227113609",
          accountName: "Kucing",
          slotNumber: 5,
          loginAt: parseWibToUtc("2026-12-09", "20:12").toISOString(),
          logoutAt: parseWibToUtc("2026-12-10", "20:12").toISOString(),
        },
        {
          id: "log-2",
          customerName: "Yia",
          customerWhatsapp: "+6285936722602",
          accountName: "Kucing",
          slotNumber: 3,
          loginAt: parseWibToUtc("2026-12-06", "21:10").toISOString(),
          logoutAt: parseWibToUtc("2026-12-10", "21:10").toISOString(),
        },
      ],
      now,
      { batch: "Total habis ({jumlah}):\n{daftar}" }
    );
    expect(customBatch).toContain("Total habis (2):");
    expect(customBatch).toContain("1. *Zay*");
    expect(customBatch).toContain("2. *Yia*");
  });
});
