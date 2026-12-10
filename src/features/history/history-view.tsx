"use client";

import * as React from "react";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/shared/empty-state";
import { AccessStatusBadge } from "@/components/shared/status-badge";
import {
  computeAccessStatus,
  computeDurationHours,
  extractManualLogoutMeta,
  formatWibDateTime,
} from "@/lib/time/wib";
import type { AccessLogWithRelation } from "@/types/domain";

export function HistoryView({
  initialTab,
  endedLogs,
  archivedLogs,
  nowIso,
}: {
  initialTab: "ended" | "archived";
  endedLogs: AccessLogWithRelation[];
  archivedLogs: AccessLogWithRelation[];
  nowIso: string;
}) {
  const [tab, setTab] = React.useState<"ended" | "archived">(initialTab);
  const now = React.useMemo(() => new Date(nowIso), [nowIso]);

  function switchTab(nextTab: "ended" | "archived") {
    if (nextTab === tab) return;
    setTab(nextTab);
    window.history.replaceState(null, "", `/history?tab=${nextTab}`);
  }

  const rows = tab === "archived" ? archivedLogs : endedLogs;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#18181B]">
            Riwayat Akses & Arsip
          </h1>
          <p className="text-sm text-[#71717A]">
            Log akses yang telah berakhir maupun yang diarsipkan (soft delete).
          </p>
        </div>

        <div className="inline-flex rounded-full border border-[#E4E4E7] bg-white p-1">
          <button
            type="button"
            onClick={() => switchTab("ended")}
            className={`rounded-full px-3.5 py-1 text-xs font-semibold transition-colors cursor-pointer ${
              tab === "ended"
                ? "bg-[#F9531E] text-white"
                : "text-[#52525B] hover:text-[#EA580C]"
            }`}
          >
            Akses Berakhir ({endedLogs.length})
          </button>
          <button
            type="button"
            onClick={() => switchTab("archived")}
            className={`rounded-full px-3.5 py-1 text-xs font-semibold transition-colors cursor-pointer ${
              tab === "archived"
                ? "bg-[#F9531E] text-white"
                : "text-[#52525B] hover:text-[#EA580C]"
            }`}
          >
            Arsip Log ({archivedLogs.length})
          </button>
        </div>
      </div>

      {rows.length === 0 ? (
        <EmptyState
          title={
            tab === "archived"
              ? "Belum ada log yang diarsipkan"
              : "Belum ada riwayat akses yang berakhir"
          }
          description="Catatan historis tetap tersimpan tanpa menghapus data lama."
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead className="bg-[#FFF7ED] text-[#9A3412]">
                <tr>
                  <th className="border-b border-[#E4E4E7] px-4 py-3 font-semibold">
                    Pengguna
                  </th>
                  <th className="border-b border-[#E4E4E7] px-4 py-3 font-semibold">
                    Akun / User
                  </th>
                  <th className="border-b border-[#E4E4E7] px-4 py-3 font-semibold">
                    Login (WIB)
                  </th>
                  <th className="border-b border-[#E4E4E7] px-4 py-3 font-semibold">
                    Logout (WIB)
                  </th>
                  <th className="border-b border-[#E4E4E7] px-4 py-3 font-semibold">
                    Durasi
                  </th>
                  <th className="border-b border-[#E4E4E7] px-4 py-3 font-semibold">
                    {tab === "archived" ? "Alasan Arsip" : "Status"}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E4E7]">
                {rows.map((log) => {
                  const manualMeta = extractManualLogoutMeta(log);
                  return (
                    <tr key={log.id} className="hover:bg-[#FFF7ED]/40">
                      <td className="px-4 py-3 font-semibold text-[#18181B]">
                        {log.customer_name}
                        <p className="text-xs font-normal text-slate-500">
                          {log.location}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-xs">
                        {log.account_name} (User {log.slot_number})
                      </td>
                      <td className="px-4 py-3 text-xs whitespace-nowrap">
                        {formatWibDateTime(log.login_at)}
                      </td>
                      <td className="px-4 py-3 text-xs whitespace-nowrap">
                        <p>{formatWibDateTime(log.logout_at)}</p>
                        {manualMeta.originalLogoutLabel && (
                          <p className="text-[10px] text-[#71717A]">
                            Awal: {manualMeta.originalLogoutLabel}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs">
                        {computeDurationHours(log.login_at, log.logout_at)} jam
                      </td>
                      <td className="px-4 py-3 text-xs">
                        {tab === "archived" ? (
                          <span className="rounded bg-[#E5E7EB] px-2 py-0.5 text-slate-700">
                            {log.deletion_reason || "Diarsipkan"}
                          </span>
                        ) : (
                          <div className="space-y-1">
                            <AccessStatusBadge
                              status={computeAccessStatus(
                                now,
                                log.login_at,
                                log.logout_at,
                                {
                                  manualLogoutAt: log.manual_logout_at,
                                  notes: log.notes,
                                }
                              )}
                            />
                            {manualMeta.isManualLogout && (
                              <p className="text-[11px] text-[#991B1B]">
                                {manualMeta.reason || "Pelanggaran S&K"}
                              </p>
                            )}
                          </div>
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
    </div>
  );
}
