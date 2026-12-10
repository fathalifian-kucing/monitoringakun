"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Label, Textarea } from "@/components/ui/input";
import { useToast } from "@/components/shared/toast";
import { manualLogoutAccessLogAction } from "@/features/access-logs/actions";
import { formatWibDateTime } from "@/lib/time/wib";
import type { AccessLogWithRelation } from "@/types/domain";

const QUICK_REASONS = [
  "Melanggar Syarat & Ketentuan",
  "Login lebih dari 1 perangkat",
  "Penyalahgunaan akses akun",
] as const;

function ManualLogoutForm({
  target,
  onClose,
  onSuccess,
}: {
  target: AccessLogWithRelation;
  onClose: () => void;
  onSuccess?: () => void;
}) {
  const router = useRouter();
  const { showToast } = useToast();
  const [reason, setReason] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    const res = await manualLogoutAccessLogAction({
      logId: target.id,
      reason,
    });
    setSubmitting(false);

    if (!res.ok) {
      showToast("error", res.message);
      return;
    }

    showToast(
      "success",
      `${target.customer_name} berhasil di-logout manual dan User ${target.slot_number} kini tersedia.`
    );
    onClose();
    onSuccess?.();
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="rounded-xl border border-[#E4E4E7] bg-[#FFF7ED]/60 p-3 text-xs space-y-1">
        <p>
          <strong>Pengguna:</strong> {target.customer_name}
        </p>
        <p>
          <strong>Akun / User:</strong> {target.account_name} (User{" "}
          {target.slot_number})
        </p>
        <p>
          <strong>Login:</strong> {formatWibDateTime(target.login_at)}
        </p>
        <p>
          <strong>Jadwal Logout Seharusnya:</strong>{" "}
          {formatWibDateTime(target.logout_at)}
        </p>
        <p className="font-semibold text-[#B91C1C]">
          <strong>Waktu Logout Manual:</strong> {formatWibDateTime(new Date())}{" "}
          (Sekarang)
        </p>
      </div>

      <div className="space-y-2">
        <Label htmlFor="manual-logout-reason">
          Alasan Logout Manual / Pelanggaran S&K (Wajib)
        </Label>
        <div className="flex flex-wrap gap-1.5">
          {QUICK_REASONS.map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => setReason(preset)}
              className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                reason === preset
                  ? "border-[#F9531E] bg-[#FFF7ED] text-[#9A3412]"
                  : "border-[#E4E4E7] bg-white text-[#52525B] hover:border-[#FDBA74] hover:bg-[#FFF7ED]/50"
              }`}
            >
              {preset}
            </button>
          ))}
        </div>
        <Textarea
          id="manual-logout-reason"
          required
          minLength={3}
          maxLength={500}
          rows={3}
          placeholder="Contoh: Melanggar S&K (berbagi akses / login lebih dari 1 perangkat)"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
      </div>

      <div className="flex items-start gap-2 rounded-xl border border-[#FCA5A5] bg-[#FEE2E2] p-3 text-xs text-[#991B1B]">
        <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
        <span>
          Jadwal akses akan dihentikan sekarang (WIB), User langsung dibebaskan
          untuk pengguna berikutnya, dan log otomatis dipindahkan ke arsip.
          Pastikan sesi pengguna pada akun Claude juga sudah di-logout secara
          langsung.
        </span>
      </div>

      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" onClick={onClose}>
          Batal
        </Button>
        <Button type="submit" variant="danger" disabled={submitting}>
          <LogOut className="h-4 w-4" />
          <span>
            {submitting ? "Memproses..." : "Konfirmasi Logout Manual"}
          </span>
        </Button>
      </div>
    </form>
  );
}

export function ManualLogoutDialog({
  target,
  onClose,
  onSuccess,
}: {
  target: AccessLogWithRelation | null;
  onClose: () => void;
  onSuccess?: () => void;
}) {
  return (
    <Dialog
      open={Boolean(target)}
      onClose={onClose}
      title="Logout Manual Pengguna"
      description="Akhiri akses pengguna lebih awal sebelum jadwal logout karena pelanggaran Syarat & Ketentuan."
    >
      {target && (
        <ManualLogoutForm
          key={target.id}
          target={target}
          onClose={onClose}
          onSuccess={onSuccess}
        />
      )}
    </Dialog>
  );
}
