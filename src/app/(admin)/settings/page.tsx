import { requireActiveMember } from "@/lib/auth/session";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getWhatsappGatewayStatus } from "@/lib/notifications/whatsapp-gateway";
import { readWaSettingsSnapshot } from "@/features/notifications/wa-dispatcher";
import { SettingsView } from "@/features/settings/settings-view";
import type { AuditLog, Profile } from "@/types/domain";

export const dynamic = "force-dynamic";

export interface WaDispatchLogRow {
  id: string;
  target_number: string;
  provider: string;
  status: string;
  response_summary: string | null;
  sent_at: string;
}

export default async function SettingsPage() {
  const supabase = await createServerSupabaseClient();

  const [{ profile, email }, mRes, aRes, waSettings, waLogsRes] =
    await Promise.all([
      requireActiveMember(),
      supabase
        ? supabase
            .from("profiles")
            .select("*")
            .order("created_at", { ascending: true })
        : Promise.resolve({ data: [] }),
      supabase
        ? supabase
            .from("audit_logs")
            .select("*")
            .order("created_at", { ascending: false })
            .limit(50)
        : Promise.resolve({ data: [] }),
      supabase
        ? readWaSettingsSnapshot(supabase)
        : Promise.resolve({
            waEnabled: true,
            waTargetNumber: "+6281389198792",
            migrationReady: false,
          }),
      supabase
        ? supabase
            .from("wa_dispatch_logs")
            .select("id, target_number, provider, status, response_summary, sent_at")
            .order("sent_at", { ascending: false })
            .limit(10)
        : Promise.resolve({ data: [], error: null }),
    ]);

  const members =
    profile.role === "owner" ? ((mRes.data ?? []) as Profile[]) : [];
  const auditLogs =
    profile.role === "owner" ? ((aRes.data ?? []) as AuditLog[]) : [];
  const waDispatchLogs = (
    waLogsRes && "error" in waLogsRes && waLogsRes.error ? [] : (waLogsRes.data ?? [])
  ) as WaDispatchLogRow[];
  const waGatewayStatus = getWhatsappGatewayStatus();

  return (
    <SettingsView
      currentProfile={profile}
      email={email}
      members={members}
      auditLogs={auditLogs}
      waSettings={waSettings}
      waGatewayStatus={waGatewayStatus}
      waDispatchLogs={waDispatchLogs}
    />
  );
}
