"use client";

import * as React from "react";
import Link from "next/link";
import { Archive, Edit2, Eye, Plus, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { AccountStatusBadge } from "@/components/shared/status-badge";
import { EmptyState } from "@/components/shared/empty-state";
import { useToast } from "@/components/shared/toast";
import { AccountFormDialog } from "@/features/accounts/account-form-dialog";
import {
  archiveAccountAction,
  type AccountWithSlots,
} from "@/features/accounts/actions";
import {
  evaluateAccountStatus,
  formatDateStrShort,
} from "@/lib/time/wib";
import { ACCOUNT_PLANS, ACCOUNT_STATUSES } from "@/lib/validation/schemas";
import type { Account } from "@/types/domain";

export function AccountsView({
  initialAccounts,
  todayWib,
  nowIso,
}: {
  initialAccounts: AccountWithSlots[];
  todayWib: string;
  nowIso: string;
}) {
  const { showToast } = useToast();
  const [search, setSearch] = React.useState("");
  const [planFilter, setPlanFilter] = React.useState("ALL");
  const [statusFilter, setStatusFilter] = React.useState("ALL");
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<Account | null>(null);
  const [archivingId, setArchivingId] = React.useState<string | null>(null);

  const now = React.useMemo(() => new Date(nowIso), [nowIso]);

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return initialAccounts.filter((acc) => {
      if (q) {
        const match =
          acc.name.toLowerCase().includes(q) ||
          acc.email.toLowerCase().includes(q);
        if (!match) return false;
      }
      if (planFilter !== "ALL" && acc.plan !== planFilter) return false;
      if (statusFilter !== "ALL") {
        const { effectiveStatus } = evaluateAccountStatus(acc, now);
        if (effectiveStatus !== statusFilter) return false;
      }
      return true;
    });
  }, [initialAccounts, search, planFilter, statusFilter, now]);

  async function handleArchive(acc: Account) {
    const ok = window.confirm(
      `Arsipkan akun "${acc.name}"? Arsip hanya diizinkan jika tidak ada jadwal aktif atau mendatang.`
    );
    if (!ok) return;

    setArchivingId(acc.id);
    const res = await archiveAccountAction(acc.id);
    setArchivingId(null);

    if (!res.ok) {
      showToast("error", res.message);
      return;
    }
    showToast("success", `Akun "${acc.name}" berhasil diarsipkan.`);
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#18181B]">
            Daftar Akun Claude
          </h1>
          <p className="text-sm text-[#71717A]">
            Kelola akun Claude internal Ngampus beserta kapasitas user per akun.
          </p>
        </div>
        <Button
          onClick={() => {
            setEditing(null);
            setDialogOpen(true);
          }}
        >
          <Plus className="h-4 w-4" />
          <span>Tambah Akun</span>
        </Button>
      </div>

      {/* Filter Bar */}
      <Card className="p-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
          <div className="sm:col-span-2 relative">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <Input
              className="pl-9"
              placeholder="Cari nama akun atau email..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <Select
            aria-label="Filter paket"
            value={planFilter}
            onChange={(e) => setPlanFilter(e.target.value)}
          >
            <option value="ALL">Semua Paket</option>
            {ACCOUNT_PLANS.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </Select>
          <Select
            aria-label="Filter status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="ALL">Semua Status</option>
            {ACCOUNT_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </Select>
        </div>
      </Card>

      {filtered.length === 0 ? (
        <EmptyState
          title="Belum ada akun yang sesuai"
          description="Tambahkan akun Claude baru untuk mulai mencatat jadwal penggunaan user."
          action={
            <Button
              onClick={() => {
                setEditing(null);
                setDialogOpen(true);
              }}
            >
              <Plus className="h-4 w-4" />
              <span>Tambah Akun Pertama</span>
            </Button>
          }
        />
      ) : (
        <>
          {/* Tampilan Kartu Smartphone */}
          <div className="space-y-3 md:hidden">
            {filtered.map((acc) => {
              const { effectiveStatus, isExpiredByDate } = evaluateAccountStatus(
                acc,
                now
              );
              return (
                <Card key={acc.id} className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <Link
                        href={`/accounts/${acc.id}`}
                        className="font-semibold text-[#18181B] hover:text-[#EA580C] hover:underline"
                      >
                        {acc.name}
                      </Link>
                      <p className="truncate text-xs text-[#71717A]">
                        {acc.email}
                      </p>
                    </div>
                    <AccountStatusBadge status={effectiveStatus} />
                  </div>
                  <div className="grid grid-cols-2 gap-2 rounded-xl bg-[#FFF7ED]/60 border border-[#FED7AA]/60 p-2.5 text-xs">
                    <div>
                      <span className="text-[#71717A]">Paket:</span>{" "}
                      <strong className="text-[#18181B]">{acc.plan}</strong>
                    </div>
                    <div>
                      <span className="text-[#71717A]">Kapasitas:</span>{" "}
                      <strong className="text-[#18181B]">
                        {acc.slot_capacity ?? acc.slots.length} User
                      </strong>
                    </div>
                    <div className="col-span-2">
                      <span className="text-[#71717A]">Berlaku:</span>{" "}
                      <strong className="text-[#18181B]">
                        {formatDateStrShort(acc.activation_date)} –{" "}
                        {formatDateStrShort(acc.expiration_date)}
                      </strong>
                      {isExpiredByDate && effectiveStatus !== "Expired" && (
                        <span className="ml-1.5 text-[11px] font-semibold text-rose-700">
                          (Lewat)
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href={`/accounts/${acc.id}`}
                      className="inline-flex h-8 flex-1 items-center justify-center gap-1 rounded-full border border-[#E4E4E7] bg-white px-3 text-xs font-medium text-[#18181B] hover:border-[#FDBA74] hover:bg-[#FFF7ED]"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      Detail
                    </Link>
                    <Button
                      size="sm"
                      variant="outline"
                      className="flex-1"
                      onClick={() => {
                        setEditing(acc);
                        setDialogOpen(true);
                      }}
                    >
                      <Edit2 className="h-3.5 w-3.5" />
                      Edit
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={archivingId === acc.id}
                      onClick={() => handleArchive(acc)}
                    >
                      <Archive className="h-3.5 w-3.5" />
                      Arsip
                    </Button>
                  </div>
                </Card>
              );
            })}
          </div>

          {/* Tampilan Tabel Desktop */}
          <Card className="hidden md:block overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead className="bg-[#FFF7ED] text-[#9A3412]">
                  <tr>
                    <th className="border-b border-[#E4E4E7] px-4 py-3 font-semibold">
                      Nama Akun
                    </th>
                    <th className="border-b border-[#E4E4E7] px-4 py-3 font-semibold">
                      Email Akun
                    </th>
                    <th className="border-b border-[#E4E4E7] px-4 py-3 font-semibold">
                      Paket
                    </th>
                    <th className="border-b border-[#E4E4E7] px-4 py-3 font-semibold">
                      Masa Berlaku (WIB)
                    </th>
                    <th className="border-b border-[#E4E4E7] px-4 py-3 font-semibold">
                      Kapasitas
                    </th>
                    <th className="border-b border-[#E4E4E7] px-4 py-3 font-semibold">
                      Status Efektif
                    </th>
                    <th className="border-b border-[#E4E4E7] px-4 py-3 font-semibold text-right">
                      Aksi
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4E4E7]">
                  {filtered.map((acc) => {
                    const { effectiveStatus, isExpiredByDate } =
                      evaluateAccountStatus(acc, now);
                    return (
                      <tr key={acc.id} className="hover:bg-[#FFF7ED]/40">
                        <td className="px-4 py-3 font-semibold text-[#18181B]">
                          <Link
                            href={`/accounts/${acc.id}`}
                            className="hover:text-[#EA580C] hover:underline"
                          >
                            {acc.name}
                          </Link>
                        </td>
                        <td className="px-4 py-3 text-[#52525B]">{acc.email}</td>
                        <td className="px-4 py-3 text-[#52525B]">{acc.plan}</td>
                        <td className="px-4 py-3 whitespace-nowrap text-[#52525B]">
                          <div>
                            {formatDateStrShort(acc.activation_date)} –{" "}
                            {formatDateStrShort(acc.expiration_date)}
                          </div>
                          {isExpiredByDate && effectiveStatus !== "Expired" && (
                            <span className="text-[11px] font-medium text-rose-700">
                              Masa berlaku lewat
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-[#52525B]">
                          {acc.slot_capacity ?? acc.slots.length} User
                        </td>
                        <td className="px-4 py-3">
                          <AccountStatusBadge status={effectiveStatus} />
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <Link
                              href={`/accounts/${acc.id}`}
                              className="inline-flex h-8 items-center gap-1 rounded-full border border-[#E4E4E7] bg-white px-3 text-xs font-medium text-[#18181B] hover:border-[#FDBA74] hover:bg-[#FFF7ED]"
                            >
                              <Eye className="h-3.5 w-3.5" />
                              Detail
                            </Link>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                setEditing(acc);
                                setDialogOpen(true);
                              }}
                            >
                              <Edit2 className="h-3.5 w-3.5" />
                              Edit
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={archivingId === acc.id}
                              onClick={() => handleArchive(acc)}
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
          </Card>
        </>
      )}

      <AccountFormDialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        account={editing}
        todayWib={todayWib}
      />
    </div>
  );
}
