"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Calendar as CalendarIcon,
  CalendarRange,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  LogOut,
  Plus,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Select } from "@/components/ui/input";
import {
  AccessStatusBadge,
  AccountStatusBadge,
} from "@/components/shared/status-badge";
import { CalendarRangePicker } from "@/components/shared/calendar-range-picker";
import { EmptyState } from "@/components/shared/empty-state";
import type { AccountWithSlots } from "@/features/accounts/actions";
import {
  AccessLogFormDialog,
  type PrefillAccessLog,
} from "@/features/access-logs/access-log-form-dialog";
import { ManualLogoutDialog } from "@/features/access-logs/manual-logout-dialog";
import {
  computeAccessStatus,
  evaluateAccountStatus,
  formatDateStrShort,
  formatWibDateTime,
  getMonthNameId,
  getWibDayBoundsUtc,
  getWibParts,
  getWibWeekBlocks,
} from "@/lib/time/wib";
import { formatWaLink } from "@/lib/validation/whatsapp";
import type { AccessLog, AccessLogWithRelation } from "@/types/domain";

type CalendarMode = "monthly" | "weekly" | "daily" | "range";

function buildDateRangeArray(startStr: string, endStr: string): string[] {
  const res: string[] = [];
  const [sy, sm, sd] = startStr.split("-").map(Number);
  const [ey, em, ed] = endStr.split("-").map(Number);
  const cur = new Date(Date.UTC(sy, sm - 1, sd));
  const end = new Date(Date.UTC(ey, em - 1, ed));
  let guard = 0;
  while (cur.getTime() <= end.getTime() && guard < 62) {
    const y = cur.getUTCFullYear();
    const m = String(cur.getUTCMonth() + 1).padStart(2, "0");
    const d = String(cur.getUTCDate()).padStart(2, "0");
    res.push(`${y}-${m}-${d}`);
    cur.setUTCDate(cur.getUTCDate() + 1);
    guard++;
  }
  return res;
}

export function CalendarView({
  accounts,
  selectedAccountId,
  year,
  month,
  mode,
  weekNum,
  dayStr,
  rangeStart,
  rangeEnd,
  logs,
  todayWib,
  nowIso,
}: {
  accounts: AccountWithSlots[];
  selectedAccountId: string;
  year: number;
  month: number;
  mode: CalendarMode;
  weekNum: number;
  dayStr: string;
  rangeStart: string;
  rangeEnd: string;
  logs: AccessLog[];
  todayWib: string;
  nowIso: string;
}) {
  const router = useRouter();
  const [isPending, startTransition] = React.useTransition();
  const serverViewKey = `${selectedAccountId}|${year}|${month}|${mode}|${weekNum}|${dayStr}`;
  const [localView, setLocalView] = React.useState<{
    key: string;
    mode: CalendarMode;
    weekNum: number;
    dayStr: string;
  } | null>(null);

  const activeMode =
    localView && localView.key === serverViewKey ? localView.mode : mode;
  const activeWeekNum =
    localView && localView.key === serverViewKey ? localView.weekNum : weekNum;
  const activeDayStr =
    localView && localView.key === serverViewKey ? localView.dayStr : dayStr;

  const now = React.useMemo(() => new Date(nowIso), [nowIso]);
  const account = accounts.find((a) => a.id === selectedAccountId) ?? null;

  const parsedLogsBySlot = React.useMemo(() => {
    const map = new Map<
      string,
      Array<{ log: AccessLog; startMs: number; endMs: number }>
    >();
    for (const log of logs) {
      const entry = {
        log,
        startMs: new Date(log.login_at).getTime(),
        endMs: new Date(log.logout_at).getTime(),
      };
      const list = map.get(log.slot_id);
      if (list) {
        list.push(entry);
      } else {
        map.set(log.slot_id, [entry]);
      }
    }
    for (const list of map.values()) {
      list.sort((a, b) => a.startMs - b.startMs);
    }
    return map;
  }, [logs]);

  const [formOpen, setFormOpen] = React.useState(false);
  const [prefill, setPrefill] = React.useState<PrefillAccessLog | null>(null);
  const [editingLog, setEditingLog] =
    React.useState<AccessLogWithRelation | null>(null);
  const [manualLogoutTarget, setManualLogoutTarget] =
    React.useState<AccessLogWithRelation | null>(null);
  const [detailLogs, setDetailLogs] = React.useState<{
    slotId: string;
    slotNumber: number;
    rawDate: string;
    dateLabel: string;
    items: AccessLog[];
  } | null>(null);

  const [rangePopoverOpen, setRangePopoverOpen] = React.useState(false);
  const [gridRangeDraft, setGridRangeDraft] = React.useState<{
    slotId: string;
    slotNumber: number;
    startDate: string;
  } | null>(null);

  const rangePopoverRef = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    if (!rangePopoverOpen) return;
    const onClick = (e: MouseEvent) => {
      if (
        rangePopoverRef.current &&
        !rangePopoverRef.current.contains(e.target as Node)
      ) {
        setRangePopoverOpen(false);
      }
    };
    window.addEventListener("mousedown", onClick);
    return () => window.removeEventListener("mousedown", onClick);
  }, [rangePopoverOpen]);

  const weekBlocks = React.useMemo(
    () => getWibWeekBlocks(year, month),
    [year, month]
  );

  const activeWeekBlock =
    weekBlocks.find((b) => b.weekNumber === activeWeekNum) ?? weekBlocks[0];

  const visibleDates = React.useMemo(() => {
    if (activeMode === "weekly") return activeWeekBlock.dates;
    if (activeMode === "daily") return [activeDayStr];
    if (activeMode === "range") return buildDateRangeArray(rangeStart, rangeEnd);
    return weekBlocks.flatMap((b) => b.dates);
  }, [activeMode, activeWeekBlock, weekBlocks, activeDayStr, rangeStart, rangeEnd]);

  const visibleDateBounds = React.useMemo(() => {
    const map = new Map<string, { startMs: number; endMs: number }>();
    for (const d of visibleDates) {
      const { start, end } = getWibDayBoundsUtc(d);
      map.set(d, { startMs: start.getTime(), endMs: end.getTime() });
    }
    return map;
  }, [visibleDates]);

  function navigate(params: {
    account?: string;
    year?: number;
    month?: number;
    mode?: CalendarMode;
    week?: number;
    day?: string;
    start?: string;
    end?: string;
  }) {
    const nextAccount = params.account ?? selectedAccountId;
    const nextYear = params.year ?? year;
    const nextMonth = params.month ?? month;
    const nextMode = params.mode ?? activeMode;
    const nextWeek = params.week ?? activeWeekNum;
    const nextDay = params.day ?? activeDayStr;

    const sp = new URLSearchParams();
    sp.set("account", nextAccount);
    sp.set("year", String(nextYear));
    sp.set("month", String(nextMonth));
    sp.set("mode", nextMode);
    if (nextMode === "weekly") {
      sp.set("week", String(nextWeek));
    }
    if (nextMode === "daily") {
      sp.set("day", nextDay);
    }
    if (nextMode === "range") {
      sp.set("start", params.start ?? rangeStart);
      sp.set("end", params.end ?? rangeEnd);
    }

    const loadedMonthPrefix = `${year}-${String(month).padStart(2, "0")}-`;
    const canSwitchLocally =
      mode !== "range" &&
      nextMode !== "range" &&
      nextAccount === selectedAccountId &&
      nextYear === year &&
      nextMonth === month &&
      (nextMode !== "daily" || nextDay.startsWith(loadedMonthPrefix));

    if (canSwitchLocally) {
      setLocalView({
        key: serverViewKey,
        mode: nextMode,
        weekNum: nextWeek,
        dayStr: nextDay,
      });
      window.history.replaceState(null, "", `/calendar?${sp.toString()}`);
      return;
    }

    startTransition(() => {
      router.push(`/calendar?${sp.toString()}`);
    });
  }

  function stepMonth(delta: number) {
    let nextMonth = month + delta;
    let nextYear = year;
    if (nextMonth < 1) {
      nextMonth = 12;
      nextYear -= 1;
    } else if (nextMonth > 12) {
      nextMonth = 1;
      nextYear += 1;
    }
    navigate({ year: nextYear, month: nextMonth, mode: "monthly", week: 1 });
  }

  if (!account) {
    return (
      <EmptyState
        title="Belum ada akun Claude"
        description="Tambahkan akun Claude terlebih dahulu di menu Daftar Akun untuk melihat kalender user."
      />
    );
  }

  const { effectiveStatus, isEligibleForNewLog } = evaluateAccountStatus(
    account,
    now
  );
  const slots = [...account.slots].sort((a, b) => a.slot_number - b.slot_number);

  function toRelationLog(log: AccessLog, slotNumber: number): AccessLogWithRelation {
    return {
      ...log,
      slot_number: slotNumber,
      account_id: account!.id,
      account_name: account!.name,
      account_email: account!.email,
      account_status: account!.status,
      account_expiration_date: account!.expiration_date,
      account_archived_at: account!.archived_at,
    };
  }

  function handleEmptyCellClick(
    slotId: string,
    slotNumber: number,
    date: string,
    hour?: string
  ) {
    if (!isEligibleForNewLog) return;

    const liveWib = getWibParts(new Date());
    const effectiveHour =
      hour ?? (date === liveWib.dateStr ? liveWib.timeStr : "09:00");

    // Mode Harian tetap langsung buka form 1 jam
    if (activeMode === "daily") {
      setEditingLog(null);
      setPrefill({
        accountId: account!.id,
        slotId,
        loginDate: date,
        loginTime: effectiveHour,
      });
      setFormOpen(true);
      return;
    }

    // 2-klik pilih rentang langsung di grid kalender
    if (!gridRangeDraft || gridRangeDraft.slotId !== slotId) {
      setGridRangeDraft({ slotId, slotNumber, startDate: date });
      return;
    }

    const start =
      gridRangeDraft.startDate <= date ? gridRangeDraft.startDate : date;
    const end =
      gridRangeDraft.startDate <= date ? date : gridRangeDraft.startDate;
    const startHour =
      hour ?? (start === liveWib.dateStr ? liveWib.timeStr : "09:00");
    setGridRangeDraft(null);
    setEditingLog(null);
    setPrefill({
      accountId: account!.id,
      slotId,
      loginDate: start,
      loginTime: startHour,
      logoutDate: end,
      logoutTime:
        end === start ? (startHour >= "18:00" ? "23:59" : "18:00") : startHour,
    });
    setFormOpen(true);
  }

  return (
    <div className="flex flex-1 flex-col space-y-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#18181B]">
            Kalender Monitoring User
          </h1>
          <p className="text-sm text-[#71717A]">
            Pilih rentang tanggal dengan 2 kali klik pada kalender atau grid
            user (WIB).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              const t = getWibParts(now);
              navigate({
                mode: "monthly",
                year: t.year,
                month: t.month,
                day: t.dateStr,
                week: Math.min(5, Math.ceil(t.day / 7)),
              });
            }}
          >
            Hari Ini
          </Button>
          <Button
            size="sm"
            disabled={!isEligibleForNewLog}
            onClick={() => {
              setEditingLog(null);
              setPrefill({
                accountId: account.id,
                loginDate: activeMode === "range" ? rangeStart : todayWib,
                logoutDate: activeMode === "range" ? rangeEnd : undefined,
              });
              setFormOpen(true);
            }}
          >
            <Plus className="h-4 w-4" />
            Tambah Pengguna
          </Button>
        </div>
      </div>

      {/* Filter & Navigation Bar */}
      <Card className="p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            <Select
              aria-label="Pilih akun Claude"
              className="w-full sm:w-64"
              value={account.id}
              onChange={(e) => navigate({ account: e.target.value })}
            >
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} ({a.email})
                </option>
              ))}
            </Select>
            <AccountStatusBadge status={effectiveStatus} />
          </div>

          {/* Mode switcher + Popover Rentang Tanggal 2-Klik */}
          <div className="flex flex-wrap items-center gap-2">
            <div ref={rangePopoverRef} className="relative">
              <button
                type="button"
                onClick={() => setRangePopoverOpen((o) => !o)}
                className={`inline-flex h-8 items-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold transition-colors cursor-pointer ${
                  activeMode === "range"
                    ? "border-[#F9531E] bg-[#FFF7ED] text-[#EA580C]"
                    : "border-[#E4E4E7] bg-white text-[#52525B] hover:border-[#FDBA74] hover:bg-[#FFF7ED]"
                }`}
              >
                <CalendarRange className="h-3.5 w-3.5 text-[#F9531E]" />
                <span>
                  {activeMode === "range"
                    ? `${formatDateStrShort(rangeStart)} – ${formatDateStrShort(
                        rangeEnd
                      )}`
                    : "Pilih Rentang Tanggal"}
                </span>
              </button>

              {rangePopoverOpen && (
                <div className="absolute left-0 right-auto sm:left-auto sm:right-0 mt-2 w-[min(calc(100vw-2rem),20rem)] z-40 rounded-2xl bg-white shadow-sm">
                  <CalendarRangePicker
                    startDate={activeMode === "range" ? rangeStart : todayWib}
                    endDate={activeMode === "range" ? rangeEnd : todayWib}
                    todayWib={todayWib}
                    onRangeChange={(s, e) => {
                      setRangePopoverOpen(false);
                      navigate({
                        mode: "range",
                        start: s,
                        end: e,
                        year: Number(s.slice(0, 4)),
                        month: Number(s.slice(5, 7)),
                      });
                    }}
                  />
                </div>
              )}
            </div>

            <div className="inline-flex rounded-full border border-[#E4E4E7] bg-[#FAFAFA] p-1">
              {(
                [
                  { id: "monthly", label: "Bulanan" },
                  { id: "weekly", label: "Mingguan" },
                  { id: "daily", label: "Harian" },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => navigate({ mode: m.id })}
                  className={`rounded-full px-3.5 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                    activeMode === m.id
                      ? "bg-[#F9531E] text-white"
                      : "text-[#52525B] hover:text-[#EA580C]"
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E4E4E7] pt-3">
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() => stepMonth(-1)}
              aria-label="Bulan sebelumnya"
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <div className="flex items-center gap-1.5 text-sm font-bold text-[#18181B]">
              <CalendarIcon className="h-4 w-4 text-[#F9531E]" />
              <span>
                {activeMode === "range"
                  ? `${formatDateStrShort(rangeStart)} – ${formatDateStrShort(
                      rangeEnd
                    )}`
                  : `${getMonthNameId(month)} ${year}`}
              </span>
            </div>
            <Button
              size="sm"
              variant="outline"
              onClick={() => stepMonth(1)}
              aria-label="Bulan berikutnya"
            >
              <ChevronRight className="h-4 w-4" />
            </Button>

            {activeMode === "weekly" && (
              <Select
                aria-label="Pilih blok minggu"
                className="ml-0 sm:ml-2 w-full sm:w-44"
                value={String(activeWeekBlock.weekNumber)}
                onChange={(e) => navigate({ week: Number(e.target.value) })}
              >
                {weekBlocks.map((b) => (
                  <option key={b.weekNumber} value={String(b.weekNumber)}>
                    {b.label} (Tgl {b.startDay}–{b.endDay})
                  </option>
                ))}
              </Select>
            )}

            {activeMode === "daily" && (
              <input
                type="date"
                aria-label="Pilih tanggal harian"
                className="ml-0 sm:ml-2 h-9 w-full sm:w-auto rounded-xl border border-[#E4E4E7] px-2.5 text-xs"
                value={activeDayStr}
                onChange={(e) =>
                  e.target.value && navigate({ day: e.target.value })
                }
              />
            )}
          </div>

          {/* Legenda */}
          <div className="flex flex-wrap items-center gap-2 text-[11px]">
            <span className="inline-flex items-center gap-1 rounded-full border border-[#86EFAC] bg-[#BBF7D0] px-2.5 py-0.5 font-semibold text-[#14532D]">
              Log in
            </span>
            <span className="inline-flex items-center gap-1 rounded-full border border-[#FDBA74] bg-[#FED7AA] px-2.5 py-0.5 font-semibold text-[#9A3412]">
              Aktif
            </span>
            <span className="inline-flex items-center gap-1 rounded-full border border-[#FCA5A5] bg-[#FECACA] px-2.5 py-0.5 font-semibold text-[#991B1B]">
              Log out
            </span>
            <span className="inline-flex items-center gap-1 rounded-full border border-[#FED7AA] bg-[#FFF7ED] px-2.5 py-0.5 font-medium text-[#C2410C]">
              Terjadwal
            </span>
            <span className="inline-flex items-center gap-1 rounded-full border border-[#E4E4E7] bg-[#F4F4F5] px-2.5 py-0.5 font-medium text-[#52525B]">
              Kosong
            </span>
          </div>
        </div>
      </Card>

      {/* Banner bantuan klik 2x pada grid kalender */}
      {gridRangeDraft && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#FDBA74] bg-[#FFF7ED] px-4 py-2.5 text-xs text-[#9A3412]">
          <span>
            Awal rentang dipilih:{" "}
            <strong>
              User {gridRangeDraft.slotNumber} •{" "}
              {formatDateStrShort(gridRangeDraft.startDate)}
            </strong>
            . Klik tanggal akhir pada <strong>User {gridRangeDraft.slotNumber}</strong>{" "}
            untuk menerapkan rentang (mis. 1–6 Nov).
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              onClick={() => {
                const draft = gridRangeDraft;
                const liveWib = getWibParts(new Date());
                setGridRangeDraft(null);
                setEditingLog(null);
                setPrefill({
                  accountId: account.id,
                  slotId: draft.slotId,
                  loginDate: draft.startDate,
                  loginTime:
                    draft.startDate === liveWib.dateStr
                      ? liveWib.timeStr
                      : "09:00",
                });
                setFormOpen(true);
              }}
            >
              Isi Tanggal Ini Saja
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => setGridRangeDraft(null)}
            >
              Batal
            </Button>
          </div>
        </div>
      )}

      {!isEligibleForNewLog && (
        <div className="flex items-center gap-2 rounded-2xl border border-[#FCA5A5] bg-[#FEE2E2] px-4 py-2.5 text-xs font-medium text-[#991B1B]">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>
            Akun berstatus <strong>{effectiveStatus}</strong>. Kalender tetap
            dapat dibaca, tetapi penambahan jadwal baru dinonaktifkan.
          </span>
        </div>
      )}

      {/* Grid Bulanan / Mingguan / Rentang */}
      {activeMode !== "daily" ? (
        <Card
          className={`flex flex-1 flex-col overflow-hidden border-[#18181B] transition-opacity ${
            isPending ? "opacity-60 pointer-events-none" : ""
          }`}
        >
          <div className="md:hidden border-b border-[#18181B] bg-[#FFF7ED] px-3 py-1.5 text-[11px] font-medium text-[#9A3412]">
            Geser tabel ke samping untuk melihat semua tanggal & user →
          </div>
          <div className="flex flex-1 flex-col overflow-auto">
            <table className="w-full min-h-full border-collapse text-xs">
              <thead>
                {activeMode === "monthly" && (
                  <tr className="bg-[#FFF7ED] text-[#18181B]">
                    <th className="sticky left-0 z-20 min-w-[104px] border border-[#18181B] bg-[#FFF7ED] px-3.5 py-2.5 text-left text-xs font-bold shadow-[inset_-1px_0_0_#18181B]">
                      Blok Minggu
                    </th>
                    {weekBlocks.map((b) => (
                      <th
                        key={b.weekNumber}
                        colSpan={b.dates.length}
                        className="border border-[#18181B] px-2 py-2 text-center text-xs font-bold"
                      >
                        {b.label} ({b.startDay}–{b.endDay})
                      </th>
                    ))}
                  </tr>
                )}
                <tr className="bg-[#F9531E] text-white">
                  <th className="sticky left-0 z-20 min-w-[104px] border border-[#18181B] bg-[#F9531E] px-3.5 py-2.5 text-left text-xs font-bold shadow-[inset_-1px_0_0_#18181B]">
                    User
                  </th>
                  {visibleDates.map((d) => {
                    const dayNum =
                      activeMode === "range"
                        ? formatDateStrShort(d).slice(0, 6)
                        : d.slice(8, 10);
                    const isToday = d === todayWib;
                    return (
                      <th
                        key={d}
                        className={`min-w-[96px] border border-[#18181B] px-2.5 py-2.5 text-center text-xs font-bold ${
                          isToday ? "bg-[#9A3412] underline" : ""
                        }`}
                      >
                        {dayNum}
                        {isToday ? " (Hari Ini)" : ""}
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                {slots.map((slot) => {
                  const slotEntries = parsedLogsBySlot.get(slot.id) ?? [];
                  return (
                  <tr key={slot.id} className="min-h-[84px]">
                    <td className="sticky left-0 z-10 border border-[#18181B] bg-[#FAFAFA] px-3.5 py-3 text-sm font-bold text-[#18181B] shadow-[inset_-1px_0_0_#18181B]">
                      User {slot.slot_number}
                    </td>
                    {visibleDates.map((d) => {
                      const bounds = visibleDateBounds.get(d)!;
                      const dStart = bounds.startMs;
                      const dEnd = bounds.endMs;

                      const activeInDay = slotEntries
                        .filter((e) => e.startMs < dEnd && e.endMs > dStart)
                        .map((e) => e.log);

                      const midnightLogout = slotEntries
                        .filter((e) => e.endMs === dStart)
                        .map((e) => e.log);

                      const isToday = d === todayWib;
                      const isRangeDraftCell =
                        gridRangeDraft?.slotId === slot.id &&
                        gridRangeDraft?.startDate === d;

                      if (activeInDay.length === 0 && midnightLogout.length === 0) {
                        return (
                          <td
                            key={d}
                            onClick={() =>
                              handleEmptyCellClick(slot.id, slot.slot_number, d)
                            }
                            className={`border border-[#18181B] px-2 py-3 text-center text-sm transition-colors ${
                              isRangeDraftCell
                                ? "bg-[#F9531E] text-white font-bold cursor-pointer"
                                : isEligibleForNewLog
                                  ? "bg-white text-[#71717A] hover:bg-[#FFF7ED] cursor-pointer"
                                  : "bg-[#F4F4F5] text-[#A1A1AA]"
                            } ${
                              isToday && !isRangeDraftCell
                                ? "ring-2 ring-inset ring-[#F9531E]"
                                : ""
                            }`}
                            title={
                              isEligibleForNewLog
                                ? `Klik 2x untuk pilih rentang pada User ${slot.slot_number} (mulai ${d})`
                                : "Akun tidak aktif"
                            }
                          >
                            {isRangeDraftCell ? "AWAL" : "—"}
                          </td>
                        );
                      }

                      if (activeInDay.length === 0 && midnightLogout.length > 0) {
                        return (
                          <td
                            key={d}
                            onClick={() =>
                              setDetailLogs({
                                slotId: slot.id,
                                slotNumber: slot.slot_number,
                                rawDate: d,
                                dateLabel: d,
                                items: midnightLogout,
                              })
                            }
                            className="border border-[#18181B] bg-[#FECACA] px-2 py-3 text-center cursor-pointer hover:brightness-95"
                          >
                            <div className="text-[11px] font-extrabold text-[#991B1B]">
                              Log out 00:00
                            </div>
                            <div className="mt-0.5 truncate text-xs font-semibold text-[#18181B]">
                              {midnightLogout[0].customer_name}
                            </div>
                          </td>
                        );
                      }

                      let displayLog = activeInDay[0];
                      if (activeInDay.length > 1) {
                        const latest = activeInDay[activeInDay.length - 1];
                        const latestStart = new Date(latest.login_at).getTime();
                        const allPreviousEnded = activeInDay
                          .slice(0, -1)
                          .every(
                            (prev) =>
                              new Date(prev.logout_at).getTime() <= latestStart
                          );

                        // Jika user sebelumnya sudah logout lalu diisi user baru di hari yang sama,
                        // ganti tampilan status OUT lama dengan status IN pengguna yang baru.
                        if (
                          latestStart >= dStart &&
                          latestStart < dEnd &&
                          allPreviousEnded
                        ) {
                          displayLog = latest;
                        } else {
                          return (
                            <td
                              key={d}
                              onClick={() =>
                                setDetailLogs({
                                  slotId: slot.id,
                                  slotNumber: slot.slot_number,
                                  rawDate: d,
                                  dateLabel: d,
                                  items: activeInDay,
                                })
                              }
                              className="border border-[#18181B] bg-[#FED7AA] px-2 py-3 text-center cursor-pointer hover:brightness-95"
                            >
                              <div className="inline-block rounded-full bg-[#EA580C] px-2 py-0.5 text-[11px] font-bold text-white">
                                MULTI ({activeInDay.length})
                              </div>
                              <div className="mt-1 truncate text-[11px] font-semibold text-[#9A3412]">
                                Klik detail
                              </div>
                            </td>
                          );
                        }
                      }

                      const log = displayLog;
                      const lStart = new Date(log.login_at).getTime();
                      const lEnd = new Date(log.logout_at).getTime();
                      const isLoginDay = lStart >= dStart && lStart < dEnd;
                      const isLogoutDay = lEnd > dStart && lEnd <= dEnd;
                      const isFuture = lStart > now.getTime();

                      let cellBg = "bg-[#FED7AA] text-[#9A3412]";
                      let tag = "Aktif";
                      if (isFuture && isLoginDay) {
                        cellBg = "bg-[#FFF7ED] text-[#C2410C]";
                        tag = `Terjadwal ${getWibParts(log.login_at).timeStr}`;
                      } else if (isLoginDay && isLogoutDay) {
                        cellBg = "bg-[#BBF7D0] text-[#14532D]";
                        tag = `Log in ${getWibParts(log.login_at).timeStr}–${getWibParts(log.logout_at).timeStr}`;
                      } else if (isLoginDay) {
                        cellBg = "bg-[#BBF7D0] text-[#14532D]";
                        tag = `Log in ${getWibParts(log.login_at).timeStr}`;
                      } else if (isLogoutDay) {
                        cellBg = "bg-[#FECACA] text-[#991B1B]";
                        tag = `Log out ${getWibParts(log.logout_at).timeStr}`;
                      }

                      return (
                        <td
                          key={d}
                          onClick={() =>
                            setDetailLogs({
                              slotId: slot.id,
                              slotNumber: slot.slot_number,
                              rawDate: d,
                              dateLabel: d,
                              items: activeInDay,
                            })
                          }
                          className={`border border-[#18181B] px-2 py-3 cursor-pointer hover:brightness-95 ${cellBg} ${
                            isToday ? "ring-2 ring-inset ring-[#EA580C]" : ""
                          }`}
                        >
                          <div className="text-[11px] font-extrabold whitespace-nowrap">
                            {tag}
                          </div>
                          <div className="mt-0.5 truncate text-xs font-semibold text-[#18181B]">
                            {log.customer_name}
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      ) : (
        /* Mode Harian: Timeline 00:00–24:00 WIB */
        <Card
          className={`flex flex-1 flex-col overflow-hidden border-[#18181B] transition-opacity ${
            isPending ? "opacity-60 pointer-events-none" : ""
          }`}
        >
          <div className="border-b border-[#18181B] bg-[#FFF7ED] px-4 py-2.5 text-sm font-bold text-[#9A3412]">
            Timeline Harian WIB — {activeDayStr}
          </div>
          <div className="flex flex-1 flex-col overflow-auto">
            <table className="w-full min-h-full border-collapse text-xs">
              <thead>
                <tr className="bg-[#F9531E] text-white">
                  <th className="sticky left-0 z-20 min-w-[96px] border border-[#18181B] bg-[#F9531E] px-3.5 py-2.5 text-left font-bold shadow-[inset_-1px_0_0_#18181B]">
                    User
                  </th>
                  {Array.from({ length: 24 }, (_, h) => (
                    <th
                      key={h}
                      className="min-w-[46px] border border-[#18181B] px-1 py-2.5 text-center font-bold"
                    >
                      {String(h).padStart(2, "0")}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {slots.map((slot) => {
                  const bounds = visibleDateBounds.get(activeDayStr);
                  const dStart =
                    bounds?.startMs ??
                    getWibDayBoundsUtc(activeDayStr).start.getTime();
                  const slotEntries = parsedLogsBySlot.get(slot.id) ?? [];
                  return (
                    <tr key={slot.id} className="min-h-[84px]">
                      <td className="sticky left-0 z-10 border border-[#18181B] bg-[#FAFAFA] px-3.5 py-3 text-sm font-bold text-[#18181B] shadow-[inset_-1px_0_0_#18181B]">
                        User {slot.slot_number}
                      </td>
                      {Array.from({ length: 24 }, (_, h) => {
                        const hStart = dStart + h * 3600 * 1000;
                        const hEnd = hStart + 3600 * 1000;
                        const hit = slotEntries
                          .filter((e) => e.startMs < hEnd && e.endMs > hStart)
                          .map((e) => e.log);
                        if (hit.length === 0) {
                          return (
                            <td
                              key={h}
                              onClick={() =>
                                handleEmptyCellClick(
                                  slot.id,
                                  slot.slot_number,
                                  activeDayStr,
                                  `${String(h).padStart(2, "0")}:00`
                                )
                              }
                              className={`border border-[#18181B] px-1 py-2 ${
                                isEligibleForNewLog
                                  ? "bg-white hover:bg-[#FFF7ED] cursor-pointer"
                                  : "bg-[#F4F4F5]"
                              }`}
                            />
                          );
                        }
                        return (
                          <td
                            key={h}
                            onClick={() =>
                              setDetailLogs({
                                slotId: slot.id,
                                slotNumber: slot.slot_number,
                                rawDate: activeDayStr,
                                dateLabel: `${activeDayStr} ${String(h).padStart(2, "0")}:00 WIB`,
                                items: hit,
                              })
                            }
                            title={hit.map((x) => x.customer_name).join(", ")}
                            className="border border-[#18181B] bg-[#FED7AA] px-1 py-2 text-center font-bold text-[#9A3412] cursor-pointer hover:brightness-95"
                          >
                            {hit.length > 1 ? `M(${hit.length})` : "●"}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Detail Dialog */}
      <Dialog
        open={Boolean(detailLogs)}
        onClose={() => setDetailLogs(null)}
        title={
          detailLogs
            ? `Detail Jadwal — User ${detailLogs.slotNumber} (${detailLogs.dateLabel})`
            : ""
        }
      >
        {detailLogs && (
          <div className="space-y-3">
            {detailLogs.items.map((item) => (
              <div
                key={item.id}
                className="rounded-xl border border-[#E4E4E7] bg-[#FFF7ED]/40 p-3 text-sm space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-[#18181B]">
                    {item.customer_name}
                  </span>
                  <AccessStatusBadge
                    status={computeAccessStatus(
                      now,
                      item.login_at,
                      item.logout_at,
                      { manualLogoutAt: item.manual_logout_at, notes: item.notes }
                    )}
                  />
                </div>
                <p className="text-xs text-[#71717A]">
                  Lokasi: {item.location} • Paket: {item.package_type}
                </p>
                <p className="text-xs">
                  Login: <strong>{formatWibDateTime(item.login_at)}</strong>
                </p>
                <p className="text-xs">
                  Logout: <strong>{formatWibDateTime(item.logout_at)}</strong>
                </p>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                  <a
                    href={formatWaLink(item.whatsapp_number)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#EA580C] hover:underline"
                  >
                    WA: {item.whatsapp_number} <ExternalLink className="h-3 w-3" />
                  </a>
                  <div className="flex items-center gap-1.5">
                    {new Date(item.login_at).getTime() <= now.getTime() &&
                      now.getTime() < new Date(item.logout_at).getTime() && (
                        <Button
                          size="sm"
                          variant="outline"
                          className="border-[#FCA5A5] text-[#B91C1C] hover:bg-[#FEE2E2]"
                          onClick={() => {
                            const rel = toRelationLog(
                              item,
                              detailLogs.slotNumber
                            );
                            setDetailLogs(null);
                            setManualLogoutTarget(rel);
                          }}
                        >
                          <LogOut className="h-3.5 w-3.5" />
                          Logout Manual
                        </Button>
                      )}
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        const rel = toRelationLog(item, detailLogs.slotNumber);
                        setDetailLogs(null);
                        setEditingLog(rel);
                        setFormOpen(true);
                      }}
                    >
                      Edit Jadwal
                    </Button>
                  </div>
                </div>
              </div>
            ))}
            {isEligibleForNewLog && (() => {
              const latestItem = detailLogs.items[detailLogs.items.length - 1];
              const latestLogoutP = latestItem
                ? getWibParts(latestItem.logout_at)
                : null;
              const canFillAfter =
                !latestLogoutP ||
                latestLogoutP.dateStr <= detailLogs.rawDate;
              if (!canFillAfter) return null;
              const liveWib = getWibParts(new Date());
              const suggestedTime =
                detailLogs.rawDate === liveWib.dateStr
                  ? latestLogoutP &&
                    latestLogoutP.dateStr === detailLogs.rawDate &&
                    latestLogoutP.timeStr > liveWib.timeStr
                    ? latestLogoutP.timeStr
                    : liveWib.timeStr
                  : latestLogoutP && latestLogoutP.dateStr === detailLogs.rawDate
                    ? latestLogoutP.timeStr
                    : "09:00";

              return (
                <div className="border-t border-[#E4E4E7] pt-3 flex justify-end">
                  <Button
                    size="sm"
                    onClick={() => {
                      const target = detailLogs;
                      setDetailLogs(null);
                      setEditingLog(null);
                      setPrefill({
                        accountId: account.id,
                        slotId: target.slotId,
                        loginDate: target.rawDate,
                        loginTime: suggestedTime,
                      });
                      setFormOpen(true);
                    }}
                  >
                    <Plus className="h-4 w-4" />
                    Tambah Pengguna di User {detailLogs.slotNumber}
                  </Button>
                </div>
              );
            })()}
          </div>
        )}
      </Dialog>

      <AccessLogFormDialog
        open={formOpen}
        onClose={() => setFormOpen(false)}
        accounts={accounts}
        editingLog={editingLog}
        prefill={prefill}
        todayWib={todayWib}
      />

      <ManualLogoutDialog
        target={manualLogoutTarget}
        onClose={() => setManualLogoutTarget(null)}
      />
    </div>
  );
}
