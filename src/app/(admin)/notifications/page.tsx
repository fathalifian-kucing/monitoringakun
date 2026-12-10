import { requireActiveMember } from "@/lib/auth/session";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getWhatsappGatewayStatus } from "@/lib/notifications/whatsapp-gateway";
import { readWaSettingsSnapshot } from "@/features/notifications/wa-dispatcher";
import {
  NotificationSettingsView,
  type WaDispatchLogItem,
} from "@/features/notifications/notification-settings-view";

export const dynamic = "force-dynamic";

export default async function NotificationsPage() {
  const supabase = await createServerSupabaseClient();
  const nowIso = new Date().toISOString();

  const [{ profile }, waSettings, waLogsRes] = await Promise.all([
    requireActiveMember(),
    supabase
      ? readWaSettingsSnapshot(supabase)
      : Promise.resolve({
          waEnabled: true,
          waTargetNumber: "+6281389198792",
          waTemplateSingle: "",
          waTemplateBatch: "",
          migrationReady: false,
          templatesMigrationReady: false,
        }),
    supabase
      ? supabase
          .from("wa_dispatch_logs")
          .select("id, target_number, provider, status, response_summary, sent_at")
          .order("sent_at", { ascending: false })
          .limit(15)
      : Promise.resolve({ data: [], error: null }),
  ]);

  const waDispatchLogs = (
    waLogsRes && "error" in waLogsRes && waLogsRes.error
      ? []
      : (waLogsRes.data ?? [])
  ) as WaDispatchLogItem[];

  return (
    <NotificationSettingsView
      currentProfile={profile}
      waSettings={waSettings}
      waGatewayStatus={getWhatsappGatewayStatus()}
      waDispatchLogs={waDispatchLogs}
      nowIso={nowIso}
    />
  );
}
