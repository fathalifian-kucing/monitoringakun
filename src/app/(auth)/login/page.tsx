import { Sparkles } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { LoginForm } from "@/features/auth/login-form";
import { getAuthContext } from "@/lib/auth/session";
import { getSupabaseEnv } from "@/lib/supabase/config";

export const dynamic = "force-dynamic";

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
    <main className="flex min-h-screen items-center justify-center bg-white p-4">
      <div className="w-full max-w-md space-y-5">
        <div className="text-center space-y-2">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#FED7AA] bg-[#FFF7ED] px-3.5 py-1.5 text-xs font-semibold text-[#C2410C]">
            <Sparkles className="h-3.5 w-3.5 text-[#F9531E]" />
            <span>ngampus.co.id • Monitoring Internal</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-[#18181B]">
            Monitoring Akun Claude
          </h1>
          <p className="text-xs text-[#71717A]">
            Pencatatan jadwal akses 5 slot, agenda logout, dan laporan WIB.
          </p>
        </div>

        <Card>
          <CardHeader className="bg-[#FFF7ED]/70 rounded-t-2xl">
            <CardTitle>Masuk Admin</CardTitle>
          </CardHeader>
          <CardContent>
            <LoginForm
              isConfigured={configured}
              isUnauthorized={params.unauthorized === "1"}
              nextPath={params.next ?? "/dashboard"}
              inactiveInfo={inactiveInfo}
            />
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
