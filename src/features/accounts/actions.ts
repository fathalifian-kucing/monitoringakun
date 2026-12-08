"use server";

import { revalidatePath } from "next/cache";
import { getAuthContext, getVerifiedUser } from "@/lib/auth/session";
import { mapDbError } from "@/lib/errors/map-db-error";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { accountSchema, type AccountFormValues } from "@/lib/validation/schemas";
import type { Account, AccountSlot, MutationResult } from "@/types/domain";

export interface AccountWithSlots extends Account {
  slots: AccountSlot[];
}

export async function fetchAccountsWithSlots(options?: {
  includeArchived?: boolean;
}): Promise<AccountWithSlots[]> {
  const verified = await getVerifiedUser();
  if (!verified) return [];

  const supabase = await createServerSupabaseClient();
  if (!supabase) return [];

  let query = supabase
    .from("accounts")
    .select("*, slots:account_slots(*)")
    .order("expiration_date", { ascending: true });

  if (!options?.includeArchived) {
    query = query.is("archived_at", null);
  }

  const { data } = await query;
  if (!data) return [];

  return data.map((row) => {
    const acc = row as Account;
    return {
      ...acc,
      slots: ((row.slots as AccountSlot[]) ?? [])
        .filter((s) => s.slot_number <= acc.slot_capacity)
        .sort((a, b) => a.slot_number - b.slot_number),
    };
  });
}

export async function createAccountAction(
  input: AccountFormValues
): Promise<MutationResult<Account>> {
  const ctx = await getAuthContext();
  if (ctx.status !== "ok") {
    return {
      ok: false,
      code: "UNAUTHENTICATED",
      message: "Sesi tidak valid. Silakan login kembali.",
    };
  }

  const parsed = accountSchema.safeParse(input);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0] ?? "form");
      fieldErrors[key] = issue.message;
    }
    return {
      ok: false,
      code: "VALIDATION",
      message: "Periksa kembali data akun yang diisi.",
      fieldErrors,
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

  const { data, error } = await supabase.rpc("create_account_with_slots", {
    p_name: parsed.data.name,
    p_email: parsed.data.email,
    p_plan: parsed.data.plan,
    p_activation_date: parsed.data.activationDate,
    p_expiration_date: parsed.data.expirationDate,
    p_status: parsed.data.status,
    p_notes: parsed.data.notes || null,
    p_slot_capacity: parsed.data.slotCapacity,
  });

  if (error) {
    const mapped = mapDbError(error);
    return { ok: false, code: mapped.code, message: mapped.message };
  }

  revalidatePath("/accounts");
  revalidatePath("/dashboard");
  revalidatePath("/calendar");
  revalidatePath("/users");

  return { ok: true, data: data as Account };
}

export async function updateAccountAction(
  accountId: string,
  input: AccountFormValues,
  expectedUpdatedAt?: string
): Promise<MutationResult<Account>> {
  const ctx = await getAuthContext();
  if (ctx.status !== "ok") {
    return {
      ok: false,
      code: "UNAUTHENTICATED",
      message: "Sesi tidak valid.",
    };
  }

  const parsed = accountSchema.safeParse(input);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0] ?? "form");
      fieldErrors[key] = issue.message;
    }
    return {
      ok: false,
      code: "VALIDATION",
      message: "Periksa kembali data akun.",
      fieldErrors,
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

  const { data, error } = await supabase.rpc("update_account_safe", {
    p_account_id: accountId,
    p_name: parsed.data.name,
    p_email: parsed.data.email,
    p_plan: parsed.data.plan,
    p_activation_date: parsed.data.activationDate,
    p_expiration_date: parsed.data.expirationDate,
    p_status: parsed.data.status,
    p_notes: parsed.data.notes || null,
    p_expected_updated_at: expectedUpdatedAt ?? null,
    p_slot_capacity: parsed.data.slotCapacity,
  });

  if (error) {
    const mapped = mapDbError(error);
    return { ok: false, code: mapped.code, message: mapped.message };
  }

  revalidatePath("/accounts");
  revalidatePath(`/accounts/${accountId}`);
  revalidatePath("/dashboard");
  revalidatePath("/calendar");
  revalidatePath("/users");

  return { ok: true, data: data as Account };
}

export async function archiveAccountAction(
  accountId: string
): Promise<MutationResult<Account>> {
  const ctx = await getAuthContext();
  if (ctx.status !== "ok") {
    return {
      ok: false,
      code: "UNAUTHENTICATED",
      message: "Sesi tidak valid.",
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

  const { data, error } = await supabase.rpc("archive_account_safe", {
    p_account_id: accountId,
  });

  if (error) {
    const mapped = mapDbError(error);
    return { ok: false, code: mapped.code, message: mapped.message };
  }

  revalidatePath("/accounts");
  revalidatePath("/dashboard");
  revalidatePath("/calendar");
  revalidatePath("/reports");

  return { ok: true, data: data as Account };
}
