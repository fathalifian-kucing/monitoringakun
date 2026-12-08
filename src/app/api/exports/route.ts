import { NextRequest, NextResponse } from "next/server";
import ExcelJS from "exceljs";

export const runtime = "nodejs";
import { getAuthContext } from "@/lib/auth/session";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import {
  computeMonthlyWeekBlocks,
  computePeriodSummary,
  sanitizeCsvCell,
} from "@/features/reports/aggregation";
import {
  computeDurationHours,
  formatWibDateTime,
  getMonthNameId,
  getWibDayBoundsUtc,
  getWibMonthDays,
  getWibParts,
} from "@/lib/time/wib";
import type { AccessLogWithRelation } from "@/types/domain";

export async function GET(request: NextRequest) {
  const ctx = await getAuthContext();
  if (ctx.status === "unauthenticated" || ctx.status === "unconfigured") {
    return NextResponse.json(
      { error: "Autentikasi diperlukan." },
      { status: 401 }
    );
  }
  if (ctx.status === "inactive_member") {
    return NextResponse.json(
      { error: "Keanggotaan tidak aktif." },
      { status: 403 }
    );
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    return NextResponse.json(
      { error: "Database belum dikonfigurasi." },
      { status: 500 }
    );
  }

  const { searchParams } = request.nextUrl;
  const format = searchParams.get("format") === "xlsx" ? "xlsx" : "csv";
  const accountId = searchParams.get("account") || "ALL";
  const now = new Date();
  const nowParts = getWibParts(now);
  const year = Number(searchParams.get("year")) || nowParts.year;
  const month = Math.min(
    12,
    Math.max(1, Number(searchParams.get("month")) || nowParts.month)
  );

  const days = getWibMonthDays(year, month);
  const rangeStart = getWibDayBoundsUtc(days[0]).start.toISOString();
  const rangeEnd = getWibDayBoundsUtc(days[days.length - 1]).end.toISOString();

  let accQuery = supabase.from("accounts").select("id, name, slot_capacity");
  if (accountId !== "ALL") {
    accQuery = accQuery.eq("id", accountId);
  }
  const { data: accounts } = await accQuery;
  const selectedAccounts = accounts ?? [];

  let logQuery = supabase
    .from("access_logs")
    .select(
      `
      *,
      slot:account_slots!inner(
        slot_number,
        account_id,
        account:accounts!inner(id, name, email, status, expiration_date, archived_at)
      )
    `
    )
    .is("deleted_at", null)
    .lt("login_at", rangeEnd)
    .gt("logout_at", rangeStart)
    .order("login_at", { ascending: true })
    .limit(5000);

  if (accountId !== "ALL") {
    logQuery = logQuery.eq("slot.account_id", accountId);
  }

  const { data: rawLogs, error: logErr } = await logQuery;
  if (logErr) {
    return NextResponse.json(
      { error: "Gagal mengambil data laporan." },
      { status: 500 }
    );
  }

  const logs: AccessLogWithRelation[] = (rawLogs ?? []).map((row) => {
    const slotRel = Array.isArray(row.slot) ? row.slot[0] : row.slot;
    const accRel = slotRel
      ? Array.isArray(slotRel.account)
        ? slotRel.account[0]
        : slotRel.account
      : null;
    return {
      ...row,
      slot_number: slotRel?.slot_number ?? 1,
      account_id: accRel?.id ?? "",
      account_name: accRel?.name ?? "",
      account_email: accRel?.email ?? "",
      account_status: accRel?.status ?? "Aktif",
      account_expiration_date: accRel?.expiration_date ?? "",
      account_archived_at: accRel?.archived_at ?? null,
    };
  });

  const periodStr = `${year}-${String(month).padStart(2, "0")}`;
  const exportTimeWib = formatWibDateTime(now);

  if (format === "csv") {
    const headers = [
      "ID Log",
      "Akun",
      "User",
      "Nama Pengguna",
      "No. WhatsApp",
      "Lokasi",
      "Paket",
      "Login (WIB)",
      "Logout (WIB)",
      "Durasi (Jam)",
      "Catatan",
    ];
    const lines = [
      headers.map(sanitizeCsvCell).join(","),
      ...logs.map((l) =>
        [
          l.id,
          l.account_name,
          `User ${l.slot_number}`,
          l.customer_name,
          l.whatsapp_number,
          l.location,
          l.package_type,
          formatWibDateTime(l.login_at),
          formatWibDateTime(l.logout_at),
          computeDurationHours(l.login_at, l.logout_at),
          l.notes ?? "",
        ]
          .map(sanitizeCsvCell)
          .join(",")
      ),
    ];

    const csvContent = "\uFEFF" + lines.join("\r\n");
    return new NextResponse(csvContent, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="monitoring-claude-${periodStr}.csv"`,
      },
    });
  }

  // Format XLSX menggunakan ExcelJS
  const totalCapacity = selectedAccounts.reduce(
    (sum, a) => sum + ((a as { slot_capacity?: number }).slot_capacity ?? 5),
    0
  );
  const summary = computePeriodSummary(
    logs,
    days,
    selectedAccounts.length,
    totalCapacity
  );
  const weekBlocks = computeMonthlyWeekBlocks(
    logs,
    year,
    month,
    selectedAccounts.length,
    totalCapacity
  );

  const wb = new ExcelJS.Workbook();
  const wsRingkasan = wb.addWorksheet("Ringkasan");
  wsRingkasan.addRow(["Laporan Monitoring Akun Claude (WIB)"]);
  wsRingkasan.addRow([`Periode: ${getMonthNameId(month)} ${year}`]);
  wsRingkasan.addRow([
    `Cakupan Akun: ${
      accountId === "ALL"
        ? `Semua (${selectedAccounts.length} akun)`
        : selectedAccounts[0]?.name ?? "-"
    }`,
  ]);
  wsRingkasan.addRow([`Diekspor pada: ${exportTimeWib}`]);
  wsRingkasan.addRow([]);
  wsRingkasan.addRow(["Metrik Bulanan", "Nilai"]);
  wsRingkasan.addRow(["Kapasitas Nominal (User-Hari)", summary.nominalCapacity]);
  wsRingkasan.addRow(["User-Hari Terisi", summary.occupiedSlotDays]);
  wsRingkasan.addRow(["User-Hari Kosong", summary.emptySlotDays]);
  wsRingkasan.addRow([
    "Okupansi (%)",
    summary.occupancyPercent === null ? "—" : `${summary.occupancyPercent}%`,
  ]);
  wsRingkasan.addRow(["Total Login", summary.loginCount]);
  wsRingkasan.addRow(["Total Logout", summary.logoutCount]);
  wsRingkasan.addRow([]);
  wsRingkasan.addRow([
    "Blok Minggu",
    "Rentang Tanggal",
    "Terisi",
    "Kapasitas",
    "Kosong",
    "Okupansi (%)",
    "Login",
    "Logout",
  ]);
  for (const w of weekBlocks) {
    wsRingkasan.addRow([
      w.label,
      `${w.startDay}–${w.endDay}`,
      w.occupiedSlotDays,
      w.nominalCapacity,
      w.emptySlotDays,
      w.occupancyPercent === null ? "—" : w.occupancyPercent,
      w.loginCount,
      w.logoutCount,
    ]);
  }

  const wsLog = wb.addWorksheet("Log");
  wsLog.addRow([
    "ID Log",
    "Akun",
    "User",
    "Nama Pengguna",
    "No. WhatsApp",
    "Lokasi",
    "Paket",
    "Login (WIB)",
    "Logout (WIB)",
    "Durasi (Jam)",
    "Catatan",
  ]);

  for (const l of logs) {
    const row = wsLog.addRow([
      l.id,
      l.account_name,
      `User ${l.slot_number}`,
      l.customer_name,
      String(l.whatsapp_number),
      l.location,
      l.package_type,
      formatWibDateTime(l.login_at),
      formatWibDateTime(l.logout_at),
      computeDurationHours(l.login_at, l.logout_at),
      l.notes ?? "",
    ]);
    // Pastikan kolom nomor WA bertipe text eksplisit
    const waCell = row.getCell(5);
    waCell.numFmt = "@";
  }

  const buffer = await wb.xlsx.writeBuffer();
  return new NextResponse(Buffer.from(buffer), {
    status: 200,
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="monitoring-claude-${periodStr}.xlsx"`,
    },
  });
}
