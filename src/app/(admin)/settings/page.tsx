import { requireActiveMember } from "@/lib/auth/session";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { SettingsView } from "@/features/settings/settings-view";
import type { AuditLog, Profile } from "@/types/domain";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const { profile, email } = await requireActiveMember();
  const supabase = await createServerSupabaseClient();

  let members: Profile[] = [];
  let auditLogs: AuditLog[] = [];

  if (supabase && profile.role === "owner") {
    const [mRes, aRes] = await Promise.all([
      supabase.from("profiles").select("*").order("created_at", { ascending: true }),
      supabase
        .from("audit_logs")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(50),
    ]);
    members = (mRes.data ?? []) as Profile[];
    auditLogs = (aRes.data ?? []) as AuditLog[];
  }

  return (
    <SettingsView
      currentProfile={profile}
      email={email}
      members={members}
      auditLogs={auditLogs}
    />
  );
}
