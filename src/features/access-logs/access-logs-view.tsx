"use client";

import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Archive,
  Edit2,
  ExternalLink,
  LogOut,
  Plus,
  Search,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { AccessStatusBadge } from "@/components/shared/status-badge";
import { EmptyState } from "@/components/shared/empty-state";
import { useToast } from "@/components/shared/toast";
import type { AccountWithSlots } from "@/features/accounts/actions";
import { AccessLogFormDialog } from "@/features/access-logs/access-log-form-dialog";
import { ManualLogoutDialog } from "@/features/access-logs/manual-logout-dialog";
import { archiveAccessLogAction } from "@/features/access-logs/actions";
import {
  computeAccessStatus,
  computeDurationHours,
  extractManualLogoutMeta,
  formatWibDateTime,
} from "@/lib/time/wib";
import { formatWaLink } from "@/lib/validation/whatsapp";
import type { AccessLogWithRelation } from "@/types/domain";

const PKG_LABELS: Record<string, string> = {
  daily: "Harian",
  weekly: "Mingguan",
  monthly: "Bulanan",
  custom: "Custom",
};

export function AccessLogsView({
  logs,
  total,
  activeCount,
  expiredCount,
  activeView,
  accounts,
  todayWib,
  nowIso,
  currentPage,
  pageSize,
  initialAccountId,
  initialSlotNumber,
  initialPackageType,
  initialSearch,
}: {
  logs: AccessLogWithRelation[];
  total: number;
  activeCount: number;
  expiredCount: number;
  activeView: "active" | "expired";
  accounts: AccountWithSlots[];
  todayWib: string;
  nowIso: string;
  currentPage: number;
  pageSize: number;
  initialAccountId: string;
  initialSlotNumber: string;
  initialPackageType: string;
  initialSearch: string;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { showToast } = useToast();
  const [isPending, startTransition] = React.useTransition();
  const now = React.useMemo(() => new Date(nowIso), [nowIso]);
  const refreshedForSnapshotRef = React.useRef<string | null>(null);

  React.useEffect(() => {
    if (activeView !== "active" || logs.length === 0) return;

    const offsetMs = new Date(nowIso).getTime() - Date.now();
    const checkExpiredAndRefresh = () => {
      if (refreshedForSnapshotRef.current === nowIso) return;
      const estimatedNowMs = Date.now() + offsetMs;
      const hasNewlyExpired = logs.some(
        (l) => new Date(l.logout_at).getTime() <= estimatedNowMs
      );
      if (hasNewlyExpired) {
        refreshedForSnapshotRef.current = nowIso;
        router.refresh();
      }
    };

    const timer = window.setInterval(checkExpiredAndRefresh, 15000);
    window.addEventListener("focus", checkExpiredAndRefresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", checkExpiredAndRefresh);
    };
  }, [activeView, logs, nowIso, router]);

  const [search, setSearch] = React.useState(initialSearch);
  const [formOpen, setFormOpen] = React.useState(false);
  const [editingLog, setEditingLog] =
    React.useState<AccessLogWithRelation | null>(null);

  const [manualLogoutTarget, setManualLogoutTarget] =
    React.useState<AccessLogWithRelation | null>(null);

  const [archiveTarget, setArchiveTarget] =
    React.useState<AccessLogWithRelation | null>(null);
  const [archiveReason, setArchiveReason] = React.useState("");
  const [confirmOverride, setConfirmOverride] = React.useState(false);
  const [archiving, setArchiving] = React.useState(false);

  function updateQuery(updates: Record<string, string>) {
    const next = new URLSearchParams(searchParams.toString());
    for (const [k, v] of Object.entries(updates)) {
      if (!v || v === "ALL" || (k === "view" && v === "active")) {
        next.delete(k);
      } else {
        next.set(k, v);
      }
    }
    if (!("page" in updates)) {
      next.set("page", "1");
    }
    startTransition(() => {
      router.push(`/users?${next.toString()}`);
    });
  }

  async function handleArchiveSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!archiveTarget) return;
    setArchiving(true);
    const res = await archiveAccessLogAction({
      logId: archiveTarget.id,
      reason: archiveReason,
      confirmActiveOverride: confirmOverride,
    });
    setArchiving(false);

    if (!res.ok) {
      showToast("error", res.message);
      return;
    }

    showToast("success", "Log pengguna berhasil diarsipkan.");
    setArchiveTarget(null);
    setArchiveReason("");
    setConfirmOverride(false);
  }

  const maxUserCapacity = React.useMemo(
    () =>
      Math.max(
        5,
        ...accounts.map((a) => a.slot_capacity ?? a.slots.length ?? 5)
      ),
    [accounts]
  );

  const safeTotal = Number.isFinite(total) ? total : logs.length;
  const safePageSize = pageSize > 0 ? pageSize : 25;
  const totalPages = Math.max(1, Math.ceil(safeTotal / safePageSize));

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-bold tracking-tight text-[#18181B]">
            Log Pengguna
          </h1>
          <p className="text-sm text-[#71717A]">
            Catatan jadwal akses pengguna per user akun (semua waktu dalam WIB).
            Log yang melewati waktu logout otomatis berpindah ke halaman Masa
            Akses Habis.
          </p>
        </div>
        <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 shrink-0">
          <div className="inline-flex shrink-0 rounded-full border border-[#E4E4E7] bg-white p-1">
            <button
              type="button"
              onClick={() => updateQuery({ view: "active", page: "1" })}
              className={`whitespace-nowrap rounded-full px-3.5 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                activeView === "active"
                  ? "bg-[#F9531E] text-white"
                  : "text-[#52525B] hover:text-[#EA580C]"
              }`}
            >
              Aktif ({activeCount})
            </button>
            <button
              type="button"
              onClick={() => updateQuery({ view: "expired", page: "1" })}
              className={`whitespace-nowrap rounded-full px-3.5 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                activeView === "expired"
                  ? "bg-[#F9531E] text-white"
                  : "text-[#52525B] hover:text-[#EA580C]"
              }`}
            >
              Masa Akses Habis ({expiredCount})
            </button>
          </div>
          <Button
            className="whitespace-nowrap shrink-0"
            onClick={() => {
              setEditingLog(null);
              setFormOpen(true);
            }}
            disabled={accounts.length === 0}
          >
            <Plus className="h-4 w-4" />
            <span>Tambah Pengguna</span>
          </Button>
        </div>
      </div>

      {/* Filters */}
      <Card className="p-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-5">
          <form
            className="sm:col-span-2 flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              updateQuery({ q: search });
            }}
          >
            <div className="relative flex-1">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <Input
                className="pl-9"
                placeholder="Cari nama, WA, atau kota..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <Button type="submit" variant="outline">
              Cari
            </Button>
          </form>

          <Select
            aria-label="Filter akun"
            value={initialAccountId || "ALL"}
            onChange={(e) => updateQuery({ account: e.target.value })}
          >
            <option value="ALL">Semua Akun</option>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </Select>

          <Select
            aria-label="Filter user"
            value={initialSlotNumber || "ALL"}
            onChange={(e) => updateQuery({ slot: e.target.value })}
          >
            <option value="ALL">Semua User</option>
            {Array.from({ length: maxUserCapacity }, (_, idx) => idx + 1).map(
              (n) => (
                <option key={n} value={String(n)}>
                  User {n}
                </option>
              )
            )}
          </Select>

          <Select
            aria-label="Filter paket"
            value={initialPackageType || "ALL"}
            onChange={(e) => updateQuery({ pkg: e.target.value })}
          >
            <option value="ALL">Semua Paket</option>
            <option value="daily">Harian</option>
            <option value="weekly">Mingguan</option>
            <option value="monthly">Bulanan</option>
            <option value="custom">Custom</option>
          </Select>
        </div>
      </Card>

      {logs.length === 0 ? (
        <EmptyState
          title={
            activeView === "expired"
              ? "Belum ada log yang masa aksesnya habis"
              : "Belum ada log pengguna aktif"
          }
          description={
            activeView === "expired"
              ? "Log yang sudah melewati waktu logout atau di-logout manual akan otomatis berpindah ke halaman ini."
              : "Log berstatus Aktif, Logout Hari Ini, atau Terjadwal tampil di sini. Tambahkan jadwal akses baru atau sesuaikan filter pencarian."
          }
          action={
            activeView === "active" && accounts.length > 0 ? (
              <Button
                onClick={() => {
                  setEditingLog(null);
                  setFormOpen(true);
                }}
              >
                <Plus className="h-4 w-4" />
                <span>Tambah Jadwal Akses</span>
              </Button>
            ) : undefined
          }
        />
      ) : (
        <Card
          className={`overflow-hidden transition-opacity ${
            isPending ? "opacity-60 pointer-events-none" : ""
          }`}
        >
          {/* Tampilan Kartu Smartphone */}
          <div className="divide-y divide-[#E4E4E7] md:hidden">
            {logs.map((log) => {
              const status = computeAccessStatus(
                now,
                log.login_at,
                log.logout_at,
                { manualLogoutAt: log.manual_logout_at, notes: log.notes }
              );
              const isRunning =
                new Date(log.login_at).getTime() <= now.getTime() &&
                now.getTime() < new Date(log.logout_at).getTime();
              const manualMeta = extractManualLogoutMeta(log);
              const hours = computeDurationHours(log.login_at, log.logout_at);
              return (
                <div key={log.id} className="p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-semibold text-[#18181B]">
                        {log.customer_name}
                      </p>
                      <p className="text-xs text-[#71717A]">
                        {log.account_name} • User {log.slot_number} •{" "}
                        {PKG_LABELS[log.package_type] ?? log.package_type}
                      </p>
                    </div>
                    <AccessStatusBadge status={status} />
                  </div>

                  {manualMeta.isManualLogout && (
                    <div className="rounded-lg border border-[#FCA5A5] bg-[#FEE2E2]/70 px-2.5 py-1.5 text-[11px] text-[#991B1B]">
                      <p className="font-semibold">
                        Alasan: {manualMeta.reason || "Pelanggaran S&K"}
                      </p>
                      {manualMeta.originalLogoutLabel && (
                        <p>Jadwal awal: {manualMeta.originalLogoutLabel}</p>
                      )}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <a
                      href={formatWaLink(log.whatsapp_number)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-medium text-[#EA580C] hover:underline"
                    >
                      {log.whatsapp_number}{" "}
                      <ExternalLink className="h-3 w-3" />
                    </a>
                    <span className="text-[#71717A]">{log.location}</span>
                  </div>

                  <div className="rounded-xl bg-[#FFF7ED]/60 border border-[#FED7AA]/60 p-2.5 text-xs space-y-1">
                    <p>
                      <span className="text-[#71717A]">Login:</span>{" "}
                      <strong>{formatWibDateTime(log.login_at)}</strong>
                    </p>
                    <p>
                      <span className="text-[#71717A]">Logout:</span>{" "}
                      <strong>{formatWibDateTime(log.logout_at)}</strong>
                    </p>
                    <p className="text-[#EA580C] font-semibold">
                      Durasi: {hours} jam
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {isRunning && (
                      <Button
                        size="sm"
                        variant="outline"
                        className="flex-1 border-[#FCA5A5] text-[#B91C1C] hover:bg-[#FEE2E2]"
                        onClick={() => setManualLogoutTarget(log)}
                      >
                        <LogOut className="h-3.5 w-3.5" />
                        Logout Manual
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="outline"
                      className="flex-1"
                      onClick={() => {
                        setEditingLog(log);
                        setFormOpen(true);
                      }}
                    >
                      <Edit2 className="h-3.5 w-3.5" />
                      Edit
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="flex-1"
                      onClick={() => {
                        setArchiveTarget(log);
                        setArchiveReason("");
                        setConfirmOverride(false);
                      }}
                    >
                      <Archive className="h-3.5 w-3.5" />
                      Arsip
                    </Button>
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
                    Pengguna
                  </th>
                  <th className="border-b border-[#E4E4E7] px-4 py-3 font-semibold">
                    WhatsApp & Lokasi
                  </th>
                  <th className="border-b border-[#E4E4E7] px-4 py-3 font-semibold">
                    Akun / User
                  </th>
                  <th className="border-b border-[#E4E4E7] px-4 py-3 font-semibold">
                    Paket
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
                    Status Jadwal
                  </th>
                  <th className="border-b border-[#E4E4E7] px-4 py-3 font-semibold text-right">
                    Aksi
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E4E7]">
                {logs.map((log) => {
                  const status = computeAccessStatus(
                    now,
                    log.login_at,
                    log.logout_at,
                    { manualLogoutAt: log.manual_logout_at, notes: log.notes }
                  );
                  const isRunning =
                    new Date(log.login_at).getTime() <= now.getTime() &&
                    now.getTime() < new Date(log.logout_at).getTime();
                  const manualMeta = extractManualLogoutMeta(log);
                  const hours = computeDurationHours(
                    log.login_at,
                    log.logout_at
                  );
                  return (
                    <tr key={log.id} className="hover:bg-[#FFF7ED]/40">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-[#18181B]">
                          {log.customer_name}
                        </p>
                        {manualMeta.isManualLogout && (
                          <p
                            className="max-w-[200px] truncate text-[11px] font-medium text-[#B91C1C]"
                            title={manualMeta.reason ?? "Pelanggaran S&K"}
                          >
                            {manualMeta.reason || "Pelanggaran S&K"}
                          </p>
                        )}
                        {!manualMeta.isManualLogout && log.notes && (
                          <p
                            className="max-w-[180px] truncate text-xs text-[#71717A]"
                            title={log.notes}
                          >
                            {log.notes}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <div className="flex items-center gap-1.5">
                          <span className="font-medium">
                            {log.whatsapp_number}
                          </span>
                          <a
                            href={formatWaLink(log.whatsapp_number)}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={`Chat WhatsApp ${log.customer_name}`}
                            className="text-[#EA580C] hover:underline"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        </div>
                        <p className="text-[#71717A]">{log.location}</p>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <p className="font-medium text-[#18181B]">
                          {log.account_name}
                        </p>
                        <p className="text-xs text-[#71717A]">
                          User {log.slot_number}
                        </p>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {PKG_LABELS[log.package_type] ?? log.package_type}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-xs">
                        {formatWibDateTime(log.login_at)}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-xs">
                        <p>{formatWibDateTime(log.logout_at)}</p>
                        {manualMeta.originalLogoutLabel && (
                          <p className="text-[10px] text-[#71717A]">
                            Awal: {manualMeta.originalLogoutLabel}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-xs font-medium">
                        {hours} jam
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <AccessStatusBadge status={status} />
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {isRunning && (
                            <Button
                              size="sm"
                              variant="outline"
                              title="Logout Manual (Pelanggaran S&K)"
                              className="border-[#FCA5A5] text-[#B91C1C] hover:bg-[#FEE2E2]"
                              onClick={() => setManualLogoutTarget(log)}
                            >
                              <LogOut className="h-3.5 w-3.5" />
                              Logout
                            </Button>
                          )}
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setEditingLog(log);
                              setFormOpen(true);
                            }}
                          >
                            <Edit2 className="h-3.5 w-3.5" />
                            Edit
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setArchiveTarget(log);
                              setArchiveReason("");
                              setConfirmOverride(false);
                            }}
                          >
                            <Archive className="h-3.5 w-3.5" />
                            Arsip
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#CBD5E1] px-4 py-3 text-xs">
            <div className="flex items-center gap-2 text-slate-600">
              <span>
                Menampilkan {logs.length} dari {total} log
              </span>
              <Select
                aria-label="Jumlah baris per halaman"
                className="h-8 w-20 text-xs"
                value={String(pageSize)}
                onChange={(e) =>
                  updateQuery({ size: e.target.value, page: "1" })
                }
              >
                <option value="25">25</option>
                <option value="50">50</option>
                <option value="100">100</option>
              </Select>
            </div>
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                variant="outline"
                disabled={currentPage <= 1}
                onClick={() => updateQuery({ page: String(currentPage - 1) })}
              >
                Sebelumnya
              </Button>
              <span>
                Halaman {currentPage} / {totalPages}
              </span>
              <Button
                size="sm"
                variant="outline"
                disabled={currentPage >= totalPages}
                onClick={() => updateQuery({ page: String(currentPage + 1) })}
              >
                Berikutnya
              </Button>
            </div>
          </div>
        </Card>
      )}

      <AccessLogFormDialog
        open={formOpen}
        onClose={() => setFormOpen(false)}
        accounts={accounts}
        editingLog={editingLog}
        todayWib={todayWib}
      />

      <ManualLogoutDialog
        target={manualLogoutTarget}
        onClose={() => setManualLogoutTarget(null)}
      />

      <Dialog
        open={Boolean(archiveTarget)}
        onClose={() => setArchiveTarget(null)}
        title="Arsipkan Log Pengguna"
        description="Log yang diarsipkan dikeluarkan dari kalender dan perhitungan okupansi, tetapi tetap tersimpan di audit."
      >
        <form onSubmit={handleArchiveSubmit} className="space-y-4">
          {archiveTarget && (
            <div className="rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] p-3 text-xs space-y-1">
              <p>
                <strong>Pengguna:</strong> {archiveTarget.customer_name}
              </p>
              <p>
                <strong>Jadwal:</strong>{" "}
                {formatWibDateTime(archiveTarget.login_at)} –{" "}
                {formatWibDateTime(archiveTarget.logout_at)}
              </p>
            </div>
          )}

          <div>
            <Label htmlFor="archive-reason">Alasan Arsip (Wajib)</Label>
            <Textarea
              id="archive-reason"
              required
              minLength={3}
              rows={3}
              placeholder="Contoh: Pembatalan jadwal oleh pengguna sebelum mulai"
              value={archiveReason}
              onChange={(e) => setArchiveReason(e.target.value)}
            />
          </div>

          {archiveTarget &&
            new Date(archiveTarget.login_at).getTime() <= now.getTime() &&
            now.getTime() < new Date(archiveTarget.logout_at).getTime() && (
              <label className="flex items-start gap-2 rounded-lg border border-[#FCA5A5] bg-[#F9C9C9] p-3 text-xs text-[#7F1D1D] cursor-pointer">
                <input
                  type="checkbox"
                  checked={confirmOverride}
                  onChange={(e) => setConfirmOverride(e.target.checked)}
                  className="mt-0.5"
                />
                <span>
                  Jadwal ini <strong>sedang berjalan</strong>. Saya mengerti
                  arsip hanya untuk koreksi sah dan akses di luar aplikasi telah
                  ditangani.
                </span>
              </label>
            )}

          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setArchiveTarget(null)}
            >
              Batal
            </Button>
            <Button type="submit" variant="danger" disabled={archiving}>
              {archiving ? "Mengarsipkan..." : "Konfirmasi Arsip"}
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
