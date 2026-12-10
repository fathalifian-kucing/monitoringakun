import { createClient } from "@supabase/supabase-js";
import { getSupabaseEnv } from "./config";

/**
 * Server-only Supabase admin client (bypass RLS) untuk endpoint cron background.
 * Mengembalikan null bila SUPABASE_SERVICE_ROLE_KEY belum diatur.
 */
export function createAdminSupabaseClient() {
  const { url, configured } = getSupabaseEnv();
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ?? "";
  if (!configured || !serviceRoleKey) {
    return null;
  }

  return createClient(url, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}
