"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertTriangle, Lock, LogIn } from "lucide-react";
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

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
  });

  async function onSubmit(values: LoginValues) {
    setServerError(null);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.signInWithPassword({
        email: values.email,
        password: values.password,
      });

      if (error) {
        setServerError("Email atau password salah, atau akun belum aktif.");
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
      <div className="rounded-xl border border-[#FCA5A5] bg-[#FEE2E2] p-4 text-sm text-[#991B1B]">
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
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
      {(isUnauthorized || inactiveInfo) && (
        <div className="rounded-xl border border-[#FCA5A5] bg-[#FEE2E2] p-3 text-xs text-[#991B1B] space-y-1.5">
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
        <div className="rounded-xl border border-[#FCA5A5] bg-[#FEE2E2] p-3 text-xs font-medium text-[#991B1B]">
          {serverError}
        </div>
      )}

      <div>
        <Label htmlFor="email">Email Admin</Label>
        <Input
          id="email"
          type="email"
          autoComplete="email"
          placeholder="admin@ngampus.co.id"
          {...register("email")}
        />
        {errors.email && (
          <p className="mt-1 text-xs text-rose-700">{errors.email.message}</p>
        )}
      </div>

      <div>
        <Label htmlFor="password">Password</Label>
        <Input
          id="password"
          type="password"
          autoComplete="current-password"
          placeholder="••••••••"
          {...register("password")}
        />
        {errors.password && (
          <p className="mt-1 text-xs text-rose-700">
            {errors.password.message}
          </p>
        )}
      </div>

      <Button type="submit" className="w-full" disabled={isSubmitting}>
        <LogIn className="h-4 w-4" />
        <span>{isSubmitting ? "Memproses..." : "Masuk ke Dashboard"}</span>
      </Button>

      <div className="flex items-center gap-2 pt-1 text-xs text-[#71717A]">
        <Lock className="h-3.5 w-3.5 shrink-0 text-[#F9531E]" />
        <span>
          Akses khusus admin internal Ngampus yang telah diotorisasi Owner.
        </span>
      </div>
    </form>
  );
}
