"use client";

import * as React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  AlertTriangle,
  Calculator,
  CalendarDays,
  CheckCircle2,
  Lock,
} from "lucide-react";
import { Dialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { CalendarRangePicker } from "@/components/shared/calendar-range-picker";
import { useToast } from "@/components/shared/toast";
import type { AccountWithSlots } from "@/features/accounts/actions";
import {
  checkSlotConflictPreview,
  createAccessLogAction,
  fetchAccountSlotsStatus,
  updateAccessLogAction,
  type SlotAvailabilityInfo,
} from "@/features/access-logs/actions";
import {
  calculatePackageLogoutUtc,
  computeDurationHours,
  evaluateAccountStatus,
  getWibParts,
  isValidCalendarDate,
  isValidTime24,
  parseWibToUtc,
} from "@/lib/time/wib";
import {
  accessLogSchema,
  type AccessLogFormValues,
} from "@/lib/validation/schemas";
import type { AccessLogWithRelation, PackageType } from "@/types/domain";

export interface PrefillAccessLog {
  accountId?: string;
  slotId?: string;
  loginDate?: string;
  loginTime?: string;
  logoutDate?: string;
  logoutTime?: string;
}

export function AccessLogFormDialog({
  open,
  onClose,
  accounts,
  editingLog,
  prefill,
  todayWib,
}: {
  open: boolean;
  onClose: () => void;
  accounts: AccountWithSlots[];
  editingLog?: AccessLogWithRelation | null;
  prefill?: PrefillAccessLog | null;
  todayWib: string;
}) {
  const { showToast } = useToast();
  const isEdit = Boolean(editingLog);
  const [serverError, setServerError] = React.useState<string | null>(null);
  const [conflictMsg, setConflictMsg] = React.useState<string | null>(null);
  const [manualLogoutEdited, setManualLogoutEdited] = React.useState(false);
  const [showCalendar, setShowCalendar] = React.useState(true);
  const [slotStatuses, setSlotStatuses] = React.useState<
    SlotAvailabilityInfo[]
  >([]);
  const [loadingSlots, setLoadingSlots] = React.useState(false);

  const eligibleAccounts = React.useMemo(() => {
    const now = new Date();
    return accounts.filter((a) => {
      if (editingLog && a.id === editingLog.account_id) return true;
      return evaluateAccountStatus(a, now).isEligibleForNewLog;
    });
  }, [accounts, editingLog]);

  const initialAccountId = React.useMemo(() => {
    if (editingLog) return editingLog.account_id;
    if (prefill?.accountId) return prefill.accountId;
    return eligibleAccounts[0]?.id ?? "";
  }, [editingLog, prefill, eligibleAccounts]);

  const [selectedAccountId, setSelectedAccountId] =
    React.useState(initialAccountId);

  const activeSlots = React.useMemo(() => {
    return (
      accounts.find((a) => a.id === selectedAccountId)?.slots ?? []
    ).sort((a, b) => a.slot_number - b.slot_number);
  }, [accounts, selectedAccountId]);

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    getValues,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<AccessLogFormValues>({
    resolver: zodResolver(accessLogSchema),
  });

  React.useEffect(() => {
    if (!open) return;
    setServerError(null);
    setConflictMsg(null);
    setLoadingSlots(true);
    setManualLogoutEdited(Boolean(prefill?.logoutDate));

    if (editingLog) {
      setSelectedAccountId(editingLog.account_id);
      const loginP = getWibParts(editingLog.login_at);
      const logoutP = getWibParts(editingLog.logout_at);
      reset({
        slotId: editingLog.slot_id,
        customerName: editingLog.customer_name,
        whatsappNumber: editingLog.whatsapp_number,
        location: editingLog.location,
        packageType: editingLog.package_type,
        loginDate: loginP.dateStr,
        loginTime: loginP.timeStr,
        logoutDate: logoutP.dateStr,
        logoutTime: logoutP.timeStr,
        notes: editingLog.notes ?? "",
        expectedUpdatedAt: editingLog.updated_at,
      });
    } else {
      const accId = prefill?.accountId || eligibleAccounts[0]?.id || "";
      setSelectedAccountId(accId);
      const defaultSlotId = prefill?.slotId || "";
      const liveWib = getWibParts(new Date());
      const effectiveTodayWib = liveWib.dateStr || todayWib;
      const startDate = prefill?.loginDate || effectiveTodayWib;
      const startTime =
        prefill?.loginTime ||
        (startDate === effectiveTodayWib ? liveWib.timeStr : "09:00");

      if (prefill?.logoutDate) {
        reset({
          slotId: defaultSlotId,
          customerName: "",
          whatsappNumber: "",
          location: "",
          packageType: "custom",
          loginDate: startDate,
          loginTime: startTime,
          logoutDate: prefill.logoutDate,
          logoutTime: prefill.logoutTime || startTime,
          notes: "",
        });
      } else {
        const startUtc = parseWibToUtc(startDate, startTime);
        const endP = getWibParts(calculatePackageLogoutUtc(startUtc, "daily"));
        reset({
          slotId: defaultSlotId,
          customerName: "",
          whatsappNumber: "",
          location: "",
          packageType: "daily",
          loginDate: startDate,
          loginTime: startTime,
          logoutDate: endP.dateStr,
          logoutTime: endP.timeStr,
          notes: "",
        });
      }
    }
  }, [open, editingLog, prefill, eligibleAccounts, accounts, todayWib, reset]);

  const packageType = watch("packageType");
  const loginDate = watch("loginDate");
  const loginTime = watch("loginTime");
  const logoutDate = watch("logoutDate");
  const logoutTime = watch("logoutTime");
  const slotId = watch("slotId");

  // Muat status user secara live untuk mengunci user yang sedang terisi
  React.useEffect(() => {
    if (!open || !selectedAccountId) return;
    let cancelled = false;
    setLoadingSlots(true);
    fetchAccountSlotsStatus({
      accountId: selectedAccountId,
      loginDate,
      loginTime,
      logoutDate,
      logoutTime,
      excludeLogId: editingLog?.id,
    })
      .then((statuses) => {
        if (cancelled) return;
        setSlotStatuses(statuses);

        // Saat tambah pengguna baru, otomatis pilih user tersedia pertama jika belum ada atau sedang terisi
        if (!isEdit && statuses.length > 0) {
          const currentSlotId = getValues("slotId");
          const current = statuses.find((s) => s.slotId === currentSlotId);
          const isCurrentBlocked =
            current?.isCurrentlyOccupied || current?.isOverlappingRange;
          if (!current || isCurrentBlocked) {
            const firstFree = statuses.find(
              (s) => !s.isCurrentlyOccupied && !s.isOverlappingRange
            );
            setValue("slotId", firstFree?.slotId ?? "", {
              shouldValidate: Boolean(currentSlotId),
            });
          }
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingSlots(false);
      });

    return () => {
      cancelled = true;
    };
  }, [
    open,
    selectedAccountId,
    loginDate,
    loginTime,
    logoutDate,
    logoutTime,
    editingLog?.id,
    isEdit,
    getValues,
    setValue,
  ]);

  const applyPackageAutoEnd = React.useCallback(
    (pkg: PackageType, lDate: string, lTime: string) => {
      if (pkg === "custom") return;
      if (!isValidCalendarDate(lDate) || !isValidTime24(lTime)) return;
      const startUtc = parseWibToUtc(lDate, lTime);
      const endUtc = calculatePackageLogoutUtc(startUtc, pkg);
      const endP = getWibParts(endUtc);
      setValue("logoutDate", endP.dateStr, { shouldValidate: true });
      setValue("logoutTime", endP.timeStr, { shouldValidate: true });
      setManualLogoutEdited(false);
    },
    [setValue]
  );

  // Autofill saat paket atau login berubah (kecuali user sudah edit manual)
  React.useEffect(() => {
    if (!open || isEdit || manualLogoutEdited) return;
    if (packageType && packageType !== "custom" && loginDate && loginTime) {
      applyPackageAutoEnd(packageType, loginDate, loginTime);
    }
  }, [
    open,
    isEdit,
    manualLogoutEdited,
    packageType,
    loginDate,
    loginTime,
    applyPackageAutoEnd,
  ]);

  // Live conflict preview (dengan cancellation agar hasil cek slot lama tidak berkedip)
  React.useEffect(() => {
    if (
      !open ||
      loadingSlots ||
      !slotId ||
      !loginDate ||
      !loginTime ||
      !logoutDate ||
      !logoutTime
    ) {
      setConflictMsg(null);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      const res = await checkSlotConflictPreview({
        slotId,
        loginDate,
        loginTime,
        logoutDate,
        logoutTime,
        excludeLogId: editingLog?.id,
      });
      if (!cancelled) {
        setConflictMsg(res.conflict ? (res.message ?? "Bentrok jadwal") : null);
      }
    }, 250);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [
    open,
    loadingSlots,
    slotId,
    loginDate,
    loginTime,
    logoutDate,
    logoutTime,
    editingLog?.id,
  ]);

  const durationHours = React.useMemo(() => {
    if (
      !isValidCalendarDate(loginDate ?? "") ||
      !isValidTime24(loginTime ?? "") ||
      !isValidCalendarDate(logoutDate ?? "") ||
      !isValidTime24(logoutTime ?? "")
    ) {
      return null;
    }
    const start = parseWibToUtc(loginDate, loginTime);
    const end = parseWibToUtc(logoutDate, logoutTime);
    if (end.getTime() <= start.getTime()) return null;
    return computeDurationHours(start, end);
  }, [loginDate, loginTime, logoutDate, logoutTime]);

  const allSlotsBlocked =
    !isEdit &&
    slotStatuses.length > 0 &&
    slotStatuses.every(
      (s) => s.isCurrentlyOccupied || s.isOverlappingRange
    );

  const selectedSlotInfo = slotStatuses.find((s) => s.slotId === slotId);
  const selectedSlotBlocked =
    !isEdit &&
    Boolean(
      selectedSlotInfo?.isCurrentlyOccupied ||
        selectedSlotInfo?.isOverlappingRange
    );

  async function onSubmit(values: AccessLogFormValues) {
    setServerError(null);
    const res = isEdit
      ? await updateAccessLogAction(editingLog!.id, values)
      : await createAccessLogAction(values);

    if (!res.ok) {
      setServerError(res.message);
      return;
    }

    showToast(
      "success",
      isEdit
        ? "Jadwal akses berhasil diperbarui."
        : "Jadwal akses berhasil disimpan."
    );
    onClose();
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={isEdit ? "Edit Log Pengguna" : "Tambah Log Pengguna"}
      description="Pilih rentang tanggal dengan 2 kali klik pada kalender (WIB). User berstatus Terisi dikunci hingga jadwal selesai."
      maxWidthClass="max-w-2xl"
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        {serverError && (
          <div className="rounded-xl border border-[#FCA5A5] bg-[#FEE2E2] p-3 text-xs font-medium text-[#991B1B]">
            {serverError}
          </div>
        )}

        {conflictMsg && !serverError && (
          <div className="flex items-start gap-2 rounded-xl border border-[#FCA5A5] bg-[#FEE2E2] p-3 text-xs font-medium text-[#991B1B]">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{conflictMsg}</span>
          </div>
        )}

        {allSlotsBlocked && (
          <div className="flex items-start gap-2 rounded-xl border border-[#FDBA74] bg-[#FFF7ED] p-3 text-xs font-medium text-[#9A3412]">
            <Lock className="h-4 w-4 shrink-0 mt-0.5 text-[#F9531E]" />
            <span>
              Semua {activeSlots.length} user pada akun ini sedang berstatus{" "}
              <strong>Terisi</strong> (atau beririsan dengan jadwal yang
              dipilih). Pilih akun lain atau tunggu hingga user tersedia.
            </span>
          </div>
        )}

        {/* Akun & Pemilih 5 Slot dengan Status Terisi / Tersedia */}
        <div className="space-y-3">
          <div>
            <Label htmlFor="log-account">Akun Claude</Label>
            <Select
              id="log-account"
              value={selectedAccountId}
              onChange={(e) => {
                const nextId = e.target.value;
                setSelectedAccountId(nextId);
                setConflictMsg(null);
                setLoadingSlots(true);
                setValue("slotId", "", { shouldValidate: false });
              }}
            >
              {eligibleAccounts.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.name} ({acc.email})
                </option>
              ))}
            </Select>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <Label className="mb-0">
                Pilih User (User Terisi tidak dapat diinput kembali)
              </Label>
              {loadingSlots && (
                <span className="text-[11px] text-[#71717A]">
                  Memeriksa status user...
                </span>
              )}
            </div>
            <input type="hidden" {...register("slotId")} />
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
              {activeSlots.map((s) => {
                const st = slotStatuses.find((x) => x.slotId === s.id);
                const blocked =
                  !isEdit &&
                  Boolean(st?.isCurrentlyOccupied || st?.isOverlappingRange);
                const selected = slotId === s.id;
                return (
                  <button
                    key={s.id}
                    type="button"
                    disabled={blocked}
                    onClick={() =>
                      setValue("slotId", s.id, { shouldValidate: true })
                    }
                    title={
                      blocked && st?.occupiedBy
                        ? `Terisi oleh ${st.occupiedBy} hingga ${st.occupiedUntilWib}`
                        : `Pilih User ${s.slot_number}`
                    }
                    className={`rounded-xl border px-2.5 py-2 text-left text-xs transition-colors ${
                      blocked
                        ? "border-[#E4E4E7] bg-[#F4F4F5] text-[#A1A1AA] cursor-not-allowed"
                        : selected
                          ? "border-[#F9531E] bg-[#FFF7ED] text-[#9A3412] ring-1 ring-[#F9531E] cursor-pointer"
                          : "border-[#E4E4E7] bg-white text-[#18181B] hover:border-[#FDBA74] hover:bg-[#FFF7ED]/50 cursor-pointer"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1 font-bold">
                      <span>User {s.slot_number}</span>
                      {blocked && <Lock className="h-3 w-3 shrink-0" />}
                    </div>
                    <p
                      className={`mt-0.5 truncate text-[10px] font-semibold ${
                        blocked
                          ? "text-[#DC2626]"
                          : selected
                            ? "text-[#EA580C]"
                            : "text-[#16A34A]"
                      }`}
                    >
                      {blocked ? "Terisi" : "Tersedia"}
                    </p>
                    {blocked && st?.occupiedBy && (
                      <p className="truncate text-[9px] text-[#71717A]">
                        {st.occupiedBy}
                      </p>
                    )}
                  </button>
                );
              })}
            </div>
            {errors.slotId && (
              <p className="mt-1 text-xs text-rose-700">
                {errors.slotId.message}
              </p>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="log-name">Nama Pengguna</Label>
            <Input
              id="log-name"
              placeholder="Nama lengkap pengguna"
              {...register("customerName")}
            />
            {errors.customerName && (
              <p className="mt-1 text-xs text-rose-700">
                {errors.customerName.message}
              </p>
            )}
          </div>

          <div>
            <Label htmlFor="log-wa">Nomor WhatsApp</Label>
            <Input
              id="log-wa"
              type="text"
              placeholder="081234567890 atau +62812..."
              {...register("whatsappNumber")}
            />
            {errors.whatsappNumber && (
              <p className="mt-1 text-xs text-rose-700">
                {errors.whatsappNumber.message}
              </p>
            )}
          </div>

          <div>
            <Label htmlFor="log-location">Lokasi (Kota/Kabupaten)</Label>
            <Input
              id="log-location"
              placeholder="Contoh: Bandung"
              {...register("location")}
            />
            {errors.location && (
              <p className="mt-1 text-xs text-rose-700">
                {errors.location.message}
              </p>
            )}
          </div>

          <div>
            <Label htmlFor="log-pkg">Jenis Paket</Label>
            <Select
              id="log-pkg"
              {...register("packageType")}
              onChange={(e) => {
                const val = e.target.value as PackageType;
                setValue("packageType", val);
                setManualLogoutEdited(false);
                if (val !== "custom" && loginDate && loginTime) {
                  applyPackageAutoEnd(val, loginDate, loginTime);
                }
              }}
            >
              <option value="daily">Harian (24 jam)</option>
              <option value="weekly">Mingguan (7 hari / 168 jam)</option>
              <option value="monthly">Bulanan (30 hari / 720 jam)</option>
              <option value="custom">Custom (Pilih Rentang Kalender)</option>
            </Select>
          </div>
        </div>

        {/* Kalender 2-klik pilih rentang tanggal */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <Label className="mb-0 flex items-center gap-1.5">
              <CalendarDays className="h-3.5 w-3.5 text-[#F9531E]" />
              <span>Kalender Rentang Tanggal (Klik 2x: Awal → Akhir)</span>
            </Label>
            <button
              type="button"
              onClick={() => setShowCalendar((s) => !s)}
              className="text-xs font-medium text-[#EA580C] hover:underline cursor-pointer"
            >
              {showCalendar ? "Sembunyikan kalender" : "Tampilkan kalender"}
            </button>
          </div>

          {showCalendar && (
            <CalendarRangePicker
              startDate={loginDate ?? todayWib}
              endDate={logoutDate ?? todayWib}
              todayWib={todayWib}
              onRangeChange={(start, end) => {
                setValue("loginDate", start, { shouldValidate: true });
                setValue("logoutDate", end, { shouldValidate: true });
                setValue("packageType", "custom", { shouldValidate: true });
                setManualLogoutEdited(true);
              }}
            />
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="log-login-date">Tanggal Login (WIB)</Label>
            <Input
              id="log-login-date"
              type="date"
              highlight
              {...register("loginDate")}
            />
            {errors.loginDate && (
              <p className="mt-1 text-xs text-rose-700">
                {errors.loginDate.message}
              </p>
            )}
          </div>

          <div>
            <Label htmlFor="log-login-time">Jam Login (WIB, 24 jam)</Label>
            <Input
              id="log-login-time"
              type="time"
              highlight
              {...register("loginTime")}
            />
            {errors.loginTime && (
              <p className="mt-1 text-xs text-rose-700">
                {errors.loginTime.message}
              </p>
            )}
          </div>

          <div>
            <Label htmlFor="log-logout-date">Tanggal Logout (WIB)</Label>
            <Input
              id="log-logout-date"
              type="date"
              highlight
              {...register("logoutDate", {
                onChange: () => setManualLogoutEdited(true),
              })}
            />
            {errors.logoutDate && (
              <p className="mt-1 text-xs text-rose-700">
                {errors.logoutDate.message}
              </p>
            )}
          </div>

          <div>
            <Label htmlFor="log-logout-time">Jam Logout (WIB, 24 jam)</Label>
            <Input
              id="log-logout-time"
              type="time"
              highlight
              {...register("logoutTime", {
                onChange: () => setManualLogoutEdited(true),
              })}
            />
            {errors.logoutTime && (
              <p className="mt-1 text-xs text-rose-700">
                {errors.logoutTime.message}
              </p>
            )}
          </div>
        </div>

        {/* Ringkasan durasi & opsi hitung ulang */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E4E4E7] bg-[#FFF7ED]/60 px-3.5 py-2 text-xs">
          <div className="flex items-center gap-2">
            {durationHours !== null ? (
              <CheckCircle2 className="h-4 w-4 text-[#F9531E]" />
            ) : (
              <AlertTriangle className="h-4 w-4 text-amber-600" />
            )}
            <span>
              Durasi:{" "}
              <strong>
                {durationHours !== null ? `${durationHours} jam` : "Tidak valid"}
              </strong>
              {manualLogoutEdited && packageType !== "custom" && (
                <span className="ml-2 rounded-full bg-[#FFEDD5] px-2 py-0.5 text-[10px] font-semibold text-[#9A3412]">
                  Durasi disesuaikan manual
                </span>
              )}
            </span>
          </div>
          {manualLogoutEdited && packageType !== "custom" && (
            <button
              type="button"
              onClick={() =>
                loginDate &&
                loginTime &&
                applyPackageAutoEnd(packageType, loginDate, loginTime)
              }
              className="inline-flex items-center gap-1 font-semibold text-[#EA580C] hover:underline cursor-pointer"
            >
              <Calculator className="h-3.5 w-3.5" />
              Hitung ulang sesuai paket
            </button>
          )}
        </div>

        <div>
          <Label htmlFor="log-notes">Catatan (Opsional)</Label>
          <Textarea
            id="log-notes"
            rows={2}
            placeholder="Catatan tambahan (jangan tulis kredensial)..."
            {...register("notes")}
          />
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="outline" onClick={onClose}>
            Batal
          </Button>
          <Button
            type="submit"
            disabled={
              isSubmitting ||
              Boolean(conflictMsg) ||
              allSlotsBlocked ||
              selectedSlotBlocked
            }
          >
            {isSubmitting
              ? "Menyimpan..."
              : isEdit
                ? "Simpan Perubahan"
                : "Simpan Jadwal Akses"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
