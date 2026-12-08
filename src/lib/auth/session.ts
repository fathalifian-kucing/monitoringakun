import { cache } from "react";
import { redirect } from "next/navigation";
import { getSupabaseEnv } from "@/lib/supabase/config";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import type { Profile } from "@/types/domain";

export type AuthContext =
  | { status: "unconfigured" }
  | { status: "unauthenticated" }
  | {
      status: "inactive_member";
      email: string;
      userId: string;
      reason: "no_profile" | "inactive" | "query_error";
      errorDetail?: string;
    }
  | { status: "ok"; profile: Profile; email: string };

/**
 * Cached per-request menggunakan React.cache() agar layout, page, dan server actions
 * tidak mengulang query auth.getUser() & profiles berkali-kali dalam satu navigasi.
 */
export const getAuthContext = cache(async (): Promise<AuthContext> => {
  const { configured } = getSupabaseEnv();
  if (!configured) {
    return { status: "unconfigured" };
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) return { status: "unconfigured" };

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { status: "unauthenticated" };
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .maybeSingle();

  if (profileError) {
    console.warn(
      "[auth] profiles lookup warning:",
      profileError.code,
      profileError.message
    );
    return {
      status: "inactive_member",
      email: user.email ?? "",
      userId: user.id,
      reason: "query_error",
      errorDetail: `${profileError.code ?? "ERR"}: ${profileError.message}`,
    };
  }

  if (!profile) {
    return {
      status: "inactive_member",
      email: user.email ?? "",
      userId: user.id,
      reason: "no_profile",
    };
  }

  if (!profile.is_active) {
    return {
      status: "inactive_member",
      email: user.email ?? "",
      userId: user.id,
      reason: "inactive",
    };
  }

  return {
    status: "ok",
    profile: profile as Profile,
    email: user.email ?? "",
  };
});

export async function requireActiveMember(): Promise<{
  profile: Profile;
  email: string;
}> {
  const ctx = await getAuthContext();
  if (ctx.status === "unauthenticated") {
    redirect("/login");
  }
  if (ctx.status === "unconfigured") {
    redirect("/login?setup=1");
  }
  if (ctx.status === "inactive_member") {
    redirect("/login?unauthorized=1");
  }
  return { profile: ctx.profile, email: ctx.email };
}
