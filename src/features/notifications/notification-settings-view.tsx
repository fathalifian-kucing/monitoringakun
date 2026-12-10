"use client";

import * as React from "react";
import {
  AlertTriangle,
  BellRing,
  CheckCircle2,
  MessageSquareText,
  RotateCcw,
  Send,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { useToast } from "@/components/shared/toast";
import {
  sendTestWaAction,
  triggerCheckExpiredWaAction,
  updateWaSettingsAction,
} from "@/features/settings/actions";
import type { WaSettingsSnapshot } from "@/features/notifications/wa-dispatcher";
import {
  DEFAULT_WA_TEMPLATE_BATCH,
  DEFAULT_WA_TEMPLATE_SINGLE,
  formatExpiredAccessWaMessage,
  type ExpiredAccessWaItem,
  type WhatsappGatewayStatus,
} from "@/lib/notifications/whatsapp-gateway";
import { formatWibDateTime } from "@/lib/time/wib";
import type { Profile } from "@/types/domain";

export interface WaDispatchLogItem {
  id: string;
  target_number: string;
  provider: string;
  status: string;
  response_summary: string | null;
  sent_at: string;
}

const SINGLE_PLACEHOLDERS = [
  { token: "{nama}", desc: "Nama pengguna" },
  { token: "{akun}", desc: "Nama akun" },
  { token: "{user}", desc: "Slot user (mis. User 5)" },
  { token: "{login}", desc: "Waktu login WIB" },
  { token: "{logout}", desc: "Waktu logout WIB" },
  { token: "{wa}", desc: "No. WA pengguna" },
  { token: "{waktu_cek}", desc: "Waktu kirim WIB" },
] as const;

const BATCH_PLACEHOLDERS = [
  { token: "{jumlah}", desc: "Jumlah jadwal habis" },
  { token: "{daftar}", desc: "Daftar bernomor semua pengguna" },
  { token: "{waktu_cek}", desc: "Waktu kirim WIB" },
] as const;

const SAMPLE_ITEMS: ExpiredAccessWaItem[] = [
  {
    id: "sample-1",
    customerName: "Zay",
    customerWhatsapp: "+6281227113609",
    accountName: "Kucing",
    slotNumber: 5,
    loginAt: "2026-12-09T13:12:00.000Z",
    logoutAt: "2026-12-10T13:12:00.000Z",
  },
  {
    id: "sample-2",
    customerName: "Yia",
    customerWhatsapp: "+6285936722602",
    accountName: "Kucing",
    slotNumber: 3,
    loginAt: "2026-12-06T14:10:00.000Z",
    logoutAt: "2026-12-10T14:10:00.000Z",
  },
];

export function NotificationSettingsView({
  currentProfile,
  waSettings,
  waGatewayStatus,
  waDispatchLogs,
  nowIso,
}: {
  currentProfile: Profile;
  waSettings: WaSettingsSnapshot;
  waGatewayStatus: WhatsappGatewayStatus;
  waDispatchLogs: WaDispatchLogItem[];
  nowIso: string;
}) {
  const { showToast } = useToast();
  const isOwner = currentProfile.role === "owner";
  const previewNow = React.useMemo(() => new Date(nowIso), [nowIso]);

  const [waEnabled, setWaEnabled] = React.useState(waSettings.waEnabled);
  const [waTargetNumber, setWaTargetNumber] = React.useState(
    waSettings.waTargetNumber
  );
  const [templateSingle, setTemplateSingle] = React.useState(
    waSettings.waTemplateSingle
  );
  const [templateBatch, setTemplateBatch] = React.useState(
    waSettings.waTemplateBatch
  );
  const [previewMode, setPreviewMode] = React.useState<"single" | "batch">(
    "single"
  );

  const [savingTarget, setSavingTarget] = React.useState(false);
  const [savingTemplates, setSavingTemplates] = React.useState(false);
  const [testingWa, setTestingWa] = React.useState(false);
  const [checkingExpiredWa, setCheckingExpiredWa] = React.useState(false);

  const singleRef = React.useRef<HTMLTextAreaElement>(null);
  const batchRef = React.useRef<HTMLTextAreaElement>(null);

  const previewText = React.useMemo(() => {
    const items = previewMode === "single" ? [SAMPLE_ITEMS[0]] : SAMPLE_ITEMS;
    return formatExpiredAccessWaMessage(items, previewNow, {
      single: templateSingle,
      batch: templateBatch,
    });
  }, [previewMode, previewNow, templateSingle, templateBatch]);

  function insertPlaceholder(target: "single" | "batch", token: string) {
    if (!isOwner) return;
    const el = target === "single" ? singleRef.current : batchRef.current;
    const currentVal = target === "single" ? templateSingle : templateBatch;
    const setter = target === "single" ? setTemplateSingle : setTemplateBatch;

    if (!el) {
      setter(`${currentVal}${token}`);
      return;
    }

    const start = el.selectionStart ?? currentVal.length;
    const end = el.selectionEnd ?? currentVal.length;
    const nextVal =
      currentVal.slice(0, start) + token + currentVal.slice(end);
    setter(nextVal);
    requestAnimationFrame(() => {
      el.focus();
      const pos = start + token.length;
      el.setSelectionRange(pos, pos);
    });
  }

  async function handleSaveTarget(e: React.FormEvent) {
    e.preventDefault();
    setSavingTarget(true);
    const res = await updateWaSettingsAction({ waEnabled, waTargetNumber });
    setSavingTarget(false);
    if (!res.ok) {
      showToast("error", res.message);
      return;
    }
    setWaTargetNumber(res.data.wa_target_number);
    showToast("success", "Target & status pengiriman WhatsApp disimpan.");
  }

  async function handleSaveTemplates(e: React.FormEvent) {
    e.preventDefault();
    setSavingTemplates(true);
    const res = await updateWaSettingsAction({
      waEnabled,
      waTargetNumber,
      waTemplateSingle: templateSingle,
      waTemplateBatch: templateBatch,
    });
    setSavingTemplates(false);
    if (!res.ok) {
      showToast("error", res.message);
      return;
    }
    showToast("success", "Struktur pesan WhatsApp berhasil disimpan.");
  }

  async function handleTestWa(customMessage?: string) {
    setTestingWa(true);
    const res = await sendTestWaAction({
      targetNumber: waTargetNumber,
      customMessage,
    });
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

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[#18181B]">
          Kelola Notifikasi
        </h1>
        <p className="text-sm text-[#71717A]">
          Atur nomor tujuan, format chat WhatsApp (Fonnte), uji pengiriman, dan
          pantau riwayat notifikasi jadwal logout.
        </p>
      </div>

      {/* Kartu 1: Target & Status Pengiriman */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <BellRing className="h-4 w-4 text-[#F9531E]" />
            <CardTitle>Pengaturan Pengiriman WhatsApp</CardTitle>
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
            onSubmit={handleSaveTarget}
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
                  disabled={savingTarget || !waSettings.migrationReady}
                >
                  {savingTarget ? "Menyimpan..." : "Simpan Target"}
                </Button>
              )}
              <Button
                type="button"
                variant="outline"
                className="whitespace-nowrap"
                disabled={testingWa || !waGatewayStatus.configured}
                onClick={() => handleTestWa()}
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
            !waSettings.templatesMigrationReady ||
            !waGatewayStatus.hasServiceRoleKey ||
            !waGatewayStatus.hasCronSecret) && (
            <div className="rounded-xl border border-[#FED7AA] bg-[#FFF7ED] p-3.5 text-xs text-[#9A3412] space-y-1.5">
              <p className="font-semibold">Status Kesiapan Sistem Notifikasi:</p>
              <ul className="list-disc pl-5 space-y-1">
                <li>
                  <strong>Migrasi Dasar (0006):</strong>{" "}
                  {waSettings.migrationReady
                    ? "Sudah aktif"
                    : "Belum dijalankan — jalankan supabase/migrations/0006_whatsapp_notifications.sql di Supabase."}
                </li>
                <li>
                  <strong>Migrasi Template Pesan (0007):</strong>{" "}
                  {waSettings.templatesMigrationReady
                    ? "Sudah aktif"
                    : "Belum dijalankan — jalankan supabase/migrations/0007_wa_message_templates.sql di SQL Editor Supabase agar struktur pesan kustom bisa disimpan."}
                </li>
                <li>
                  <strong>WA Gateway Token:</strong>{" "}
                  {waGatewayStatus.configured
                    ? `Terpasang (${waGatewayStatus.provider})`
                    : "Belum terpasang di environment server."}
                </li>
                <li>
                  <strong>Cron Background:</strong>{" "}
                  {waGatewayStatus.hasServiceRoleKey &&
                  waGatewayStatus.hasCronSecret
                    ? "Siap dipanggil oleh GitHub Actions / cron (/api/cron/wa-expired)."
                    : "Tambahkan SUPABASE_SERVICE_ROLE_KEY dan CRON_SECRET di Vercel."}
                </li>
              </ul>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Kartu 2: Struktur / Template Pesan WhatsApp */}
      <Card>
        <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <MessageSquareText className="h-4 w-4 text-[#F9531E]" />
            <CardTitle>Struktur Pesan WhatsApp (Fonnte)</CardTitle>
          </div>
          {isOwner && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                setTemplateSingle(DEFAULT_WA_TEMPLATE_SINGLE);
                setTemplateBatch(DEFAULT_WA_TEMPLATE_BATCH);
              }}
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset ke Default
            </Button>
          )}
        </CardHeader>
        <CardContent>
          <form
            onSubmit={handleSaveTemplates}
            className="grid grid-cols-1 gap-6 lg:grid-cols-2"
          >
            <div className="space-y-5">
              {/* Template Tunggal */}
              <div className="space-y-2">
                <Label htmlFor="wa-template-single">
                  Format Pesan Tunggal (1 Jadwal Habis)
                </Label>
                <Textarea
                  ref={singleRef}
                  id="wa-template-single"
                  rows={9}
                  value={templateSingle}
                  onChange={(e) => setTemplateSingle(e.target.value)}
                  disabled={!isOwner}
                  className="font-mono text-xs"
                />
                <div className="flex flex-wrap gap-1.5">
                  {SINGLE_PLACEHOLDERS.map((p) => (
                    <button
                      key={p.token}
                      type="button"
                      disabled={!isOwner}
                      title={p.desc}
                      onClick={() => insertPlaceholder("single", p.token)}
                      className="rounded-md border border-[#FED7AA] bg-[#FFF7ED] px-2 py-0.5 text-[11px] font-medium text-[#9A3412] hover:bg-[#FFEDD5] cursor-pointer disabled:opacity-50"
                    >
                      {p.token}{" "}
                      <span className="text-[#71717A]">· {p.desc}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Template Gabungan */}
              <div className="space-y-2">
                <Label htmlFor="wa-template-batch">
                  Format Pesan Gabungan (&gt;1 Jadwal Habis Sekaligus)
                </Label>
                <Textarea
                  ref={batchRef}
                  id="wa-template-batch"
                  rows={6}
                  value={templateBatch}
                  onChange={(e) => setTemplateBatch(e.target.value)}
                  disabled={!isOwner}
                  className="font-mono text-xs"
                />
                <div className="flex flex-wrap gap-1.5">
                  {BATCH_PLACEHOLDERS.map((p) => (
                    <button
                      key={p.token}
                      type="button"
                      disabled={!isOwner}
                      title={p.desc}
                      onClick={() => insertPlaceholder("batch", p.token)}
                      className="rounded-md border border-[#FED7AA] bg-[#FFF7ED] px-2 py-0.5 text-[11px] font-medium text-[#9A3412] hover:bg-[#FFEDD5] cursor-pointer disabled:opacity-50"
                    >
                      {p.token}{" "}
                      <span className="text-[#71717A]">· {p.desc}</span>
                    </button>
                  ))}
                </div>
              </div>

              {isOwner && (
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="submit"
                    disabled={
                      savingTemplates || !waSettings.templatesMigrationReady
                    }
                  >
                    {savingTemplates
                      ? "Menyimpan..."
                      : "Simpan Struktur Pesan"}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={testingWa || !waGatewayStatus.configured}
                    onClick={() => handleTestWa(previewText)}
                  >
                    <Send className="h-3.5 w-3.5" />
                    Tes Kirim Format Ini
                  </Button>
                </div>
              )}
            </div>

            {/* Live Preview WhatsApp */}
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <Label>Pratinjau Tampilan Chat WhatsApp</Label>
                <div className="inline-flex rounded-full border border-[#E4E4E7] bg-white p-0.5">
                  <button
                    type="button"
                    onClick={() => setPreviewMode("single")}
                    className={`rounded-full px-3 py-1 text-[11px] font-semibold cursor-pointer ${
                      previewMode === "single"
                        ? "bg-[#F9531E] text-white"
                        : "text-[#52525B]"
                    }`}
                  >
                    1 Jadwal
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewMode("batch")}
                    className={`rounded-full px-3 py-1 text-[11px] font-semibold cursor-pointer ${
                      previewMode === "batch"
                        ? "bg-[#F9531E] text-white"
                        : "text-[#52525B]"
                    }`}
                  >
                    2+ Jadwal
                  </button>
                </div>
              </div>

              <div className="rounded-2xl border border-[#E4E4E7] bg-[#EFEAE2] p-4">
                <div className="max-w-md rounded-2xl rounded-tl-sm bg-white p-3.5 text-xs leading-relaxed text-[#18181B] shadow-xs whitespace-pre-wrap">
                  {previewText}
                </div>
                <p className="mt-2 text-[11px] text-[#71717A]">
                  Tanda <code>*teks*</code> otomatis menjadi huruf tebal di
                  WhatsApp.
                </p>
              </div>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Kartu 3: Riwayat Pengiriman WA */}
      <Card className="overflow-hidden">
        <CardHeader>
          <CardTitle>Riwayat Pengiriman WhatsApp Terbaru</CardTitle>
        </CardHeader>
        {waDispatchLogs.length === 0 ? (
          <CardContent className="text-xs text-[#71717A]">
            Belum ada riwayat pengiriman notifikasi WhatsApp.
          </CardContent>
        ) : (
          <div className="divide-y divide-[#E4E4E7] text-xs">
            {waDispatchLogs.map((item) => (
              <div
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-2 px-5 py-3"
              >
                <div>
                  <span className="font-medium text-[#18181B]">
                    {formatWibDateTime(item.sent_at)}
                  </span>{" "}
                  → <strong>{item.target_number}</strong> ({item.provider})
                  {item.response_summary && (
                    <p className="text-[11px] text-[#71717A] truncate max-w-xl">
                      {item.response_summary}
                    </p>
                  )}
                </div>
                <span
                  className={`rounded-full px-2.5 py-0.5 font-semibold ${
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
        )}
      </Card>
    </div>
  );
}
