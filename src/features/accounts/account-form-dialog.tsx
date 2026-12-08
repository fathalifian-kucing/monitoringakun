"use client";

import * as React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Dialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { useToast } from "@/components/shared/toast";
import {
  ACCOUNT_PLANS,
  ACCOUNT_STATUSES,
  accountSchema,
  type AccountFormValues,
} from "@/lib/validation/schemas";
import {
  createAccountAction,
  updateAccountAction,
} from "@/features/accounts/actions";
import type { Account } from "@/types/domain";

export function AccountFormDialog({
  open,
  onClose,
  account,
  todayWib,
}: {
  open: boolean;
  onClose: () => void;
  account?: Account | null;
  todayWib: string;
}) {
  const { showToast } = useToast();
  const [serverError, setServerError] = React.useState<string | null>(null);
  const isEdit = Boolean(account);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<AccountFormValues>({
    resolver: zodResolver(accountSchema),
    defaultValues: {
      name: account?.name ?? "",
      email: account?.email ?? "",
      plan: account?.plan ?? "Max 20x",
      activationDate: account?.activation_date ?? todayWib,
      expirationDate: account?.expiration_date ?? todayWib,
      status: account?.status ?? "Aktif",
      notes: account?.notes ?? "",
    },
  });

  React.useEffect(() => {
    if (open) {
      reset({
        name: account?.name ?? "",
        email: account?.email ?? "",
        plan: account?.plan ?? "Max 20x",
        activationDate: account?.activation_date ?? todayWib,
        expirationDate: account?.expiration_date ?? todayWib,
        status: account?.status ?? "Aktif",
        notes: account?.notes ?? "",
      });
    }
  }, [open, account, todayWib, reset]);

  function handleClose() {
    setServerError(null);
    onClose();
  }

  async function onSubmit(values: AccountFormValues) {
    setServerError(null);
    const res = isEdit
      ? await updateAccountAction(account!.id, values, account!.updated_at)
      : await createAccountAction(values);

    if (!res.ok) {
      setServerError(res.message);
      return;
    }

    showToast(
      "success",
      isEdit
        ? "Akun Claude berhasil diperbarui."
        : "Akun Claude dan 5 slot berhasil dibuat."
    );
    handleClose();
  }

  return (
    <Dialog
      open={open}
      onClose={handleClose}
      title={isEdit ? "Edit Akun Claude" : "Tambah Akun Claude"}
      description="Setiap akun memiliki 5 slot jadwal administratif tetap (v1). Tidak menyimpan password/token Claude."
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        {serverError && (
          <div className="rounded-lg border border-[#FCA5A5] bg-[#F9C9C9] p-3 text-xs font-medium text-[#7F1D1D]">
            {serverError}
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="acc-name">Nama Akun</Label>
            <Input
              id="acc-name"
              placeholder="Contoh: Ngampus Claude A"
              {...register("name")}
            />
            {errors.name && (
              <p className="mt-1 text-xs text-red-700">{errors.name.message}</p>
            )}
          </div>

          <div>
            <Label htmlFor="acc-email">Email Akun Claude (Milik Admin)</Label>
            <Input
              id="acc-email"
              type="email"
              placeholder="claude-a@ngampus.id"
              {...register("email")}
            />
            {errors.email && (
              <p className="mt-1 text-xs text-red-700">
                {errors.email.message}
              </p>
            )}
          </div>

          <div>
            <Label htmlFor="acc-plan">Paket Akun</Label>
            <Select id="acc-plan" {...register("plan")}>
              {ACCOUNT_PLANS.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </Select>
          </div>

          <div>
            <Label htmlFor="acc-status">Status Administratif</Label>
            <Select id="acc-status" {...register("status")}>
              {ACCOUNT_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </Select>
          </div>

          <div>
            <Label htmlFor="acc-act">Tanggal Aktivasi (WIB)</Label>
            <Input
              id="acc-act"
              type="date"
              {...register("activationDate")}
            />
            {errors.activationDate && (
              <p className="mt-1 text-xs text-red-700">
                {errors.activationDate.message}
              </p>
            )}
          </div>

          <div>
            <Label htmlFor="acc-exp">Tanggal Akhir Langganan (WIB)</Label>
            <Input
              id="acc-exp"
              type="date"
              {...register("expirationDate")}
            />
            {errors.expirationDate && (
              <p className="mt-1 text-xs text-red-700">
                {errors.expirationDate.message}
              </p>
            )}
          </div>
        </div>

        <div className="rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2 text-xs text-slate-600">
          Kapasitas slot: <strong>5 Slot (Read-only pada v1)</strong>. Berlaku
          hingga pukul 23:59 WIB pada tanggal akhir langganan.
        </div>

        <div>
          <Label htmlFor="acc-notes">Catatan (Opsional)</Label>
          <Textarea
            id="acc-notes"
            rows={3}
            placeholder="Catatan administratif akun (jangan tulis password atau token)..."
            {...register("notes")}
          />
          {errors.notes && (
            <p className="mt-1 text-xs text-red-700">{errors.notes.message}</p>
          )}
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="outline" onClick={handleClose}>
            Batal
          </Button>
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting
              ? "Menyimpan..."
              : isEdit
                ? "Simpan Perubahan"
                : "Buat Akun & 5 Slot"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
