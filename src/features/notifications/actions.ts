"use server";

import { revalidatePath } from "next/cache";
import { getAuthContext, getVerifiedUser } from "@/lib/auth/session";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { formatWibDateTime } from "@/lib/time/wib";
import { getWhatsappGatewayStatus } from "@/lib/notifications/whatsapp-gateway";
import { dispatchExpiredWhatsappNotifications } from "@/features/notifications/wa-dispatcher";
import type { AppNotification, NotificationType } from "@/types/domain";

/**
 * Ambil daftar notifikasi terbaru secara cepat (tanpa blocking upsert saat pindah tab).
 */
export async function fetchNotificationsFast(): Promise<AppNotification[]> {
  const verified = await getVerifiedUser();
  if (!verified) return [];

  const supabase = await createServerSupabaseClient();
  if (!supabase) return [];

  const { data } = await supabase
    .from("notifications")
    .select("*")
    .eq("user_id", verified.userId)
    .order("created_at", { ascending: false })
    .limit(15);

  return (data ?? []) as AppNotification[];
}

/**
 * Sinkronkan notifikasi in-app di background setelah render client.
 */
export async function syncAndFetchNotifications(): Promise<AppNotification[]> {
  const ctx = await getAuthContext();
  if (ctx.status !== "ok") return [];

  const supabase = await createServerSupabaseClient();
  if (!supabase) return [];

  const now = new Date();
  const in24h = new Date(now.getTime() + 24 * 3600 * 1000).toISOString();
  const past48h = new Date(now.getTime() - 48 * 3600 * 1000).toISOString();

  const { data: logs } = await supabase
    .from("access_logs")
    .select(
      "*, slot:account_slots(slot_number, account:accounts(name))"
    )
    .is("deleted_at", null)
    .lte("login_at", now.toISOString())
    .gte("logout_at", past48h)
    .lte("logout_at", in24h)
    .limit(50);

  if (logs && logs.length > 0) {
    const candidates: Array<{
      user_id: string;
      access_log_id: string;
      scheduled_logout_at: string;
      notification_type: NotificationType;
      title: string;
      message: string;
    }> = [];

    for (const row of logs) {
      const logoutMs = new Date(row.logout_at).getTime();
      const diffHours = (logoutMs - now.getTime()) / 3600000;
      const slotRel = Array.isArray(row.slot) ? row.slot[0] : row.slot;
      const accRel = slotRel
        ? Array.isArray(slotRel.account)
          ? slotRel.account[0]
          : slotRel.account
        : null;
      const slotNum = slotRel?.slot_number ?? "?";
      const accName = accRel?.name ?? "Akun";

      let type: NotificationType | null = null;
      let title = "";
      const isManualLogout = Boolean(
        (row as { manual_logout_at?: string | null }).manual_logout_at ||
          (typeof row.notes === "string" && row.notes.includes("[Logout Manual:"))
      );
      if (diffHours <= 0) {
        if (!isManualLogout) {
          type = "expired";
          title = "Masa akses jadwal berakhir";
        }
      } else if (diffHours <= 1) {
        type = "1h";
        title = "Jadwal berakhir dalam 1 jam";
      } else if (diffHours <= 6) {
        type = "6h";
        title = "Jadwal berakhir dalam 6 jam";
      } else if (diffHours <= 24) {
        type = "24h";
        title = "Jadwal berakhir dalam 24 jam";
      }

      if (type) {
        candidates.push({
          user_id: ctx.profile.id,
          access_log_id: row.id,
          scheduled_logout_at: row.logout_at,
          notification_type: type,
          title,
          message: `${row.customer_name} (${accName} User ${slotNum}) — ${formatWibDateTime(row.logout_at)}`,
        });
      }
    }

    if (candidates.length > 0) {
      await supabase
        .from("notifications")
        .upsert(candidates, {
          onConflict:
            "user_id,access_log_id,scheduled_logout_at,notification_type",
          ignoreDuplicates: true,
        });
    }
  }

  if (getWhatsappGatewayStatus().configured) {
    try {
      await dispatchExpiredWhatsappNotifications({
        supabase,
        useAdminWrite: false,
      });
    } catch {
      // Non-fatal: notifikasi in-app tetap berjalan
    }
  }

  return fetchNotificationsFast();
}

export async function markNotificationRead(id: string) {
  const ctx = await getAuthContext();
  if (ctx.status !== "ok") return;
  const supabase = await createServerSupabaseClient();
  if (!supabase) return;

  await supabase
    .from("notifications")
    .update({ is_read: true })
    .eq("id", id)
    .eq("user_id", ctx.profile.id);

  revalidatePath("/", "layout");
}

export async function markAllNotificationsRead() {
  const ctx = await getAuthContext();
  if (ctx.status !== "ok") return;
  const supabase = await createServerSupabaseClient();
  if (!supabase) return;

  await supabase
    .from("notifications")
    .update({ is_read: true })
    .eq("user_id", ctx.profile.id)
    .eq("is_read", false);

  revalidatePath("/", "layout");
}
