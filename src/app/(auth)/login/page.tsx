import { Check } from "lucide-react";
import { LoginForm } from "@/features/auth/login-form";
import { getAuthContext } from "@/lib/auth/session";
import { getSupabaseEnv } from "@/lib/supabase/config";

export const dynamic = "force-dynamic";

const HIGHLIGHTS = [
  "Kelola daftar akun Claude, kapasitas user, dan masa berlaku",
  "Pantau jadwal login, kalender user, dan agenda logout WIB",
  "Rekap laporan okupansi & ekspor data Excel/CSV secara aman",
] as const;

function NgampusBrandMark() {
  return (
    <svg
      viewBox="0 0 36 36"
      fill="none"
      className="h-6 w-6"
      aria-hidden="true"
    >
      <path
        d="M18 5.5L4.5 12L18 18.5L31.5 12L18 5.5Z"
        fill="currentColor"
      />
      <path
        d="M9.5 16.5V23.2C9.5 25.4 13.3 28 18 28C22.7 28 26.5 25.4 26.5 23.2V16.5L18 20.6L9.5 16.5Z"
        fill="currentColor"
        fillOpacity="0.9"
      />
      <path
        d="M29.5 14V23"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    </svg>
  );
}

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
    <main className="min-h-screen w-full grid grid-cols-1 lg:grid-cols-12 bg-white text-[#18181B]">
      {/* Panel Kiri: Hero Brand & Ringkasan Fitur (ala ngampus.co.id lebih besar & sempurna) */}
      <section className="relative lg:col-span-6 flex flex-col justify-between overflow-hidden bg-white px-7 py-9 sm:px-12 sm:py-12 lg:px-14 lg:py-12 xl:px-20 xl:py-14">
        {/* Glow gradient hangat di sudut kiri atas */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_85%_70%_at_0%_0%,rgba(249,83,30,0.22)_0%,rgba(255,237,213,0.55)_34%,rgba(255,255,255,0)_72%)]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_12%_96%,rgba(255,237,213,0.35),transparent_45%)]"
        />

        {/* Top Brand Bar */}
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-[#FF6A33] to-[#EA430F] text-white shadow-[0_10px_24px_-6px_rgba(249,83,30,0.48)]">
              <NgampusBrandMark />
            </span>
            <div className="flex items-center gap-2.5">
              <span className="text-xl sm:text-[22px] font-extrabold tracking-tight text-[#18181B]">
                ngampus.co.id
              </span>
              <span className="hidden sm:inline-flex items-center rounded-full border border-[#FED7AA] bg-[#FFF7ED] px-3 py-0.5 text-[11px] font-bold uppercase tracking-wider text-[#C2410C]">
                Monitoring Internal
              </span>
            </div>
          </div>
        </div>

        {/* Center Hero Content */}
        <div className="relative z-10 my-10 lg:my-0 max-w-xl space-y-7">
          <div className="space-y-4">
            <h1 className="text-3xl sm:text-4xl lg:text-[42px] xl:text-[50px] font-extrabold tracking-[-0.025em] leading-[1.12] text-[#18181B]">
              Satu tempat
              <br />
              untuk mengelola
              <br />
              layanan{" "}
              <span className="text-[#EA580C]">Ngampus.</span>
            </h1>
            <p className="max-w-md text-[15px] sm:text-base text-[#52525B] leading-relaxed">
              Portal admin internal untuk memantau akun Claude, kapasitas user,
              kalender akses zona WIB, dan agenda logout harian.
            </p>
          </div>

          <ul className="space-y-4 pt-1">
            {HIGHLIGHTS.map((item) => (
              <li
                key={item}
                className="flex items-center gap-3.5 text-[15px] sm:text-base xl:text-[17px] font-medium text-[#3F3F46]"
              >
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[#FDBA74] bg-[#FFF7ED] text-[#EA580C]">
                  <Check className="h-4 w-4 stroke-[2.5]" aria-hidden="true" />
                </span>
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Bottom Copyright */}
        <div className="relative z-10 flex items-center gap-2 text-sm text-[#71717A]">
          <span>© {new Date().getFullYear()} ngampus.co.id</span>
          <span aria-hidden="true">·</span>
          <span>Khusus tim internal</span>
        </div>
      </section>

      {/* Panel Kanan: Form Login Besar & Terfokus */}
      <section className="lg:col-span-6 flex items-center justify-center border-t lg:border-t-0 lg:border-l border-[#E4E4E7]/80 bg-[#FAFAFA] px-5 py-10 sm:px-10 lg:px-12 xl:px-16">
        <div className="w-full max-w-[480px] rounded-3xl border border-[#E4E4E7]/90 bg-white p-7 sm:p-10 xl:p-12 shadow-[0_24px_64px_-24px_rgba(24,24,27,0.12)]">
          <div className="space-y-2 mb-8">
            <h2 className="text-2xl sm:text-[32px] font-extrabold tracking-tight text-[#18181B]">
              Masuk ke Admin
            </h2>
            <p className="text-[15px] text-[#71717A]">
              Gunakan akun admin Ngampus.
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
