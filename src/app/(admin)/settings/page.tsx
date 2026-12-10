import { requireActiveMember } from "@/lib/auth/session";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { SettingsView } from "@/features/settings/settings-view";
import type { Profile } from "@/types/domain";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const supabase = await createServerSupabaseClient();

  const [{ profile, email }, mRes] = await Promise.all([
    requireActiveMember(),
    supabase
      ? supabase
          .from("profiles")
          .select("*")
          .order("created_at", { ascending: true })
      : Promise.resolve({ data: [] }),
  ]);

  const members =
    profile.role === "owner" ? ((mRes.data ?? []) as Profile[]) : [];

  return (
    <SettingsView
      currentProfile={profile}
      email={email}
      members={members}
    />
  );
}
