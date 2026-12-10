"use server";

import { revalidatePath } from "next/cache";
import { getAuthContext } from "@/lib/auth/session";
import { mapDbError } from "@/lib/errors/map-db-error";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { sendWhatsappMessage } from "@/lib/notifications/whatsapp-gateway";
import { normalizeWhatsappNumber } from "@/lib/validation/whatsapp";
import {
  dispatchExpiredWhatsappNotifications,
  type WaDispatchSummary,
} from "@/features/notifications/wa-dispatcher";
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

export async function updateWaSettingsAction(input: {
  waEnabled: boolean;
  waTargetNumber: string;
  waTemplateSingle?: string;
  waTemplateBatch?: string;
}): Promise<
  MutationResult<{
    wa_enabled: boolean;
    wa_target_number: string;
    wa_template_single?: string | null;
    wa_template_batch?: string | null;
  }>
> {
  const ctx = await getAuthContext();
  if (ctx.status !== "ok") {
    return { ok: false, code: "UNAUTHENTICATED", message: "Sesi tidak valid." };
  }
  if (ctx.profile.role !== "owner") {
    return {
      ok: false,
      code: "FORBIDDEN",
      message: "Hanya Owner yang dapat mengubah pengaturan WhatsApp.",
    };
  }

  const wa = normalizeWhatsappNumber(input.waTargetNumber);
  if (!wa.ok) {
    return {
      ok: false,
      code: "VALIDATION",
      message: wa.message,
      fieldErrors: { waTargetNumber: wa.message },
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

  const hasTemplates =
    input.waTemplateSingle !== undefined || input.waTemplateBatch !== undefined;

  if (hasTemplates) {
    const { data, error } = await supabase.rpc(
      "owner_update_wa_notifications",
      {
        p_wa_enabled: input.waEnabled,
        p_wa_target_number: wa.value,
        p_wa_template_single: input.waTemplateSingle ?? null,
        p_wa_template_batch: input.waTemplateBatch ?? null,
      }
    );

    if (!error) {
      revalidatePath("/settings");
      revalidatePath("/notifications");
      return {
        ok: true,
        data: data as {
          wa_enabled: boolean;
          wa_target_number: string;
          wa_template_single?: string | null;
          wa_template_batch?: string | null;
        },
      };
    }

    if (
      error.code === "PGRST202" ||
      error.code === "42883" ||
      error.message?.includes("owner_update_wa_notifications")
    ) {
      return {
        ok: false,
        code: "SERVER_ERROR",
        message:
          "Migrasi SQL 0007_wa_message_templates.sql belum dijalankan di Supabase.",
      };
    }
    const mapped = mapDbError(error);
    return { ok: false, code: mapped.code, message: mapped.message };
  }

  const { data, error } = await supabase.rpc("owner_update_wa_settings", {
    p_wa_enabled: input.waEnabled,
    p_wa_target_number: wa.value,
  });

  if (error) {
    if (
      error.code === "PGRST202" ||
      error.code === "42883" ||
      error.message?.includes("owner_update_wa_settings")
    ) {
      return {
        ok: false,
        code: "SERVER_ERROR",
        message:
          "Migrasi SQL 0006_whatsapp_notifications.sql belum dijalankan di Supabase.",
      };
    }
    const mapped = mapDbError(error);
    return { ok: false, code: mapped.code, message: mapped.message };
  }

  revalidatePath("/settings");
  revalidatePath("/notifications");
  return {
    ok: true,
    data: data as { wa_enabled: boolean; wa_target_number: string },
  };
}

export async function sendTestWaAction(input: {
  targetNumber: string;
  customMessage?: string;
}): Promise<MutationResult<{ provider: string; summary: string }>> {
  const ctx = await getAuthContext();
  if (ctx.status !== "ok") {
    return { ok: false, code: "UNAUTHENTICATED", message: "Sesi tidak valid." };
  }

  const wa = normalizeWhatsappNumber(input.targetNumber);
  if (!wa.ok) {
    return {
      ok: false,
      code: "VALIDATION",
      message: wa.message,
    };
  }

  const message =
    input.customMessage?.trim() ||
    "*[Tes Notifikasi — Monitoring Akun Claude]*\nNotifikasi WhatsApp otomatis untuk jadwal logout telah terhubung ke nomor ini.";

  const res = await sendWhatsappMessage({
    targetNumber: wa.value,
    message,
    metadata: { test: true },
  });

  if (!res.ok) {
    return {
      ok: false,
      code: "SERVER_ERROR",
      message: res.error,
    };
  }

  return {
    ok: true,
    data: { provider: res.provider, summary: res.summary },
  };
}

export async function triggerCheckExpiredWaAction(): Promise<
  MutationResult<WaDispatchSummary>
> {
  const ctx = await getAuthContext();
  if (ctx.status !== "ok") {
    return { ok: false, code: "UNAUTHENTICATED", message: "Sesi tidak valid." };
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    return {
      ok: false,
      code: "SERVER_ERROR",
      message: "Supabase belum dikonfigurasi.",
    };
  }

  const summary = await dispatchExpiredWhatsappNotifications({
    supabase,
    useAdminWrite: false,
  });

  revalidatePath("/settings");
  revalidatePath("/notifications");
  return { ok: true, data: summary };
}
