"use server";

import { revalidatePath } from "next/cache";
import { getAuthContext } from "@/lib/auth/session";
import { mapDbError } from "@/lib/errors/map-db-error";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import type { MutationResult, Profile, UserRole } from "@/types/domain";

export async function updateMemberAction(input: {
  targetUserId: string;
  role: UserRole;
  isActive: boolean;
}): Promise<MutationResult<Profile>> {
  const ctx = await getAuthContext();
  if (ctx.status !== "ok") {
    return { ok: false, code: "UNAUTHENTICATED", message: "Sesi tidak valid." };
  }
  if (ctx.profile.role !== "owner") {
    return {
      ok: false,
      code: "FORBIDDEN",
      message: "Hanya Owner yang dapat mengelola anggota.",
    };
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    return {
      ok: false,
      code: "SERVER_ERROR",
      message: "Supabase belum dikonfigurasi.",
    };
  }

  const { data, error } = await supabase.rpc("owner_update_member", {
    p_target_user_id: input.targetUserId,
    p_role: input.role,
    p_is_active: input.isActive,
  });

  if (error) {
    const mapped = mapDbError(error);
    return { ok: false, code: mapped.code, message: mapped.message };
  }

  revalidatePath("/settings");
  return { ok: true, data: data as Profile };
}
