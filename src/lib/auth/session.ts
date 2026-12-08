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
 * Verifikasi klaim JWT sesi per-request tanpa memblokir query read-only oleh lookup profiles.
 */
export const getVerifiedUser = cache(
  async (): Promise<{ userId: string; email: string } | null> => {
    const { configured } = getSupabaseEnv();
    if (!configured) return null;

    const supabase = await createServerSupabaseClient();
    if (!supabase) return null;

    const { data: claimsData } = await supabase.auth.getClaims();
    if (claimsData?.claims?.sub) {
      return {
        userId: claimsData.claims.sub,
        email:
          typeof claimsData.claims.email === "string"
            ? claimsData.claims.email
            : "",
      };
    }

    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return null;

    return { userId: user.id, email: user.email ?? "" };
  }
);

/**
 * Cached per-request menggunakan React.cache() agar layout, page, dan server actions
 * tidak mengulang query verifikasi & profiles berkali-kali dalam satu navigasi.
 */
export const getAuthContext = cache(async (): Promise<AuthContext> => {
  const { configured } = getSupabaseEnv();
  if (!configured) {
    return { status: "unconfigured" };
  }

  const verified = await getVerifiedUser();
  if (!verified) {
    return { status: "unauthenticated" };
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) return { status: "unconfigured" };

  const { userId, email: userEmail } = verified;

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", userId)
    .maybeSingle();

  if (profileError) {
    console.warn(
      "[auth] profiles lookup warning:",
      profileError.code,
      profileError.message
    );
    return {
      status: "inactive_member",
      email: userEmail,
      userId,
      reason: "query_error",
      errorDetail: `${profileError.code ?? "ERR"}: ${profileError.message}`,
    };
  }

  if (!profile) {
    return {
      status: "inactive_member",
      email: userEmail,
      userId,
      reason: "no_profile",
    };
  }

  if (!profile.is_active) {
    return {
      status: "inactive_member",
      email: userEmail,
      userId,
      reason: "inactive",
    };
  }

  return {
    status: "ok",
    profile: profile as Profile,
    email: userEmail,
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
