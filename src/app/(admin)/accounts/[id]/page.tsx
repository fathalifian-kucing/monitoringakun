import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertTriangle, ArrowLeft, ExternalLink, CalendarDays } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  AccessStatusBadge,
  AccountStatusBadge,
} from "@/components/shared/status-badge";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import {
  computeAccessStatus,
  evaluateAccountStatus,
  formatCountdownMs,
  formatDateStrShort,
  formatWibDateTime,
} from "@/lib/time/wib";
import { formatWaLink } from "@/lib/validation/whatsapp";
import type { AccessLog, Account, AccountSlot } from "@/types/domain";

export const dynamic = "force-dynamic";

export default async function AccountDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const supabase = await createServerSupabaseClient();
  if (!supabase) notFound();

  const { data: accountData } = await supabase
    .from("accounts")
    .select("*, slots:account_slots(*)")
    .eq("id", id)
    .maybeSingle();

  if (!accountData) notFound();

  const account = accountData as Account & { slots: AccountSlot[] };
  const slots = [...(account.slots ?? [])]
    .filter((s) => s.slot_number <= (account.slot_capacity ?? 5))
    .sort((a, b) => a.slot_number - b.slot_number);
  const slotIds = slots.map((s) => s.id);

  const { data: logsData } =
    slotIds.length > 0
      ? await supabase
          .from("access_logs")
          .select("*")
          .in("slot_id", slotIds)
          .is("deleted_at", null)
          .order("login_at", { ascending: true })
      : { data: [] };

  const logs = (logsData ?? []) as AccessLog[];
  const now = new Date();
  const { effectiveStatus, isExpiredByDate, isEligibleForNewLog } =
    evaluateAccountStatus(account, now);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            href="/accounts"
            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[#E4E4E7] bg-white px-3.5 text-sm font-medium text-[#18181B] hover:border-[#FDBA74] hover:bg-[#FFF7ED]"
          >
            <ArrowLeft className="h-4 w-4" />
            Kembali
          </Link>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-[#18181B]">
              {account.name}
            </h1>
            <p className="text-sm text-[#71717A]">
              {account.email} • Paket {account.plan}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <AccountStatusBadge status={effectiveStatus} />
          <Link
            href={`/calendar?account=${account.id}`}
            className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[#F9531E] px-4 text-sm font-medium text-white hover:bg-[#EA430F]"
          >
            <CalendarDays className="h-4 w-4" />
            Buka di Kalender
          </Link>
        </div>
      </div>

      {/* Peringatan operasional wajib */}
      <div className="flex items-start gap-2.5 rounded-xl border border-[#FDBA74] bg-[#FFD39E]/40 p-4 text-sm text-[#7C2D12]">
        <AlertTriangle className="h-5 w-5 shrink-0 mt-0.5" />
        <div>
          <p className="font-semibold">
            Pastikan akses sebelumnya telah dicabut sebelum memberikan akses
            berikutnya.
          </p>
          <p className="mt-0.5 text-xs">
            Ketersediaan user di bawah ini hanya berdasarkan jadwal yang dicatat
            admin, bukan status sesi Claude secara langsung.
          </p>
        </div>
      </div>

      {!isEligibleForNewLog && (
        <div className="rounded-xl border border-[#FCA5A5] bg-[#F9C9C9] p-4 text-sm text-[#7F1D1D]">
          <strong>Alokasi baru dinonaktifkan:</strong> Akun berstatus{" "}
          <strong>{effectiveStatus}</strong>
          {isExpiredByDate ? " (masa langganan telah berakhir)." : "."}
        </div>
      )}

      {/* Metadata akun */}
      <Card>
        <CardHeader>
          <CardTitle>Informasi Akun</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-4 text-sm">
          <div>
            <p className="text-xs text-slate-500">Tanggal Aktivasi</p>
            <p className="font-semibold">
              {formatDateStrShort(account.activation_date)}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Akhir Langganan (WIB)</p>
            <p className="font-semibold">
              {formatDateStrShort(account.expiration_date)} (23:59 WIB)
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Kapasitas User</p>
            <p className="font-semibold">{account.slot_capacity ?? slots.length} User</p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Catatan</p>
            <p className="text-slate-700">{account.notes || "—"}</p>
          </div>
        </CardContent>
      </Card>

      {/* 5 Kartu Slot */}
      <div>
        <h2 className="mb-3 text-lg font-bold text-[#18181B]">
          Status {account.slot_capacity ?? slots.length} User (Berdasarkan Jadwal)
        </h2>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {slots.map((slot) => {
            const slotLogs = logs.filter((l) => l.slot_id === slot.id);
            const activeLog = slotLogs.find((l) => {
              const s = new Date(l.login_at).getTime();
              const e = new Date(l.logout_at).getTime();
              return s <= now.getTime() && now.getTime() < e;
            });
            const nextLog = slotLogs.find(
              (l) => new Date(l.login_at).getTime() > now.getTime()
            );

            return (
              <Card key={slot.id} className="flex flex-col justify-between">
                <CardHeader className="flex flex-row items-center justify-between py-3">
                  <CardTitle>User {slot.slot_number}</CardTitle>
                  {activeLog ? (
                    <AccessStatusBadge
                      status={computeAccessStatus(
                        now,
                        activeLog.login_at,
                        activeLog.logout_at
                      )}
                    />
                  ) : (
                    <span className="rounded-full border border-[#E4E4E7] bg-[#F4F4F5] px-2.5 py-0.5 text-xs font-medium text-[#52525B]">
                      Tersedia berdasarkan jadwal
                    </span>
                  )}
                </CardHeader>
                <CardContent className="space-y-3 text-sm">
                  {activeLog ? (
                    <div className="space-y-1.5">
                      <p className="font-semibold text-[#18181B]">
                        {activeLog.customer_name}
                      </p>
                      <p className="text-xs text-[#71717A]">
                        Lokasi: {activeLog.location}
                      </p>
                      <div className="flex items-center gap-2 text-xs">
                        <span>WA: {activeLog.whatsapp_number}</span>
                        <a
                          href={formatWaLink(activeLog.whatsapp_number)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-medium text-[#EA580C] hover:underline"
                        >
                          Chat <ExternalLink className="h-3 w-3" />
                        </a>
                      </div>
                      <div className="rounded-xl bg-[#FFF7ED] border border-[#FED7AA] p-2.5 text-xs space-y-1">
                        <p>
                          <span className="text-[#71717A]">Login:</span>{" "}
                          {formatWibDateTime(activeLog.login_at)}
                        </p>
                        <p>
                          <span className="text-[#71717A]">Logout:</span>{" "}
                          {formatWibDateTime(activeLog.logout_at)}
                        </p>
                        <p className="font-semibold text-[#EA580C]">
                          Sisa waktu:{" "}
                          {formatCountdownMs(
                            new Date(activeLog.logout_at).getTime() -
                              now.getTime()
                          )}
                        </p>
                      </div>
                    </div>
                  ) : (
                    <p className="text-xs text-[#71717A]">
                      Tidak ada pengguna aktif pada jam ini.
                    </p>
                  )}

                  {nextLog && (
                    <div className="border-t border-[#E4E4E7] pt-2 text-xs text-[#71717A]">
                      <p className="font-semibold text-[#18181B]">
                        Jadwal Berikutnya:
                      </p>
                      <p>
                        {nextLog.customer_name} —{" "}
                        {formatWibDateTime(nextLog.login_at)}
                      </p>
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      </div>
    </div>
  );
}
