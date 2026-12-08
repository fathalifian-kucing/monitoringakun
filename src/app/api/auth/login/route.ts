import { NextRequest, NextResponse } from "next/server";
import { getSupabaseEnv } from "@/lib/supabase/config";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import {
  loginSchema,
  resolveInternalAuthEmail,
} from "@/lib/validation/schemas";

export async function POST(request: NextRequest) {
  const { configured } = getSupabaseEnv();
  if (!configured) {
    return NextResponse.json(
      { error: "Konfigurasi Supabase belum tersedia." },
      { status: 503 }
    );
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Permintaan login tidak valid." },
      { status: 400 }
    );
  }

  const parsed = loginSchema.safeParse(rawBody);
  if (!parsed.success) {
    const firstMessage =
      parsed.error.issues[0]?.message ?? "Periksa kembali username dan password.";
    return NextResponse.json({ error: firstMessage }, { status: 400 });
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    return NextResponse.json(
      { error: "Layanan autentikasi belum siap." },
      { status: 503 }
    );
  }

  const cleanIdentifier = parsed.data.username.trim().toLowerCase();
  let targetEmail = resolveInternalAuthEmail(cleanIdentifier);

  if (!cleanIdentifier.includes("@")) {
    try {
      const { data: resolvedEmail, error: rpcError } = await supabase.rpc(
        "resolve_login_email",
        { p_username: cleanIdentifier }
      );
      if (
        !rpcError &&
        typeof resolvedEmail === "string" &&
        resolvedEmail.includes("@")
      ) {
        targetEmail = resolvedEmail;
      }
    } catch {
      // Fallback ke email internal standar bila RPC belum dimigrasi
    }
  }

  try {
    const { error } = await supabase.auth.signInWithPassword({
      email: targetEmail,
      password: parsed.data.password,
    });

    if (error) {
      const msg = error.message.toLowerCase();
      if (
        msg.includes("fetch") ||
        msg.includes("network") ||
        msg.includes("timeout")
      ) {
        return NextResponse.json(
          { error: "Tidak dapat terhubung ke server." },
          { status: 503 }
        );
      }

      return NextResponse.json(
        { error: "Username atau password salah, atau akun belum aktif." },
        { status: 401 }
      );
    }

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      { error: "Tidak dapat terhubung ke server." },
      { status: 503 }
    );
  }
}
