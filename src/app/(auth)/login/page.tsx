import { CheckCircle2, Sparkles } from "lucide-react";
import { LoginForm } from "@/features/auth/login-form";
import { getAuthContext } from "@/lib/auth/session";
import { getSupabaseEnv } from "@/lib/supabase/config";

export const dynamic = "force-dynamic";

const HIGHLIGHTS = [
  "Kelola akun Claude dan kapasitas user fleksibel",
  "Pantau kalender jadwal akses WIB & deteksi bentrok otomatis",
  "Lihat agenda logout, riwayat, dan ekspor laporan Excel/CSV",
] as const;

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ unauthorized?: string; next?: string }>;
}) {
  const params = await searchParams;
  const { configured } = getSupabaseEnv();
  const ctx = await getAuthContext();
  const inactiveInfo =
    ctx.status === "inactive_member"
      ? {
          email: ctx.email,
          userId: ctx.userId,
          reason: ctx.reason,
          errorDetail: ctx.errorDetail,
        }
      : null;

  return (
    <main className="min-h-screen grid grid-cols-1 lg:grid-cols-2 bg-white text-[#18181B]">
      {/* Panel Kiri: Hero Brand & Ringkasan Fitur (ala ngampus.co.id lebih besar & rapi) */}
      <section className="relative flex flex-col justify-between px-8 py-10 sm:px-14 lg:px-16 xl:px-24 lg:py-14 bg-[radial-gradient(ellipse_at_top_left,_#FFE3CF_0%,_#FFF5ED_38%,_#FFFFFF_76%)] border-b lg:border-b-0 lg:border-r border-[#F4F4F5]">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#F9531E] text-white">
            <Sparkles className="h-5 w-5" aria-hidden="true" />
          </span>
          <span className="text-lg font-bold tracking-tight text-[#18181B]">
            ngampus.co.id
          </span>
          <span className="rounded-md bg-[#FFEDD5] px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide text-[#C2410C]">
            MONITORING
          </span>
        </div>

        <div className="my-10 lg:my-0 max-w-xl space-y-7">
          <h1 className="text-3xl sm:text-4xl xl:text-[46px] font-extrabold tracking-tight leading-[1.14] text-[#18181B]">
            Satu tempat untuk memantau akun &amp; jadwal akses Ngampus.
          </h1>

          <ul className="space-y-4">
            {HIGHLIGHTS.map((item) => (
              <li
                key={item}
                className="flex items-start gap-3 text-base sm:text-[17px] text-[#52525B]"
              >
                <CheckCircle2
                  className="h-5 w-5 shrink-0 mt-0.5 text-[#F9531E]"
                  aria-hidden="true"
                />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        <p className="text-xs text-[#71717A]">
          © 2026 ngampus.co.id • Khusus tim internal
        </p>
      </section>

      {/* Panel Kanan: Form Masuk Admin yang lebih besar & proporsional */}
      <section className="flex items-center justify-center bg-white px-6 py-12 sm:px-12 lg:px-16">
        <div className="w-full max-w-[420px] space-y-7">
          <div className="space-y-1.5">
            <h2 className="text-3xl font-bold tracking-tight text-[#18181B]">
              Masuk ke Admin
            </h2>
            <p className="text-sm text-[#71717A]">
              Gunakan username atau email admin Ngampus.
            </p>
          </div>

          <LoginForm
            isConfigured={configured}
            isUnauthorized={params.unauthorized === "1"}
            nextPath={params.next ?? "/dashboard"}
            inactiveInfo={inactiveInfo}
          />
        </div>
      </section>
    </main>
  );
}
