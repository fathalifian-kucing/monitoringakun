import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseEnv } from "./config";

const PUBLIC_PATHS = ["/login", "/api/auth/login", "/api/cron"];

export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({
    request: { headers: request.headers },
  });

  const { url, anonKey, configured } = getSupabaseEnv();
  if (!configured) {
    return response;
  }

  const supabase = createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) =>
          request.cookies.set(name, value)
        );
        response = NextResponse.next({
          request: { headers: request.headers },
        });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options)
        );
      },
    },
  });

  // Gunakan getSession() di proxy/middleware untuk routing cepat tanpa round-trip jaringan berulang;
  // verifikasi penuh auth.getUser() & keanggotaan tetap dijalankan di Server Component (React.cache).
  const {
    data: { session },
  } = await supabase.auth.getSession();

  const pathname = request.nextUrl.pathname;
  const isPublic = PUBLIC_PATHS.some((p) => pathname.startsWith(p));

  if (!session && !isPublic && pathname !== "/") {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.searchParams.set("next", pathname);
    return NextResponse.redirect(loginUrl);
  }

  if (
    session &&
    pathname === "/login" &&
    !request.nextUrl.searchParams.has("unauthorized") &&
    !request.nextUrl.searchParams.has("setup")
  ) {
    const { data: profile } = await supabase
      .from("profiles")
      .select("is_active")
      .eq("id", session.user.id)
      .maybeSingle();

    if (profile?.is_active) {
      const dashUrl = request.nextUrl.clone();
      dashUrl.pathname = "/dashboard";
      return NextResponse.redirect(dashUrl);
    }
  }

  return response;
}
