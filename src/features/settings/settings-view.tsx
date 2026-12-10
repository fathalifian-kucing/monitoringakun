"use client";

import * as React from "react";
import { BellRing, CheckCircle2, Send, ShieldCheck, AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Select } from "@/components/ui/input";
import { useToast } from "@/components/shared/toast";
import {
  sendTestWaAction,
  triggerCheckExpiredWaAction,
  updateMemberAction,
  updateWaSettingsAction,
} from "@/features/settings/actions";
import type { WaSettingsSnapshot } from "@/features/notifications/wa-dispatcher";
import type { WhatsappGatewayStatus } from "@/lib/notifications/whatsapp-gateway";
import type { WaDispatchLogRow } from "@/app/(admin)/settings/page";
import { formatWibDateTime } from "@/lib/time/wib";
import type { AuditLog, Profile, UserRole } from "@/types/domain";

export function SettingsView({
  currentProfile,
  email,
  members,
  auditLogs,
  waSettings,
  waGatewayStatus,
  waDispatchLogs,
}: {
  currentProfile: Profile;
  email: string;
  members: Profile[];
  auditLogs: AuditLog[];
  waSettings: WaSettingsSnapshot;
  waGatewayStatus: WhatsappGatewayStatus;
  waDispatchLogs: WaDispatchLogRow[];
}) {
  const { showToast } = useToast();
  const [savingId, setSavingId] = React.useState<string | null>(null);
  const [waEnabled, setWaEnabled] = React.useState(waSettings.waEnabled);
  const [waTargetNumber, setWaTargetNumber] = React.useState(
    waSettings.waTargetNumber
  );
  const [savingWa, setSavingWa] = React.useState(false);
  const [testingWa, setTestingWa] = React.useState(false);
  const [checkingExpiredWa, setCheckingExpiredWa] = React.useState(false);
  const isOwner = currentProfile.role === "owner";

  async function handleSaveWaSettings(e: React.FormEvent) {
    e.preventDefault();
    setSavingWa(true);
    const res = await updateWaSettingsAction({ waEnabled, waTargetNumber });
    setSavingWa(false);
    if (!res.ok) {
      showToast("error", res.message);
      return;
    }
    setWaTargetNumber(res.data.wa_target_number);
    showToast("success", "Pengaturan notifikasi WhatsApp disimpan.");
  }

  async function handleTestWa() {
    setTestingWa(true);
    const res = await sendTestWaAction({ targetNumber: waTargetNumber });
    setTestingWa(false);
    if (!res.ok) {
      showToast("error", res.message);
      return;
    }
    showToast(
      "success",
      `Pesan tes terkirim via ${res.data.provider} ke ${waTargetNumber}.`
    );
  }

  async function handleCheckExpiredWa() {
    setCheckingExpiredWa(true);
    const res = await triggerCheckExpiredWaAction();
    setCheckingExpiredWa(false);
    if (!res.ok) {
      showToast("error", res.message);
      return;
    }
    const d = res.data;
    if (d.error) {
      showToast("error", d.error);
      return;
    }
    if (d.skippedReason) {
      showToast(
        "error",
        `${d.skippedReason} (${d.pendingCount} jadwal habis menunggu notifikasi)`
      );
      return;
    }
    if (d.pendingCount === 0) {
      showToast("success", "Tidak ada jadwal habis baru yang perlu dikirim.");
      return;
    }
    showToast(
      "success",
      `Berhasil mengirim notifikasi untuk ${d.sentCount} jadwal habis ke ${d.targetNumber}.`
    );
  }

  async function handleMemberUpdate(
    targetUserId: string,
    role: UserRole,
    isActive: boolean
  ) {
    setSavingId(targetUserId);
    const res = await updateMemberAction({ targetUserId, role, isActive });
    setSavingId(null);

    if (!res.ok) {
      showToast("error", res.message);
      return;
    }
    showToast("success", "Data anggota berhasil diperbarui.");
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[#18181B]">
          Pengaturan
        </h1>
        <p className="text-sm text-[#71717A]">
          Profil admin, preferensi zona waktu WIB, manajemen anggota, dan audit
          administratif.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Profil Anda</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-3 text-sm">
          <div>
            <p className="text-xs text-[#71717A]">Nama Lengkap</p>
            <p className="font-semibold text-[#18181B]">
              {currentProfile.full_name}
            </p>
          </div>
          <div>
            <p className="text-xs text-[#71717A]">
              {currentProfile.username || email.endsWith("@ngampus.internal")
                ? "Username"
                : "Email"}
            </p>
            <p className="font-medium">
              {currentProfile.username
                ? currentProfile.username
                : email.endsWith("@ngampus.internal")
                  ? email.replace("@ngampus.internal", "")
                  : email}
            </p>
          </div>
          <div>
            <p className="text-xs text-[#71717A]">Role & Zona Waktu</p>
            <p className="font-semibold uppercase text-[#EA580C]">
              {currentProfile.role} • Asia/Jakarta (WIB)
            </p>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <BellRing className="h-4 w-4 text-[#F9531E]" />
            <CardTitle>Notifikasi WhatsApp (Jadwal Logout Habis)</CardTitle>
          </div>
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
              waGatewayStatus.configured
                ? "bg-[#DCFCE7] text-[#166534]"
                : "bg-[#FEF3C7] text-[#92400E]"
            }`}
          >
            {waGatewayStatus.configured ? (
              <>
                <CheckCircle2 className="h-3.5 w-3.5" />
                Gateway Aktif ({waGatewayStatus.provider})
              </>
            ) : (
              <>
                <AlertTriangle className="h-3.5 w-3.5" />
                Gateway Belum Terhubung
              </>
            )}
          </span>
        </CardHeader>
        <CardContent className="space-y-4 text-sm">
          <form
            onSubmit={handleSaveWaSettings}
            className="flex flex-col gap-3 lg:flex-row lg:items-end"
          >
            <div className="min-w-0 flex-1">
              <Label htmlFor="wa-target-number">Nomor WhatsApp Tujuan</Label>
              <Input
                id="wa-target-number"
                value={waTargetNumber}
                onChange={(e) => setWaTargetNumber(e.target.value)}
                placeholder="081389198792"
                disabled={!isOwner}
              />
            </div>

            <div className="w-full lg:w-44 shrink-0">
              <Label htmlFor="wa-enabled-select">Status Pengiriman</Label>
              <Select
                id="wa-enabled-select"
                value={waEnabled ? "enabled" : "disabled"}
                onChange={(e) => setWaEnabled(e.target.value === "enabled")}
                disabled={!isOwner}
              >
                <option value="enabled">Aktif (Otomatis)</option>
                <option value="disabled">Nonaktif</option>
              </Select>
            </div>

            <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 shrink-0">
              {isOwner && (
                <Button
                  type="submit"
                  className="whitespace-nowrap"
                  disabled={savingWa || !waSettings.migrationReady}
                >
                  {savingWa ? "Menyimpan..." : "Simpan Target"}
                </Button>
              )}
              <Button
                type="button"
                variant="outline"
                className="whitespace-nowrap"
                disabled={testingWa || !waGatewayStatus.configured}
                onClick={handleTestWa}
              >
                <Send className="h-3.5 w-3.5" />
                {testingWa ? "Mengirim..." : "Tes Kirim WA"}
              </Button>
              <Button
                type="button"
                variant="outline"
                className="whitespace-nowrap"
                disabled={checkingExpiredWa}
                onClick={handleCheckExpiredWa}
              >
                {checkingExpiredWa ? "Mengecek..." : "Cek Jadwal Habis"}
              </Button>
            </div>
          </form>

          {(!waGatewayStatus.configured ||
            !waSettings.migrationReady ||
            !waGatewayStatus.hasServiceRoleKey ||
            !waGatewayStatus.hasCronSecret) && (
            <div className="rounded-xl border border-[#FED7AA] bg-[#FFF7ED] p-3.5 text-xs text-[#9A3412] space-y-1.5">
              <p className="font-semibold">
                Checklist Aktivasi Notifikasi WhatsApp Otomatis 24/7:
              </p>
              <ul className="list-disc pl-5 space-y-1">
                <li>
                  <strong>Migrasi Database (0006):</strong>{" "}
                  {waSettings.migrationReady
                    ? "Sudah aktif"
                    : "Belum dijalankan — jalankan file supabase/migrations/0006_whatsapp_notifications.sql di SQL Editor Supabase."}
                </li>
                <li>
                  <strong>WA Gateway Token:</strong>{" "}
                  {waGatewayStatus.configured
                    ? `Terpasang (${waGatewayStatus.provider})`
                    : "Belum terpasang — isi WHATSAPP_API_TOKEN (Fonnte/Wablas) atau WHATSAPP_WEBHOOK_URL di environment server."}
                </li>
                <li>
                  <strong>Background Cron (saat dashboard tidak dibuka):</strong>{" "}
                  {waGatewayStatus.hasServiceRoleKey &&
                  waGatewayStatus.hasCronSecret
                    ? "Siap — arahkan cron (mis. cron-job.org tiap 5 menit) ke /api/cron/wa-expired dengan header Authorization: Bearer <CRON_SECRET>."
                    : "Tambahkan SUPABASE_SERVICE_ROLE_KEY dan CRON_SECRET di environment server, lalu panggil /api/cron/wa-expired secara berkala."}
                </li>
              </ul>
            </div>
          )}

          {waDispatchLogs.length > 0 && (
            <div className="rounded-xl border border-[#E4E4E7] overflow-hidden">
              <div className="bg-[#FFF7ED] px-3.5 py-2 text-xs font-semibold text-[#9A3412]">
                Riwayat Pengiriman WA Terbaru
              </div>
              <div className="divide-y divide-[#E4E4E7] text-xs">
                {waDispatchLogs.map((item) => (
                  <div
                    key={item.id}
                    className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2"
                  >
                    <span>
                      {formatWibDateTime(item.sent_at)} →{" "}
                      <strong>{item.target_number}</strong> ({item.provider})
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 font-semibold ${
                        item.status === "sent"
                          ? "bg-[#DCFCE7] text-[#166534]"
                          : "bg-[#FEE2E2] text-[#991B1B]"
                      }`}
                    >
                      {item.status === "sent" ? "Terkirim" : "Gagal"}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {isOwner ? (
        <>
          <Card className="overflow-hidden">
            <CardHeader className="flex flex-row items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-[#F9531E]" />
              <CardTitle>Manajemen Anggota (Khusus Owner)</CardTitle>
            </CardHeader>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead className="bg-[#FFF7ED] text-[#9A3412]">
                  <tr>
                    <th className="border-b border-[#E4E4E7] px-4 py-2.5">
                      Nama
                    </th>
                    <th className="border-b border-[#E4E4E7] px-4 py-2.5">
                      Role
                    </th>
                    <th className="border-b border-[#E4E4E7] px-4 py-2.5">
                      Status
                    </th>
                    <th className="border-b border-[#E4E4E7] px-4 py-2.5 text-right">
                      Aksi
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4E4E7]">
                  {members.map((m) => (
                    <MemberRow
                      key={m.id}
                      member={m}
                      saving={savingId === m.id}
                      onSave={handleMemberUpdate}
                    />
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          <Card className="overflow-hidden">
            <CardHeader>
              <CardTitle>Log Audit Administratif (Khusus Owner)</CardTitle>
            </CardHeader>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead className="bg-[#FFF7ED] text-[#9A3412]">
                  <tr>
                    <th className="border-b border-[#E4E4E7] px-4 py-2.5">
                      Waktu (WIB)
                    </th>
                    <th className="border-b border-[#E4E4E7] px-4 py-2.5">
                      Aksi
                    </th>
                    <th className="border-b border-[#E4E4E7] px-4 py-2.5">
                      Entitas
                    </th>
                    <th className="border-b border-[#E4E4E7] px-4 py-2.5">
                      Ringkasan Perubahan
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4E4E7]">
                  {auditLogs.length === 0 ? (
                    <tr>
                      <td
                        colSpan={4}
                        className="px-4 py-6 text-center text-[#71717A]"
                      >
                        Belum ada catatan audit.
                      </td>
                    </tr>
                  ) : (
                    auditLogs.map((a) => (
                      <tr key={a.id} className="hover:bg-[#FFF7ED]/40">
                        <td className="px-4 py-2.5 whitespace-nowrap">
                          {formatWibDateTime(a.created_at)}
                        </td>
                        <td className="px-4 py-2.5 font-semibold text-[#18181B]">
                          {a.action}
                        </td>
                        <td className="px-4 py-2.5">
                          {a.entity_type} ({a.entity_id?.slice(0, 8) ?? "-"})
                        </td>
                        <td className="px-4 py-2.5 font-mono text-[11px] text-slate-600">
                          {JSON.stringify(
                            a.changed_fields ?? a.metadata_redacted ?? {}
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      ) : (
        <Card className="p-5 text-xs text-slate-600">
          Manajemen anggota dan log audit administratif hanya tersedia untuk
          role <strong>Owner</strong>.
        </Card>
      )}
    </div>
  );
}

function MemberRow({
  member,
  saving,
  onSave,
}: {
  member: Profile;
  saving: boolean;
  onSave: (id: string, role: UserRole, isActive: boolean) => void;
}) {
  const [role, setRole] = React.useState<UserRole>(member.role);
  const [isActive, setIsActive] = React.useState<boolean>(member.is_active);

  return (
    <tr>
      <td className="px-4 py-2.5 font-medium text-[#18181B]">
        <div>{member.full_name}</div>
        {member.username && (
          <div className="text-xs font-normal text-[#71717A]">
            @{member.username}
          </div>
        )}
      </td>
      <td className="px-4 py-2.5">
        <Select
          aria-label={`Role ${member.full_name}`}
          className="h-8 w-28 text-xs"
          value={role}
          onChange={(e) => setRole(e.target.value as UserRole)}
        >
          <option value="owner">Owner</option>
          <option value="admin">Admin</option>
        </Select>
      </td>
      <td className="px-4 py-2.5">
        <Select
          aria-label={`Status ${member.full_name}`}
          className="h-8 w-28 text-xs"
          value={isActive ? "active" : "inactive"}
          onChange={(e) => setIsActive(e.target.value === "active")}
        >
          <option value="active">Aktif</option>
          <option value="inactive">Nonaktif</option>
        </Select>
      </td>
      <td className="px-4 py-2.5 text-right">
        <Button
          size="sm"
          disabled={saving}
          onClick={() => onSave(member.id, role, isActive)}
        >
          {saving ? "Menyimpan..." : "Simpan"}
        </Button>
      </td>
    </tr>
  );
}
