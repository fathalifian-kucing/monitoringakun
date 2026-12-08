"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  AlertCircle,
  AlertTriangle,
  Eye,
  EyeOff,
  Lock,
  LogIn,
  ShieldCheck,
  User,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { createClient } from "@/lib/supabase/client";
import { loginSchema, type LoginFormValues } from "@/lib/validation/schemas";

export interface InactiveInfo {
  email: string;
  userId: string;
  reason: "no_profile" | "inactive" | "query_error";
  errorDetail?: string;
}

const REMEMBER_USERNAME_KEY = "ngampus_login_username";

export function LoginForm({
  isConfigured,
  isUnauthorized,
  nextPath,
  inactiveInfo,
}: {
  isConfigured: boolean;
  isUnauthorized: boolean;
  nextPath: string;
  inactiveInfo?: InactiveInfo | null;
}) {
  const router = useRouter();
  const [serverError, setServerError] = React.useState<string | null>(null);
  const [showPassword, setShowPassword] = React.useState(false);
  const [rememberMe, setRememberMe] = React.useState(true);

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      username: "",
      password: "",
    },
  });

  React.useEffect(() => {
    try {
      const saved = window.localStorage.getItem(REMEMBER_USERNAME_KEY);
      if (saved) setValue("username", saved);
    } catch {
      // Abaikan bila localStorage tidak tersedia
    }
  }, [setValue]);

  async function onSubmit(values: LoginFormValues) {
    setServerError(null);
    const cleanUsername = values.username.trim();

    try {
      if (rememberMe) {
        window.localStorage.setItem(REMEMBER_USERNAME_KEY, cleanUsername);
      } else {
        window.localStorage.removeItem(REMEMBER_USERNAME_KEY);
      }
    } catch {
      // Abaikan bila localStorage tidak tersedia
    }

    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: cleanUsername,
          password: values.password,
        }),
      });

      const payload = (await response.json().catch(() => null)) as {
        ok?: boolean;
        error?: string;
      } | null;

      if (!response.ok || !payload?.ok) {
        setServerError(
          payload?.error || "Username atau password salah, atau akun belum aktif."
        );
        return;
      }

      router.push(nextPath || "/dashboard");
      router.refresh();
    } catch {
      setServerError("Tidak dapat terhubung ke server.");
    }
  }

  async function handleSignOut() {
    try {
      const supabase = createClient();
      await supabase.auth.signOut();
      router.refresh();
    } catch {
      // Abaikan
    }
  }

  if (!isConfigured) {
    return (
      <div className="rounded-2xl border border-[#FCA5A5] bg-[#FEE2E2] p-5 text-sm text-[#991B1B]">
        <div className="flex items-center gap-2 font-semibold">
          <AlertTriangle className="h-5 w-5 shrink-0" />
          <span>Konfigurasi Supabase Belum Tersedia</span>
        </div>
        <p className="mt-2 leading-relaxed text-xs">
          Salin <code>.env.example</code> menjadi <code>.env.local</code>, lalu
          isi <code>NEXT_PUBLIC_SUPABASE_URL</code> dan{" "}
          <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code>. Jalankan migration SQL di{" "}
          <code>supabase/migrations/</code> dan bootstrap akun admin sesuai
          panduan.
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
      {(isUnauthorized || inactiveInfo) && (
        <div className="rounded-2xl border border-[#FCA5A5] bg-[#FEF2F2] p-4 text-xs text-[#991B1B] space-y-1.5">
          <p className="font-semibold text-sm">
            Akses Ditolak / Profil Belum Aktif
          </p>
          {inactiveInfo?.reason === "query_error" ? (
            <p>
              Gagal membaca tabel <code>profiles</code>:{" "}
              <code>{inactiveInfo.errorDetail}</code>
            </p>
          ) : inactiveInfo?.reason === "inactive" ? (
            <p>
              Profil untuk <strong>{inactiveInfo.email}</strong> berstatus
              nonaktif (<code>is_active = false</code>).
            </p>
          ) : (
            <p>
              Akun <strong>{inactiveInfo?.email || "login Anda"}</strong>{" "}
              (UUID: <code>{inactiveInfo?.userId || "-"}</code>) belum memiliki
              baris pada tabel <code>public.profiles</code>.
            </p>
          )}
          <button
            type="button"
            onClick={handleSignOut}
            className="mt-1 underline font-medium cursor-pointer"
          >
            Keluar dari sesi saat ini
          </button>
        </div>
      )}

      <div>
        <Label
          htmlFor="username"
          className="text-sm font-semibold text-[#18181B] mb-2"
        >
          Username atau Email
        </Label>
        <div className="relative">
          <User
            className="pointer-events-none absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-[#71717A]"
            aria-hidden="true"
          />
          <Input
            id="username"
            type="text"
            autoComplete="username"
            placeholder="Masukkan username atau email"
            className="h-12 rounded-xl border-[#E4E4E7] bg-[#F8FAFC] pl-11 pr-4 text-[15px] font-medium text-[#18181B] placeholder:font-normal placeholder:text-[#A1A1AA] focus:bg-white focus:ring-4 focus:ring-[#F9531E]/10"
            {...register("username")}
          />
        </div>
        {errors.username && (
          <p className="mt-1.5 text-xs font-medium text-rose-700">
            {errors.username.message}
          </p>
        )}
      </div>

      <div>
        <Label
          htmlFor="password"
          className="text-sm font-semibold text-[#18181B] mb-2"
        >
          Password
        </Label>
        <div className="relative">
          <Lock
            className="pointer-events-none absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-[#71717A]"
            aria-hidden="true"
          />
          <Input
            id="password"
            type={showPassword ? "text" : "password"}
            autoComplete="current-password"
            placeholder="Masukkan password"
            className="h-12 rounded-xl border-[#E4E4E7] bg-[#F8FAFC] pl-11 pr-12 text-[15px] font-medium text-[#18181B] placeholder:font-normal placeholder:text-[#A1A1AA] focus:bg-white focus:ring-4 focus:ring-[#F9531E]/10"
            {...register("password")}
          />
          <button
            type="button"
            onClick={() => setShowPassword((s) => !s)}
            aria-label={showPassword ? "Sembunyikan password" : "Lihat password"}
            className="absolute right-3.5 top-1/2 -translate-y-1/2 rounded-lg p-1 text-[#71717A] transition-colors hover:bg-[#F4F4F5] hover:text-[#18181B] cursor-pointer"
          >
            {showPassword ? (
              <EyeOff className="h-[18px] w-[18px]" />
            ) : (
              <Eye className="h-[18px] w-[18px]" />
            )}
          </button>
        </div>
        {errors.password && (
          <p className="mt-1.5 text-xs font-medium text-rose-700">
            {errors.password.message}
          </p>
        )}
      </div>

      <div className="flex items-center justify-between pt-0.5">
        <label className="inline-flex items-center gap-2.5 text-sm font-medium text-[#3F3F46] cursor-pointer select-none">
          <input
            type="checkbox"
            checked={rememberMe}
            onChange={(e) => setRememberMe(e.target.checked)}
            className="h-4 w-4 rounded border-[#D4D4D8] accent-[#D9480F] cursor-pointer"
          />
          <span>Ingat saya</span>
        </label>
      </div>

      {serverError && (
        <div
          role="alert"
          className="flex items-center gap-2.5 rounded-xl border border-[#FCA5A5] bg-[#FEF2F2] px-4 py-3 text-sm font-medium text-[#B91C1C]"
        >
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{serverError}</span>
        </div>
      )}

      <Button
        type="submit"
        size="lg"
        className="h-12 w-full rounded-xl bg-[#D9480F] hover:bg-[#C2410C] border-[#D9480F] hover:border-[#C2410C] text-[15px] font-semibold shadow-[0_8px_20px_-6px_rgba(217,72,15,0.5)] transition-all"
        disabled={isSubmitting}
      >
        <LogIn className="h-[18px] w-[18px]" />
        <span>{isSubmitting ? "Memproses..." : "Masuk"}</span>
      </Button>

      <div className="flex items-center gap-2 border-t border-[#F4F4F5] pt-5 text-xs text-[#71717A]">
        <ShieldCheck
          className="h-4 w-4 shrink-0 text-[#F9531E]"
          aria-hidden="true"
        />
        <span>
          Akses khusus admin internal Ngampus yang telah diotorisasi Owner.
        </span>
      </div>
    </form>
  );
}
