import { fetchAccountsWithSlots } from "@/features/accounts/actions";
import { fetchCalendarLogs } from "@/features/calendar/actions";
import { CalendarView } from "@/features/calendar/calendar-view";
import { getWibParts, isValidCalendarDate } from "@/lib/time/wib";

export const dynamic = "force-dynamic";

export default async function CalendarPage({
  searchParams,
}: {
  searchParams: Promise<{
    account?: string;
    year?: string;
    month?: string;
    mode?: string;
    week?: string;
    day?: string;
    start?: string;
    end?: string;
  }>;
}) {
  const params = await searchParams;
  const now = new Date();
  const todayParts = getWibParts(now);

  const year = Number(params.year) || todayParts.year;
  const month = Math.min(12, Math.max(1, Number(params.month) || todayParts.month));
  const mode =
    params.mode === "weekly" ||
    params.mode === "daily" ||
    params.mode === "range"
      ? params.mode
      : "monthly";
  const weekNum = Math.min(5, Math.max(1, Number(params.week) || 1));
  const dayStr = params.day || todayParts.dateStr;

  const validRange =
    mode === "range" &&
    params.start &&
    params.end &&
    isValidCalendarDate(params.start) &&
    isValidCalendarDate(params.end);

  const rangeStart = validRange
    ? params.start! <= params.end!
      ? params.start!
      : params.end!
    : todayParts.dateStr;
  const rangeEnd = validRange
    ? params.start! <= params.end!
      ? params.end!
      : params.start!
    : todayParts.dateStr;

  // Jalankan fetch akun & log bulan paralel agar hanya 1 round-trip database
  const [accounts, rawLogs] = await Promise.all([
    fetchAccountsWithSlots(),
    fetchCalendarLogs({
      accountId: params.account || undefined,
      year,
      month,
      startDate: mode === "range" ? rangeStart : undefined,
      endDate: mode === "range" ? rangeEnd : undefined,
    }),
  ]);

  const selectedAccount =
    accounts.find((a) => a.id === params.account) ?? accounts[0] ?? null;

  const selectedSlotIds = selectedAccount
    ? new Set(selectedAccount.slots.map((s) => s.id))
    : null;
  const logs = selectedSlotIds
    ? rawLogs.filter((l) => selectedSlotIds.has(l.slot_id))
    : [];

  return (
    <CalendarView
      accounts={accounts}
      selectedAccountId={selectedAccount?.id ?? ""}
      year={year}
      month={month}
      mode={mode}
      weekNum={weekNum}
      dayStr={dayStr}
      rangeStart={rangeStart}
      rangeEnd={rangeEnd}
      logs={logs}
      todayWib={todayParts.dateStr}
      nowIso={now.toISOString()}
    />
  );
}
