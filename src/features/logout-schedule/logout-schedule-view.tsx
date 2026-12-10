"use client";

import * as React from "react";
import { ExternalLink, LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { AccessStatusBadge } from "@/components/shared/status-badge";
import { EmptyState } from "@/components/shared/empty-state";
import { ManualLogoutDialog } from "@/features/access-logs/manual-logout-dialog";
import {
  computeAccessStatus,
  formatCountdownMs,
  formatWibDateTime,
  getWibParts,
} from "@/lib/time/wib";
import { formatWaLink } from "@/lib/validation/whatsapp";
import type { AccessLogWithRelation } from "@/types/domain";

type FilterBucket =
  | "ACTIVE_ALL"
  | "1H"
  | "6H"
  | "24H"
  | "TODAY"
  | "EXPIRED";

export function LogoutScheduleView({
  logs,
  serverNowIso,
}: {
  logs: AccessLogWithRelation[];
  serverNowIso: string;
}) {
  const [bucket, setBucket] = React.useState<FilterBucket>("ACTIVE_ALL");
  const [includeScheduled, setIncludeScheduled] = React.useState(false);
  const [manualLogoutTarget, setManualLogoutTarget] =
    React.useState<AccessLogWithRelation | null>(null);

  const [now, setNow] = React.useState(() => new Date(serverNowIso));

  React.useEffect(() => {
    const offsetMs = new Date(serverNowIso).getTime() - Date.now();
    const tick = () => setNow(new Date(Date.now() + offsetMs));
    const timer = window.setInterval(tick, 30000);
    window.addEventListener("focus", tick);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", tick);
    };
  }, [serverNowIso]);

  const todayWib = getWibParts(now).dateStr;

  const filtered = React.useMemo(() => {
    const nowMs = now.getTime();
    return logs
      .filter((l) => {
        const startMs = new Date(l.login_at).getTime();
        const endMs = new Date(l.logout_at).getTime();
        const diffMs = endMs - nowMs;

        if (bucket === "EXPIRED") {
          return endMs <= nowMs;
        }

        // Default hanya jadwal aktif (atau termasuk belum mulai jika dicentang)
        if (!includeScheduled && startMs > nowMs) return false;
        if (endMs <= nowMs) return false;

        if (bucket === "1H") return diffMs <= 3600 * 1000;
        if (bucket === "6H") return diffMs <= 6 * 3600 * 1000;
        if (bucket === "24H") return diffMs <= 24 * 3600 * 1000;
        if (bucket === "TODAY") return getWibParts(l.logout_at).dateStr === todayWib;
        return true;
      })
      .sort((a, b) => {
        const ae = new Date(a.logout_at).getTime();
        const be = new Date(b.logout_at).getTime();
        return bucket === "EXPIRED" ? be - ae : ae - be;
      });
  }, [logs, bucket, includeScheduled, now, todayWib]);

  const tabs: Array<{ id: FilterBucket; label: string }> = [
    { id: "ACTIVE_ALL", label: "Semua Aktif" },
    { id: "1H", label: "Dalam 1 Jam" },
    { id: "6H", label: "Dalam 6 Jam" },
    { id: "24H", label: "Dalam 24 Jam" },
    { id: "TODAY", label: "Hari Ini" },
    { id: "EXPIRED", label: "Masa Akses Habis" },
  ];

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[#18181B]">
          Jadwal Logout
        </h1>
        <p className="text-sm text-[#71717A]">
          Agenda berakhirnya jadwal akses pengguna berdasarkan waktu WIB.
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setBucket(t.id)}
              className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                bucket === t.id
                  ? "border-[#F9531E] bg-[#F9531E] text-white"
                  : "border-[#E4E4E7] bg-white text-[#52525B] hover:border-[#FDBA74] hover:bg-[#FFF7ED]"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {bucket !== "EXPIRED" && (
          <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={includeScheduled}
              onChange={(e) => setIncludeScheduled(e.target.checked)}
            />
            <span>Sertakan jadwal belum mulai (Terjadwal)</span>
          </label>
        )}
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="Tidak ada jadwal pada filter ini"
          description="Belum ada jadwal akses yang berakhir pada rentang waktu yang dipilih."
        />
      ) : (
        <Card className="overflow-hidden">
          {/* Tampilan Kartu Smartphone */}
          <div className="divide-y divide-[#E4E4E7] md:hidden">
            {filtered.map((log) => {
              const diffMs = new Date(log.logout_at).getTime() - now.getTime();
              const isRunning =
                new Date(log.login_at).getTime() <= now.getTime() &&
                diffMs > 0;
              return (
                <div key={log.id} className="p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold text-[#18181B]">
                        {log.customer_name}
                      </p>
                      <p className="text-xs text-[#71717A]">
                        {log.account_name} • User {log.slot_number}
                      </p>
                    </div>
                    <AccessStatusBadge
                      status={computeAccessStatus(
                        now,
                        log.login_at,
                        log.logout_at,
                        { manualLogoutAt: log.manual_logout_at, notes: log.notes }
                      )}
                    />
                  </div>
                  <div className="rounded-xl bg-[#FFF7ED]/70 border border-[#FED7AA]/70 p-2.5 text-xs flex items-center justify-between gap-2">
                    <div>
                      <p className="text-[#71717A]">Logout WIB</p>
                      <p className="font-semibold text-[#18181B]">
                        {formatWibDateTime(log.logout_at)}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-[#71717A]">Sisa</p>
                      <p className="font-bold text-[#EA580C]">
                        {diffMs <= 0
                          ? "0 mnt (Habis)"
                          : formatCountdownMs(diffMs)}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <a
                      href={formatWaLink(log.whatsapp_number)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#EA580C] hover:underline"
                    >
                      WhatsApp: {log.whatsapp_number}{" "}
                      <ExternalLink className="h-3 w-3" />
                    </a>
                    {isRunning && (
                      <Button
                        size="sm"
                        variant="outline"
                        className="border-[#FCA5A5] text-[#B91C1C] hover:bg-[#FEE2E2]"
                        onClick={() => setManualLogoutTarget(log)}
                      >
                        <LogOut className="h-3.5 w-3.5" />
                        Logout Manual
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Tampilan Tabel Desktop */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead className="bg-[#FFF7ED] text-[#9A3412]">
                <tr>
                  <th className="border-b border-[#E4E4E7] px-4 py-3 font-semibold">
                    Akun & User
                  </th>
                  <th className="border-b border-[#E4E4E7] px-4 py-3 font-semibold">
                    Pengguna
                  </th>
                  <th className="border-b border-[#E4E4E7] px-4 py-3 font-semibold">
                    WhatsApp
                  </th>
                  <th className="border-b border-[#E4E4E7] px-4 py-3 font-semibold">
                    Jadwal Logout (WIB)
                  </th>
                  <th className="border-b border-[#E4E4E7] px-4 py-3 font-semibold">
                    Countdown
                  </th>
                  <th className="border-b border-[#E4E4E7] px-4 py-3 font-semibold">
                    Status Jadwal
                  </th>
                  <th className="border-b border-[#E4E4E7] px-4 py-3 font-semibold text-right">
                    Aksi
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E4E7]">
                {filtered.map((log) => {
                  const diffMs =
                    new Date(log.logout_at).getTime() - now.getTime();
                  const isRunning =
                    new Date(log.login_at).getTime() <= now.getTime() &&
                    diffMs > 0;
                  return (
                    <tr key={log.id} className="hover:bg-[#FFF7ED]/40">
                      <td className="px-4 py-3 whitespace-nowrap">
                        <p className="font-semibold text-[#18181B]">
                          {log.account_name}
                        </p>
                        <p className="text-xs text-[#71717A]">
                          User {log.slot_number}
                        </p>
                      </td>
                      <td className="px-4 py-3 font-medium">
                        {log.customer_name}
                      </td>
                      <td className="px-4 py-3 text-xs whitespace-nowrap">
                        <a
                          href={formatWaLink(log.whatsapp_number)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-medium text-[#EA580C] hover:underline"
                        >
                          {log.whatsapp_number}{" "}
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      </td>
                      <td className="px-4 py-3 text-xs whitespace-nowrap text-[#52525B]">
                        {formatWibDateTime(log.logout_at)}
                      </td>
                      <td className="px-4 py-3 text-xs font-bold text-[#EA580C] whitespace-nowrap">
                        {diffMs <= 0 ? "0 mnt (Habis)" : formatCountdownMs(diffMs)}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <AccessStatusBadge
                          status={computeAccessStatus(
                            now,
                            log.login_at,
                            log.logout_at,
                            { manualLogoutAt: log.manual_logout_at, notes: log.notes }
                          )}
                        />
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        {isRunning ? (
                          <Button
                            size="sm"
                            variant="outline"
                            title="Logout Manual (Pelanggaran S&K)"
                            className="border-[#FCA5A5] text-[#B91C1C] hover:bg-[#FEE2E2]"
                            onClick={() => setManualLogoutTarget(log)}
                          >
                            <LogOut className="h-3.5 w-3.5" />
                            Logout Manual
                          </Button>
                        ) : (
                          <span className="text-xs text-[#A1A1AA]">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <ManualLogoutDialog
        target={manualLogoutTarget}
        onClose={() => setManualLogoutTarget(null)}
      />
    </div>
  );
}
