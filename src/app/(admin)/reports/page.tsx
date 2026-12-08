import Link from "next/link";
import { Download } from "lucide-react";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/shared/empty-state";
import { fetchAccountsWithSlots } from "@/features/accounts/actions";
import {
  computeMonthlyWeekBlocks,
  computePeriodSummary,
} from "@/features/reports/aggregation";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import {
  getMonthNameId,
  getWibDayBoundsUtc,
  getWibMonthDays,
  getWibParts,
} from "@/lib/time/wib";
import type { AccessLog } from "@/types/domain";

export const dynamic = "force-dynamic";

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<{
    account?: string;
    year?: string;
    month?: string;
  }>;
}) {
  const params = await searchParams;
  const now = new Date();
  const nowParts = getWibParts(now);

  const year = Number(params.year) || nowParts.year;
  const month = Math.min(
    12,
    Math.max(1, Number(params.month) || nowParts.month)
  );
  const accountId = params.account || "ALL";

  const days = getWibMonthDays(year, month);
  const rangeStart = getWibDayBoundsUtc(days[0]).start.toISOString();
  const rangeEnd = getWibDayBoundsUtc(days[days.length - 1]).end.toISOString();

  const supabase = await createServerSupabaseClient();
  const [accounts, logsRes] = await Promise.all([
    fetchAccountsWithSlots({ includeArchived: true }),
    supabase
      ? supabase
          .from("access_logs")
          .select("*")
          .is("deleted_at", null)
          .lt("login_at", rangeEnd)
          .gt("logout_at", rangeStart)
      : Promise.resolve({ data: [] as AccessLog[] }),
  ]);

  const selectedAccounts =
    accountId === "ALL"
      ? accounts
      : accounts.filter((a) => a.id === accountId);

  const slotIdSet = new Set(
    selectedAccounts.flatMap((a) => a.slots.map((s) => s.id))
  );
  const logs = ((logsRes.data ?? []) as AccessLog[]).filter((l) =>
    slotIdSet.has(l.slot_id)
  );

  const totalCapacity = selectedAccounts.reduce(
    (sum, a) => sum + (a.slot_capacity ?? 5),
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

  const exportBase = `/api/exports?year=${year}&month=${month}&account=${encodeURIComponent(accountId)}`;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#18181B]">
            Laporan & Ekspor
          </h1>
          <p className="text-sm text-[#71717A]">
            Rekap bulanan, blok minggu 1–5 (Excel), dan okupansi user-hari WIB.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <a
            href={`${exportBase}&format=csv`}
            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[#E4E4E7] bg-white px-4 text-xs font-semibold text-[#18181B] hover:border-[#FDBA74] hover:bg-[#FFF7ED]"
          >
            <Download className="h-4 w-4" />
            Ekspor CSV
          </a>
          <a
            href={`${exportBase}&format=xlsx`}
            className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[#F9531E] px-4 text-xs font-semibold text-white hover:bg-[#EA430F]"
          >
            <Download className="h-4 w-4" />
            Ekspor Excel
          </a>
        </div>
      </div>

      {/* Filter form (GET) */}
      <Card className="p-4">
        <form method="GET" className="grid grid-cols-1 gap-3 sm:grid-cols-4">
          <select
            name="account"
            defaultValue={accountId}
            aria-label="Filter akun"
            className="h-9 rounded-xl border border-[#E4E4E7] bg-white px-3 text-sm"
          >
            <option value="ALL">Semua Akun ({accounts.length})</option>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name} {a.archived_at ? "(Arsip)" : ""}
              </option>
            ))}
          </select>

          <select
            name="month"
            defaultValue={String(month)}
            aria-label="Pilih bulan"
            className="h-9 rounded-xl border border-[#E4E4E7] bg-white px-3 text-sm"
          >
            {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
              <option key={m} value={String(m)}>
                {getMonthNameId(m)}
              </option>
            ))}
          </select>

          <input
            name="year"
            type="number"
            min={2024}
            max={2035}
            defaultValue={year}
            aria-label="Tahun"
            className="h-9 rounded-xl border border-[#E4E4E7] bg-white px-3 text-sm"
          />

          <button
            type="submit"
            className="h-9 rounded-full bg-[#F9531E] px-4 text-sm font-medium text-white hover:bg-[#EA430F] cursor-pointer"
          >
            Terapkan Filter
          </button>
        </form>
      </Card>

      {selectedAccounts.length === 0 ? (
        <EmptyState
          title="Tidak ada akun untuk dilaporkan"
          description="Tambahkan akun Claude terlebih dahulu untuk melihat laporan okupansi."
          action={
            <Link
              href="/accounts"
              className="inline-flex h-9 items-center rounded-full bg-[#F9531E] px-4 text-sm font-medium text-white"
            >
              Buka Daftar Akun
            </Link>
          }
        />
      ) : (
        <>
          {/* Ringkasan KPI */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <Card className="p-4">
              <p className="text-xs text-[#71717A]">Kapasitas Nominal</p>
              <p className="mt-1 text-xl font-bold text-[#18181B]">
                {summary.nominalCapacity}
              </p>
              <p className="text-[11px] text-[#71717A]">
                {totalCapacity} user × {summary.daysCount} hari
              </p>
            </Card>
            <Card className="p-4">
              <p className="text-xs text-[#71717A]">User-Hari Terisi</p>
              <p className="mt-1 text-xl font-bold text-[#EA580C]">
                {summary.occupiedSlotDays}
              </p>
            </Card>
            <Card className="p-4">
              <p className="text-xs text-[#71717A]">User-Hari Kosong</p>
              <p className="mt-1 text-xl font-bold text-[#18181B]">
                {summary.emptySlotDays}
              </p>
            </Card>
            <Card className="p-4">
              <p className="text-xs text-[#71717A]">Okupansi Periode</p>
              <p className="mt-1 text-xl font-bold text-[#18181B]">
                {summary.occupancyPercent === null
                  ? "—"
                  : `${summary.occupancyPercent}%`}
              </p>
            </Card>
            <Card className="p-4">
              <p className="text-xs text-[#71717A]">Login / Logout</p>
              <p className="mt-1 text-xl font-bold text-[#18181B]">
                {summary.loginCount} / {summary.logoutCount}
              </p>
              <p className="text-[11px] text-[#71717A]">
                Rata-rata durasi:{" "}
                {summary.avgDurationHours === null
                  ? "—"
                  : `${summary.avgDurationHours} jam`}
              </p>
            </Card>
          </div>

          {/* Rekap Mingguan 1-5 */}
          <Card className="overflow-hidden">
            <CardHeader>
              <CardTitle>
                Rekap Blok Minggu 1–5 ({getMonthNameId(month)} {year})
              </CardTitle>
            </CardHeader>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead className="bg-[#FFF7ED] text-[#9A3412]">
                  <tr>
                    <th className="border-b border-[#E4E4E7] px-4 py-2.5">
                      Blok Minggu
                    </th>
                    <th className="border-b border-[#E4E4E7] px-4 py-2.5">
                      Tanggal
                    </th>
                    <th className="border-b border-[#E4E4E7] px-4 py-2.5">
                      Terisi
                    </th>
                    <th className="border-b border-[#E4E4E7] px-4 py-2.5">
                      Kapasitas
                    </th>
                    <th className="border-b border-[#E4E4E7] px-4 py-2.5">
                      Kosong
                    </th>
                    <th className="border-b border-[#E4E4E7] px-4 py-2.5">
                      Okupansi
                    </th>
                    <th className="border-b border-[#E4E4E7] px-4 py-2.5">
                      Login
                    </th>
                    <th className="border-b border-[#E4E4E7] px-4 py-2.5">
                      Logout
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4E4E7]">
                  {weekBlocks.map((w) => (
                    <tr key={w.weekNumber} className="hover:bg-[#FFF7ED]/40">
                      <td className="px-4 py-2.5 font-semibold text-[#18181B]">
                        {w.label}
                      </td>
                      <td className="px-4 py-2.5">
                        {w.startDay}–{w.endDay}
                      </td>
                      <td className="px-4 py-2.5">{w.occupiedSlotDays}</td>
                      <td className="px-4 py-2.5">{w.nominalCapacity}</td>
                      <td className="px-4 py-2.5">{w.emptySlotDays}</td>
                      <td className="px-4 py-2.5 font-semibold">
                        {w.occupancyPercent === null
                          ? "—"
                          : `${w.occupancyPercent}%`}
                      </td>
                      <td className="px-4 py-2.5">{w.loginCount}</td>
                      <td className="px-4 py-2.5">{w.logoutCount}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}
    </div>
  );
}
