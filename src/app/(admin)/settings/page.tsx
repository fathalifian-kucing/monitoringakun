import { requireActiveMember } from "@/lib/auth/session";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { SettingsView } from "@/features/settings/settings-view";
import type { AuditLog, Profile } from "@/types/domain";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const supabase = await createServerSupabaseClient();

  const [{ profile, email }, mRes, aRes] = await Promise.all([
    requireActiveMember(),
    supabase
      ? supabase.from("profiles").select("*").order("created_at", { ascending: true })
      : Promise.resolve({ data: [] }),
    supabase
      ? supabase
          .from("audit_logs")
          .select("*")
          .order("created_at", { ascending: false })
          .limit(50)
      : Promise.resolve({ data: [] }),
  ]);

  const members =
    profile.role === "owner" ? ((mRes.data ?? []) as Profile[]) : [];
  const auditLogs =
    profile.role === "owner" ? ((aRes.data ?? []) as AuditLog[]) : [];

  return (
    <SettingsView
      currentProfile={profile}
      email={email}
      members={members}
      auditLogs={auditLogs}
    />
  );
}
