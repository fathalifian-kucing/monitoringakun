"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertTriangle, Eye, EyeOff, Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { createClient } from "@/lib/supabase/client";
import { loginSchema } from "@/lib/validation/schemas";
import type { z } from "zod";

type LoginValues = z.infer<typeof loginSchema>;

export interface InactiveInfo {
  email: string;
  userId: string;
  reason: "no_profile" | "inactive" | "query_error";
  errorDetail?: string;
}

function resolveAuthEmail(identifier: string): string {
  const clean = identifier.trim().toLowerCase();
  if (clean.includes("@")) return clean;
  return `${clean.replace(/[^a-z0-9._-]/g, "")}@ngampus.internal`;
}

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
  } = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
  });

  React.useEffect(() => {
    try {
      const saved = window.localStorage.getItem("ngampus_login_identifier");
      if (saved) setValue("identifier", saved);
    } catch {
      // ignore storage errors
    }
  }, [setValue]);

  async function onSubmit(values: LoginValues) {
    setServerError(null);
    try {
      const raw = values.identifier.trim();
      if (!raw) {
        setServerError("Username atau email wajib diisi.");
        return;
      }

      try {
        if (rememberMe) {
          window.localStorage.setItem("ngampus_login_identifier", raw);
        } else {
          window.localStorage.removeItem("ngampus_login_identifier");
        }
      } catch {
        // ignore
      }

      const supabase = createClient();
      let email = resolveAuthEmail(raw);

      if (!raw.includes("@")) {
        const { data: resolvedEmail } = await supabase.rpc(
          "resolve_login_email",
          { p_username: raw }
        );
        if (typeof resolvedEmail === "string" && resolvedEmail.includes("@")) {
          email = resolvedEmail;
        }
      }

      if (!email.includes("@") || email.startsWith("@")) {
        setServerError("Format username atau email tidak valid.");
        return;
      }

      const { error } = await supabase.auth.signInWithPassword({
        email,
        password: values.password,
      });

      if (error) {
        setServerError(
          "Username/email atau password salah, atau akun belum aktif."
        );
        return;
      }

      router.push(nextPath || "/dashboard");
      router.refresh();
    } catch {
      setServerError("Gagal menghubungi layanan autentikasi.");
    }
  }

  async function handleSignOut() {
    try {
      const supabase = createClient();
      await supabase.auth.signOut();
      router.refresh();
    } catch {
      // ignore
    }
  }

  if (!isConfigured) {
    return (
      <div className="rounded-2xl border border-[#FCA5A5] bg-[#FEE2E2] p-4 text-sm text-[#991B1B]">
        <div className="flex items-center gap-2 font-semibold">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>Konfigurasi Supabase Belum Tersedia</span>
        </div>
        <p className="mt-2 leading-relaxed text-xs">
          Salin <code>.env.example</code> menjadi <code>.env.local</code>, lalu
          isi <code>NEXT_PUBLIC_SUPABASE_URL</code> dan{" "}
          <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code>. Jalankan migration SQL di{" "}
          <code>supabase/migrations/</code> dan bootstrap Owner pertama sesuai
          panduan di <code>README.md</code>.
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
      {(isUnauthorized || inactiveInfo) && (
        <div className="rounded-2xl border border-[#FCA5A5] bg-[#FEE2E2] p-3.5 text-xs text-[#991B1B] space-y-1.5">
          <p className="font-semibold">Akses Ditolak / Profil Belum Aktif</p>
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

      {serverError && (
        <div className="rounded-2xl border border-[#FCA5A5] bg-[#FEE2E2] p-3.5 text-xs font-medium text-[#991B1B]">
          {serverError}
        </div>
      )}

      <div>
        <Label htmlFor="identifier" className="text-sm font-medium text-[#18181B]">
          Username atau Email
        </Label>
        <Input
          id="identifier"
          type="text"
          autoComplete="username"
          placeholder="kucing atau admin@ngampus.co.id"
          className="h-11 rounded-xl border-[#E4E4E7] bg-[#F8FAFC] px-4 text-sm focus:bg-white"
          {...register("identifier")}
        />
        {errors.identifier && (
          <p className="mt-1.5 text-xs text-rose-700">
            {errors.identifier.message}
          </p>
        )}
      </div>

      <div>
        <Label htmlFor="password" className="text-sm font-medium text-[#18181B]">
          Password
        </Label>
        <div className="relative">
          <Input
            id="password"
            type={showPassword ? "text" : "password"}
            autoComplete="current-password"
            placeholder="••••••••"
            className="h-11 rounded-xl border-[#E4E4E7] bg-[#F8FAFC] pl-4 pr-11 text-sm focus:bg-white"
            {...register("password")}
          />
          <button
            type="button"
            onClick={() => setShowPassword((s) => !s)}
            aria-label={showPassword ? "Sembunyikan password" : "Lihat password"}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-[#71717A] hover:text-[#18181B] cursor-pointer"
          >
            {showPassword ? (
              <EyeOff className="h-4 w-4" />
            ) : (
              <Eye className="h-4 w-4" />
            )}
          </button>
        </div>
        {errors.password && (
          <p className="mt-1.5 text-xs text-rose-700">
            {errors.password.message}
          </p>
        )}
      </div>

      <label className="inline-flex items-center gap-2.5 text-sm text-[#3F3F46] cursor-pointer select-none">
        <input
          type="checkbox"
          checked={rememberMe}
          onChange={(e) => setRememberMe(e.target.checked)}
          className="h-4 w-4 rounded border-[#D4D4D8] accent-[#18181B]"
        />
        <span>Ingat saya</span>
      </label>

      <Button
        type="submit"
        size="lg"
        className="h-11 w-full rounded-full text-sm font-semibold"
        disabled={isSubmitting}
      >
        <span>{isSubmitting ? "Memproses..." : "Masuk"}</span>
      </Button>

      <div className="flex items-center gap-2 pt-1 text-xs text-[#71717A]">
        <Lock className="h-3.5 w-3.5 shrink-0 text-[#F9531E]" />
        <span>
          Akses khusus tim internal Ngampus yang telah diotorisasi Owner.
        </span>
      </div>
    </form>
  );
}
