import type { SupabaseClient } from "@supabase/supabase-js";
import {
  DEFAULT_WA_TEMPLATE_BATCH,
  DEFAULT_WA_TEMPLATE_SINGLE,
  formatExpiredAccessWaMessage,
  getWhatsappGatewayStatus,
  resolveDefaultWaTarget,
  sendWhatsappMessage,
  type ExpiredAccessWaItem,
} from "@/lib/notifications/whatsapp-gateway";

export interface WaSettingsSnapshot {
  waEnabled: boolean;
  waTargetNumber: string;
  waTemplateSingle: string;
  waTemplateBatch: string;
  migrationReady: boolean;
  templatesMigrationReady: boolean;
}

export interface WaDispatchSummary {
  ok: boolean;
  checkedCount: number;
  pendingCount: number;
  sentCount: number;
  failedCount: number;
  skippedReason?: string;
  targetNumber: string;
  items: ExpiredAccessWaItem[];
  error?: string;
}

export async function readWaSettingsSnapshot(
  supabase: SupabaseClient
): Promise<WaSettingsSnapshot> {
  const fallbackTarget = resolveDefaultWaTarget();
  const { data, error } = await supabase
    .from("app_notification_settings")
    .select("*")
    .eq("id", "default")
    .maybeSingle();

  if (error) {
    return {
      waEnabled: true,
      waTargetNumber: fallbackTarget,
      waTemplateSingle: DEFAULT_WA_TEMPLATE_SINGLE,
      waTemplateBatch: DEFAULT_WA_TEMPLATE_BATCH,
      migrationReady: false,
      templatesMigrationReady: false,
    };
  }

  const rec = (data ?? {}) as Record<string, unknown>;
  const hasTemplateColumns =
    "wa_template_single" in rec || "wa_template_batch" in rec;

  return {
    waEnabled: typeof rec.wa_enabled === "boolean" ? rec.wa_enabled : true,
    waTargetNumber:
      typeof rec.wa_target_number === "string" && rec.wa_target_number
        ? rec.wa_target_number
        : fallbackTarget,
    waTemplateSingle:
      typeof rec.wa_template_single === "string" && rec.wa_template_single.trim()
        ? rec.wa_template_single
        : DEFAULT_WA_TEMPLATE_SINGLE,
    waTemplateBatch:
      typeof rec.wa_template_batch === "string" && rec.wa_template_batch.trim()
        ? rec.wa_template_batch
        : DEFAULT_WA_TEMPLATE_BATCH,
    migrationReady: true,
    templatesMigrationReady: hasTemplateColumns,
  };
}

export async function dispatchExpiredWhatsappNotifications(params: {
  supabase: SupabaseClient;
  useAdminWrite?: boolean;
  lookbackHours?: number;
  forceDryRun?: boolean;
}): Promise<WaDispatchSummary> {
  const now = new Date();
  const nowIso = now.toISOString();
  const lookbackHours = params.lookbackHours ?? 48;
  const lookbackIso = new Date(
    now.getTime() - lookbackHours * 3600 * 1000
  ).toISOString();

  const settings = await readWaSettingsSnapshot(params.supabase);
  const gateway = getWhatsappGatewayStatus();

  if (!settings.waEnabled) {
    return {
      ok: true,
      checkedCount: 0,
      pendingCount: 0,
      sentCount: 0,
      failedCount: 0,
      skippedReason: "Notifikasi WhatsApp dinonaktifkan di Pengaturan.",
      targetNumber: settings.waTargetNumber,
      items: [],
    };
  }

  const { data: logs, error: logsError } = await params.supabase
    .from("access_logs")
    .select(
      "id, customer_name, whatsapp_number, login_at, logout_at, notes, manual_logout_at, slot:account_slots(slot_number, account:accounts(name))"
    )
    .is("deleted_at", null)
    .lte("logout_at", nowIso)
    .gte("logout_at", lookbackIso)
    .order("logout_at", { ascending: true })
    .limit(50);

  if (logsError) {
    return {
      ok: false,
      checkedCount: 0,
      pendingCount: 0,
      sentCount: 0,
      failedCount: 0,
      targetNumber: settings.waTargetNumber,
      items: [],
      error: logsError.message,
    };
  }

  const expiredLogs: ExpiredAccessWaItem[] = [];
  for (const row of logs ?? []) {
    const isManualLogout = Boolean(
      (row as { manual_logout_at?: string | null }).manual_logout_at ||
        (typeof row.notes === "string" &&
          row.notes.includes("[Logout Manual:"))
    );
    if (isManualLogout) continue;

    const slotRel = Array.isArray(row.slot) ? row.slot[0] : row.slot;
    const accRel = slotRel
      ? Array.isArray(slotRel.account)
        ? slotRel.account[0]
        : slotRel.account
      : null;

    expiredLogs.push({
      id: String(row.id),
      customerName: String(row.customer_name),
      customerWhatsapp: String(row.whatsapp_number),
      accountName: accRel?.name ?? "Akun",
      slotNumber: slotRel?.slot_number ?? 1,
      loginAt: String(row.login_at),
      logoutAt: String(row.logout_at),
    });
  }

  if (expiredLogs.length === 0) {
    return {
      ok: true,
      checkedCount: 0,
      pendingCount: 0,
      sentCount: 0,
      failedCount: 0,
      targetNumber: settings.waTargetNumber,
      items: [],
    };
  }

  // Cek apakah log sudah pernah dikirim notifikasi WA pada jadwal logout yang sama
  const { data: existingDispatches, error: dispatchQueryError } =
    await params.supabase
      .from("wa_dispatch_logs")
      .select("access_log_id, scheduled_logout_at, status")
      .in(
        "access_log_id",
        expiredLogs.map((l) => l.id)
      );

  if (dispatchQueryError) {
    return {
      ok: false,
      checkedCount: expiredLogs.length,
      pendingCount: expiredLogs.length,
      sentCount: 0,
      failedCount: 0,
      targetNumber: settings.waTargetNumber,
      items: expiredLogs,
      error:
        "Tabel wa_dispatch_logs belum tersedia. Jalankan migrasi SQL 0006_whatsapp_notifications.sql di Supabase terlebih dahulu.",
    };
  }

  const sentSet = new Set(
    (existingDispatches ?? [])
      .filter((d) => d.status === "sent")
      .map(
        (d) =>
          `${d.access_log_id}::${new Date(d.scheduled_logout_at).toISOString()}`
      )
  );

  const pendingItems = expiredLogs.filter(
    (item) => !sentSet.has(`${item.id}::${new Date(item.logoutAt).toISOString()}`)
  );

  if (pendingItems.length === 0 || params.forceDryRun) {
    return {
      ok: true,
      checkedCount: expiredLogs.length,
      pendingCount: pendingItems.length,
      sentCount: 0,
      failedCount: 0,
      targetNumber: settings.waTargetNumber,
      items: pendingItems,
    };
  }

  if (!gateway.configured) {
    return {
      ok: false,
      checkedCount: expiredLogs.length,
      pendingCount: pendingItems.length,
      sentCount: 0,
      failedCount: 0,
      skippedReason:
        "WA Gateway belum dikonfigurasi di environment server (WHATSAPP_API_TOKEN / WHATSAPP_WEBHOOK_URL).",
      targetNumber: settings.waTargetNumber,
      items: pendingItems,
    };
  }

  const message = formatExpiredAccessWaMessage(pendingItems, now, {
    single: settings.waTemplateSingle,
    batch: settings.waTemplateBatch,
  });
  const sendRes = await sendWhatsappMessage({
    targetNumber: settings.waTargetNumber,
    message,
    metadata: { items: pendingItems },
  });

  const statusToRecord = sendRes.ok ? "sent" : "failed";
  const summaryToRecord = sendRes.ok ? sendRes.summary : sendRes.error;

  for (const item of pendingItems) {
    if (params.useAdminWrite) {
      await params.supabase.from("wa_dispatch_logs").upsert(
        {
          access_log_id: item.id,
          scheduled_logout_at: item.logoutAt,
          target_number: settings.waTargetNumber,
          provider: sendRes.provider,
          status: statusToRecord,
          response_summary: summaryToRecord,
          sent_at: nowIso,
        },
        { onConflict: "access_log_id,scheduled_logout_at" }
      );
    } else {
      await params.supabase.rpc("record_wa_dispatch_log", {
        p_access_log_id: item.id,
        p_scheduled_logout_at: item.logoutAt,
        p_target_number: settings.waTargetNumber,
        p_provider: sendRes.provider,
        p_status: statusToRecord,
        p_response_summary: summaryToRecord,
      });
    }
  }

  return {
    ok: sendRes.ok,
    checkedCount: expiredLogs.length,
    pendingCount: pendingItems.length,
    sentCount: sendRes.ok ? pendingItems.length : 0,
    failedCount: sendRes.ok ? 0 : pendingItems.length,
    targetNumber: settings.waTargetNumber,
    items: pendingItems,
    error: sendRes.ok ? undefined : sendRes.error,
  };
}
