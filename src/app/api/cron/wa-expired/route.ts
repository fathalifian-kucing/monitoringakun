import { timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { dispatchExpiredWhatsappNotifications } from "@/features/notifications/wa-dispatcher";
import { getAuthContext } from "@/lib/auth/session";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function isValidCronSecret(request: NextRequest): boolean {
  const configuredSecret = process.env.CRON_SECRET?.trim();
  if (!configuredSecret) return false;

  const authHeader = request.headers.get("authorization") ?? "";
  const bearer = authHeader.startsWith("Bearer ")
    ? authHeader.slice(7).trim()
    : "";
  const headerSecret = request.headers.get("x-cron-secret")?.trim() ?? "";
  const candidate = bearer || headerSecret;
  if (!candidate) return false;

  const a = Buffer.from(candidate);
  const b = Buffer.from(configuredSecret);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

async function handleCron(request: NextRequest) {
  if (isValidCronSecret(request)) {
    const adminClient = createAdminSupabaseClient();
    if (!adminClient) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "SUPABASE_SERVICE_ROLE_KEY belum dikonfigurasi untuk eksekusi cron background.",
        },
        { status: 500 }
      );
    }

    const result = await dispatchExpiredWhatsappNotifications({
      supabase: adminClient,
      useAdminWrite: true,
    });
    return NextResponse.json(result, { status: result.ok ? 200 : 500 });
  }

  const ctx = await getAuthContext();
  if (ctx.status !== "ok") {
    return NextResponse.json(
      { ok: false, error: "Unauthorized" },
      { status: 401 }
    );
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    return NextResponse.json(
      { ok: false, error: "Supabase belum dikonfigurasi." },
      { status: 500 }
    );
  }

  const result = await dispatchExpiredWhatsappNotifications({
    supabase,
    useAdminWrite: false,
  });
  return NextResponse.json(result, { status: 200 });
}

export async function GET(request: NextRequest) {
  return handleCron(request);
}

export async function POST(request: NextRequest) {
  return handleCron(request);
}
