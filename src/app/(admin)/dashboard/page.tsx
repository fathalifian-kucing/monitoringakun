import Link from "next/link";
import {
  AlertTriangle,
  ArrowUpRight,
  CalendarDays,
  Clock,
  KeyRound,
  LogIn,
  LogOut,
  Users,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  AccessStatusBadge,
  AccountStatusBadge,
} from "@/components/shared/status-badge";
import { fetchAccountsWithSlots } from "@/features/accounts/actions";
import { fetchAccessLogs } from "@/features/access-logs/actions";
import { DashboardCharts } from "@/features/dashboard/dashboard-charts";
import {
  computeMonthlyWeekBlocks,
  computePeriodSummary,
} from "@/features/reports/aggregation";
import { requireActiveMember } from "@/lib/auth/session";
import {
  computeAccessStatus,
  evaluateAccountStatus,
  formatCountdownMs,
  formatWibDateTime,
  getMonthNameId,
  getWibDayBoundsUtc,
  getWibMonthDays,
  getWibParts,
} from "@/lib/time/wib";
import { maskWhatsapp } from "@/lib/utils";

export const dynamic = "force-dynamic";

function getWibGreeting(hour: number): string {
  if (hour >= 4 && hour < 11) return "Selamat pagi";
  if (hour >= 11 && hour < 15) return "Selamat siang";
  if (hour >= 15 && hour < 18) return "Selamat sore";
  return "Selamat malam";
}

export default async function DashboardPage() {
  const { profile } = await requireActiveMember();
  const now = new Date();
  const todayParts = getWibParts(now);
  const { start: todayStart, end: todayEnd } = getWibDayBoundsUtc(
    todayParts.dateStr
  );

  const [accounts, logsRes] = await Promise.all([
    fetchAccountsWithSlots(),
    fetchAccessLogs({ page: 1, pageSize: 100, includeCount: false }),
  ]);

  const logs = logsRes.items;
  const eligibleAccounts = accounts.filter(
    (a) => evaluateAccountStatus(a, now).isEligibleForNewLog
  );
  const eligibleAccountIds = new Set(eligibleAccounts.map((a) => a.id));

  const totalOperationalSlots = eligibleAccounts.reduce(
    (sum, a) => sum + (a.slot_capacity ?? 5),
    0
  );
  const totalAllCapacity = accounts.reduce(
    (sum, a) => sum + (a.slot_capacity ?? 5),
    0
  );
  const activeSlotIds = new Set<string>();
  const problemActiveLogs: typeof logs = [];

  for (const log of logs) {
    const startMs = new Date(log.login_at).getTime();
    const endMs = new Date(log.logout_at).getTime();
    if (startMs <= now.getTime() && now.getTime() < endMs) {
      if (eligibleAccountIds.has(log.account_id)) {
        activeSlotIds.add(log.slot_id);
      } else {
        problemActiveLogs.push(log);
      }
    }
  }

  const activeSlotsCount = activeSlotIds.size;
  const availableSlotsCount = Math.max(
    0,
    totalOperationalSlots - activeSlotsCount
  );

  const loginsToday = logs.filter((l) => {
    const t = new Date(l.login_at).getTime();
    return t >= todayStart.getTime() && t < todayEnd.getTime();
  }).length;

  const logoutsToday = logs.filter((l) => {
    const t = new Date(l.logout_at).getTime();
    return t >= todayStart.getTime() && t < todayEnd.getTime();
  }).length;

  const expiredTodayCount = logs.filter((l) => {
    const endMs = new Date(l.logout_at).getTime();
    return endMs <= now.getTime() && endMs >= todayStart.getTime();
  }).length;

  const upcomingLogouts = logs
    .filter((l) => {
      const s = new Date(l.login_at).getTime();
      const e = new Date(l.logout_at).getTime();
      return s <= now.getTime() && now.getTime() < e;
    })
    .sort(
      (a, b) =>
        new Date(a.logout_at).getTime() - new Date(b.logout_at).getTime()
    )
    .slice(0, 6);

  const monthDays = getWibMonthDays(todayParts.year, todayParts.month);
  const monthSummary = computePeriodSummary(
    logs,
    monthDays,
    accounts.length,
    totalAllCapacity
  );
  const weekBlocks = computeMonthlyWeekBlocks(
    logs,
    todayParts.year,
    todayParts.month,
    accounts.length,
    totalAllCapacity
  );

  const greeting = getWibGreeting(todayParts.hour);
  const firstName = profile.full_name.split(" ")[0] || "Admin";
  const monthLabel = `${getMonthNameId(todayParts.month)} ${todayParts.year}`;

  const actionCards = [
    {
      label: "Akun Aktif",
      value: `${eligibleAccounts.length}`,
      sub: `Dari ${accounts.length} akun terdaftar`,
      href: "/accounts",
      Icon: KeyRound,
    },
    {
      label: "User Terisi (Jadwal)",
      value: `${activeSlotsCount}`,
      sub: `${availableSlotsCount} user tersedia saat ini`,
      href: "/calendar",
      Icon: Users,
    },
    {
      label: "Login Hari Ini",
      value: `${loginsToday}`,
      sub: `${logoutsToday} jadwal logout hari ini`,
      href: "/users",
      Icon: LogIn,
    },
    {
      label: "Masa Akses Habis",
      value: `${expiredTodayCount}`,
      sub: "Jadwal berakhir hari ini WIB",
      href: "/logout-schedule",
      Icon: LogOut,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Greeting Header — ala Admin Ngampus */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#18181B]">
            {greeting}, {firstName}
          </h1>
          <p className="mt-0.5 text-sm text-[#71717A]">
            Jadwal akses user yang perlu dipantau dan ringkasan okupansi WIB.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/calendar"
            className="inline-flex h-9 items-center gap-2 rounded-full border border-[#E4E4E7] bg-white px-4 text-xs font-medium text-[#18181B] hover:border-[#FDBA74] hover:bg-[#FFF7ED]"
          >
            <CalendarDays className="h-3.5 w-3.5 text-[#F9531E]" />
            <span>{monthLabel}</span>
          </Link>
          <Link
            href="/users"
            className="inline-flex h-9 items-center gap-2 rounded-full bg-[#F9531E] px-4 text-xs font-semibold text-white hover:bg-[#EA430F]"
          >
            <span>+ Catat Jadwal</span>
          </Link>
        </div>
      </div>

      {problemActiveLogs.length > 0 && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-[#FCA5A5] bg-[#FEE2E2] p-4 text-sm text-[#991B1B]">
          <AlertTriangle className="h-5 w-5 shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold">
              Perhatian: Terdapat {problemActiveLogs.length} jadwal berjalan pada
              akun berstatus On Hold / Restricted / Expired.
            </p>
            <p className="text-xs mt-0.5">
              Periksa detail akun untuk penyesuaian operasional.
            </p>
          </div>
        </div>
      )}

      {/* Baris 4 Kartu "Perlu dipantau" */}
      <div className="space-y-2.5">
        <p className="text-xs font-medium text-[#71717A]">Perlu dipantau</p>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {actionCards.map(({ label, value, sub, href, Icon }) => (
            <Link key={label} href={href} className="block group">
              <Card className="h-full transition-colors group-hover:border-[#FDBA74]">
                <CardContent className="p-5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <span className="flex h-8 w-8 items-center justify-center rounded-xl border border-[#FED7AA] bg-[#FFF7ED] text-[#EA580C]">
                        <Icon className="h-4 w-4" />
                      </span>
                      <span className="text-xs font-medium text-[#52525B]">
                        {label}
                      </span>
                    </div>
                    <ArrowUpRight className="h-4 w-4 text-[#A1A1AA] transition-colors group-hover:text-[#F9531E]" />
                  </div>
                  <p className="mt-3 text-3xl font-bold tracking-tight text-[#18181B] tabular-nums">
                    {value}
                  </p>
                  <p className="mt-1 text-xs text-[#71717A]">{sub}</p>
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      </div>

      {/* 2 Kartu Ringkasan Utama — ala Omzet & Menunggu Refund */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Card>
          <CardContent className="p-6">
            <p className="text-xs font-medium text-[#71717A]">
              Okupansi User-Hari ({monthLabel})
            </p>
            <p className="mt-2 text-3xl font-bold tracking-tight text-[#18181B] tabular-nums">
              {monthSummary.occupancyPercent === null
                ? "—"
                : `${monthSummary.occupancyPercent}%`}
            </p>
            <p className="mt-1.5 text-xs text-[#71717A]">
              {monthSummary.occupiedSlotDays} terisi dari{" "}
              {monthSummary.nominalCapacity} kapasitas user-hari nominal
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-6">
            <p className="text-xs font-medium text-[#71717A]">
              Kapasitas Operasional Saat Ini
            </p>
            <p className="mt-2 text-3xl font-bold tracking-tight text-[#18181B] tabular-nums">
              {availableSlotsCount}{" "}
              <span className="text-base font-medium text-[#71717A]">
                / {totalOperationalSlots} user kosong
              </span>
            </p>
            <p className="mt-1.5 text-xs text-[#71717A]">
              Berdasarkan jadwal aktif pada {eligibleAccounts.length} akun
              eligible
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Charts */}
      <DashboardCharts
        daily={monthSummary.daily}
        weekBlocks={weekBlocks}
        totalLogins={monthSummary.loginCount}
        totalLogouts={monthSummary.logoutCount}
        monthLabel={monthLabel}
      />

      {/* Agenda Logout Terdekat & Ringkasan Akun */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        <Card className="overflow-hidden">
          <CardHeader className="flex flex-row items-center justify-between">
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-[#F9531E]" />
              <CardTitle>Agenda Logout Terdekat</CardTitle>
            </div>
            <Link
              href="/logout-schedule"
              className="text-xs font-semibold text-[#EA580C] hover:underline"
            >
              Lihat semua →
            </Link>
          </CardHeader>
          <CardContent className="p-0">
            {upcomingLogouts.length === 0 ? (
              <p className="p-6 text-center text-xs text-[#71717A]">
                Tidak ada jadwal aktif yang akan berakhir.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#FFF7ED] text-[#9A3412] border-b border-[#E4E4E7]">
                    <tr>
                      <th className="px-4 py-2.5 font-semibold">Pengguna</th>
                      <th className="px-4 py-2.5 font-semibold">Akun / User</th>
                      <th className="px-4 py-2.5 font-semibold">Logout WIB</th>
                      <th className="px-4 py-2.5 font-semibold">Sisa</th>
                      <th className="px-4 py-2.5 font-semibold">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E4E4E7]">
                    {upcomingLogouts.map((log) => (
                      <tr key={log.id} className="hover:bg-[#FFF7ED]/40">
                        <td className="px-4 py-2.5">
                          <p className="font-semibold text-[#18181B]">
                            {log.customer_name}
                          </p>
                          <p className="text-[11px] text-[#71717A]">
                            {maskWhatsapp(log.whatsapp_number)}
                          </p>
                        </td>
                        <td className="px-4 py-2.5 text-[#52525B]">
                          {log.account_name} (User {log.slot_number})
                        </td>
                        <td className="px-4 py-2.5 whitespace-nowrap text-[#52525B]">
                          {formatWibDateTime(log.logout_at)}
                        </td>
                        <td className="px-4 py-2.5 font-semibold text-[#EA580C] whitespace-nowrap">
                          {formatCountdownMs(
                            new Date(log.logout_at).getTime() - now.getTime()
                          )}
                        </td>
                        <td className="px-4 py-2.5">
                          <AccessStatusBadge
                            status={computeAccessStatus(
                              now,
                              log.login_at,
                              log.logout_at
                            )}
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="overflow-hidden">
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>Ringkasan Akun & User</CardTitle>
            <Link
              href="/accounts"
              className="text-xs font-semibold text-[#EA580C] hover:underline"
            >
              Kelola akun →
            </Link>
          </CardHeader>
          <CardContent className="p-0">
            {accounts.length === 0 ? (
              <p className="p-6 text-center text-xs text-[#71717A]">
                Belum ada akun Claude terdaftar.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#FFF7ED] text-[#9A3412] border-b border-[#E4E4E7]">
                    <tr>
                      <th className="px-4 py-2.5 font-semibold">Akun</th>
                      <th className="px-4 py-2.5 font-semibold">Paket</th>
                      <th className="px-4 py-2.5 font-semibold">Terpakai</th>
                      <th className="px-4 py-2.5 font-semibold">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E4E4E7]">
                    {accounts.map((acc) => {
                      const { effectiveStatus } = evaluateAccountStatus(
                        acc,
                        now
                      );
                      const usedSlots = new Set(
                        logs
                          .filter(
                            (l) =>
                              l.account_id === acc.id &&
                              new Date(l.login_at).getTime() <= now.getTime() &&
                              now.getTime() < new Date(l.logout_at).getTime()
                          )
                          .map((l) => l.slot_id)
                      ).size;
                      return (
                        <tr key={acc.id} className="hover:bg-[#FFF7ED]/40">
                          <td className="px-4 py-2.5 font-semibold text-[#18181B]">
                            <Link
                              href={`/accounts/${acc.id}`}
                              className="hover:text-[#EA580C] hover:underline"
                            >
                              {acc.name}
                            </Link>
                          </td>
                          <td className="px-4 py-2.5 text-[#52525B]">
                            {acc.plan}
                          </td>
                          <td className="px-4 py-2.5 text-[#52525B]">
                            {usedSlots} / {acc.slot_capacity ?? 5} user
                          </td>
                          <td className="px-4 py-2.5">
                            <AccountStatusBadge status={effectiveStatus} />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
