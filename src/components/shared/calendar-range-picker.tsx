"use client";

import * as React from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import {
  formatDateStrShort,
  getDaysInMonth,
  getMonthNameId,
} from "@/lib/time/wib";

const DAY_HEADERS = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"] as const;

export function CalendarRangePicker({
  startDate,
  endDate,
  todayWib,
  onRangeChange,
  minDate,
  maxDate,
}: {
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  todayWib?: string;
  onRangeChange: (start: string, end: string) => void;
  minDate?: string;
  maxDate?: string;
}) {
  const initialRef = startDate || todayWib || "2026-12-01";
  const [viewYear, setViewYear] = React.useState(() =>
    Number(initialRef.slice(0, 4))
  );
  const [viewMonth, setViewMonth] = React.useState(() =>
    Number(initialRef.slice(5, 7))
  );
  const [pendingStart, setPendingStart] = React.useState<string | null>(null);
  const [hoverDate, setHoverDate] = React.useState<string | null>(null);

  function stepMonth(delta: number) {
    let m = viewMonth + delta;
    let y = viewYear;
    if (m < 1) {
      m = 12;
      y -= 1;
    } else if (m > 12) {
      m = 1;
      y += 1;
    }
    setViewMonth(m);
    setViewYear(y);
  }

  const daysInMonth = getDaysInMonth(viewYear, viewMonth);
  const firstDayWeekday = new Date(
    Date.UTC(viewYear, viewMonth - 1, 1)
  ).getUTCDay();

  const pad = (n: number) => String(n).padStart(2, "0");
  const cells: Array<string | null> = [
    ...Array.from({ length: firstDayWeekday }, () => null),
    ...Array.from(
      { length: daysInMonth },
      (_, i) => `${viewYear}-${pad(viewMonth)}-${pad(i + 1)}`
    ),
  ];

  // Tentukan range preview/aktif
  const activeStart =
    pendingStart && hoverDate
      ? pendingStart <= hoverDate
        ? pendingStart
        : hoverDate
      : pendingStart || startDate;
  const activeEnd =
    pendingStart && hoverDate
      ? pendingStart <= hoverDate
        ? hoverDate
        : pendingStart
      : pendingStart || endDate;

  function handleDayClick(dateStr: string) {
    if (pendingStart === null) {
      // Klik pertama: pilih tanggal awal
      setPendingStart(dateStr);
      setHoverDate(dateStr);
      return;
    }
    // Klik kedua: terapkan rentang [min, max]
    const nextStart = pendingStart <= dateStr ? pendingStart : dateStr;
    const nextEnd = pendingStart <= dateStr ? dateStr : pendingStart;
    setPendingStart(null);
    setHoverDate(null);
    onRangeChange(nextStart, nextEnd);
  }

  return (
    <div className="rounded-2xl border border-[#E4E4E7] bg-white p-3.5 select-none">
      <div className="flex items-center justify-between mb-3">
        <button
          type="button"
          onClick={() => stepMonth(-1)}
          aria-label="Bulan sebelumnya"
          className="flex h-7 w-7 items-center justify-center rounded-full border border-[#E4E4E7] text-[#52525B] hover:border-[#FDBA74] hover:bg-[#FFF7ED] hover:text-[#EA580C] cursor-pointer"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        <span className="text-xs font-bold text-[#18181B]">
          {getMonthNameId(viewMonth)} {viewYear}
        </span>
        <button
          type="button"
          onClick={() => stepMonth(1)}
          aria-label="Bulan berikutnya"
          className="flex h-7 w-7 items-center justify-center rounded-full border border-[#E4E4E7] text-[#52525B] hover:border-[#FDBA74] hover:bg-[#FFF7ED] hover:text-[#EA580C] cursor-pointer"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>

      <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-semibold text-[#71717A] mb-1">
        {DAY_HEADERS.map((h) => (
          <div key={h} className="py-1">
            {h}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-1 text-center text-xs">
        {cells.map((dateStr, idx) => {
          if (!dateStr) {
            return <div key={`empty-${idx}`} className="h-8" />;
          }

          const disabled =
            (minDate ? dateStr < minDate : false) ||
            (maxDate ? dateStr > maxDate : false);
          const isStart = dateStr === activeStart;
          const isEnd = dateStr === activeEnd;
          const isInRange =
            activeStart &&
            activeEnd &&
            dateStr > activeStart &&
            dateStr < activeEnd;
          const isToday = dateStr === todayWib;

          return (
            <button
              key={dateStr}
              type="button"
              disabled={disabled}
              onClick={() => handleDayClick(dateStr)}
              onMouseEnter={() => pendingStart && setHoverDate(dateStr)}
              className={`h-9 w-full rounded-full font-medium transition-colors ${
                disabled
                  ? "text-[#D4D4D8] cursor-not-allowed"
                  : isStart || isEnd
                    ? "bg-[#F9531E] text-white font-bold cursor-pointer"
                    : isInRange
                      ? "bg-[#FFEDD5] text-[#9A3412] cursor-pointer"
                      : "text-[#18181B] hover:bg-[#FFF7ED] hover:text-[#EA580C] cursor-pointer"
              } ${
                isToday && !isStart && !isEnd
                  ? "ring-1 ring-inset ring-[#F9531E]"
                  : ""
              }`}
            >
              {Number(dateStr.slice(8, 10))}
            </button>
          );
        })}
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#E4E4E7] pt-2.5 text-[11px]">
        {pendingStart ? (
          <span className="font-medium text-[#EA580C]">
            Awal dipilih: <strong>{formatDateStrShort(pendingStart)}</strong> —
            Klik tanggal akhir (klik 2x untuk 1 hari)
          </span>
        ) : (
          <span className="text-[#71717A]">
            Rentang aktif:{" "}
            <strong className="text-[#18181B]">
              {startDate ? formatDateStrShort(startDate) : "-"}
            </strong>{" "}
            s/d{" "}
            <strong className="text-[#18181B]">
              {endDate ? formatDateStrShort(endDate) : "-"}
            </strong>
          </span>
        )}
        {pendingStart && (
          <button
            type="button"
            onClick={() => {
              setPendingStart(null);
              setHoverDate(null);
            }}
            className="text-[#71717A] hover:text-[#18181B] underline cursor-pointer"
          >
            Batal
          </button>
        )}
      </div>
    </div>
  );
}
