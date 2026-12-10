"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowRight, BellRing, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select } from "@/components/ui/input";
import { useToast } from "@/components/shared/toast";
import { updateMemberAction } from "@/features/settings/actions";
import type { Profile, UserRole } from "@/types/domain";

export function SettingsView({
  currentProfile,
  email,
  members,
}: {
  currentProfile: Profile;
  email: string;
  members: Profile[];
}) {
  const { showToast } = useToast();
  const [savingId, setSavingId] = React.useState<string | null>(null);
  const isOwner = currentProfile.role === "owner";

  async function handleMemberUpdate(
    targetUserId: string,
    role: UserRole,
    isActive: boolean
  ) {
    setSavingId(targetUserId);
    const res = await updateMemberAction({ targetUserId, role, isActive });
    setSavingId(null);

    if (!res.ok) {
      showToast("error", res.message);
      return;
    }
    showToast("success", "Data anggota berhasil diperbarui.");
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[#18181B]">
          Pengaturan
        </h1>
        <p className="text-sm text-[#71717A]">
          Profil admin, preferensi zona waktu WIB, dan manajemen anggota.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Profil Anda</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-3 text-sm">
          <div>
            <p className="text-xs text-[#71717A]">Nama Lengkap</p>
            <p className="font-semibold text-[#18181B]">
              {currentProfile.full_name}
            </p>
          </div>
          <div>
            <p className="text-xs text-[#71717A]">
              {currentProfile.username || email.endsWith("@ngampus.internal")
                ? "Username"
                : "Email"}
            </p>
            <p className="font-medium">
              {currentProfile.username
                ? currentProfile.username
                : email.endsWith("@ngampus.internal")
                  ? email.replace("@ngampus.internal", "")
                  : email}
            </p>
          </div>
          <div>
            <p className="text-xs text-[#71717A]">Role & Zona Waktu</p>
            <p className="font-semibold uppercase text-[#EA580C]">
              {currentProfile.role} • Asia/Jakarta (WIB)
            </p>
          </div>
        </CardContent>
      </Card>

      <Card className="p-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FFF7ED] text-[#F9531E]">
            <BellRing className="h-4 w-4" />
          </span>
          <div>
            <p className="text-sm font-semibold text-[#18181B]">
              Notifikasi & Struktur Pesan WhatsApp
            </p>
            <p className="text-xs text-[#71717A]">
              Atur nomor tujuan, format chat Fonnte, tes kirim, dan riwayat
              notifikasi jadwal habis.
            </p>
          </div>
        </div>
        <Link
          href="/notifications"
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#FED7AA] bg-[#FFF7ED] px-3.5 py-2 text-xs font-semibold text-[#EA580C] hover:bg-[#FFEDD5] whitespace-nowrap self-start sm:self-auto"
        >
          <span>Buka Kelola Notifikasi</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </Card>

      {isOwner ? (
        <Card className="overflow-hidden">
          <CardHeader className="flex flex-row items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-[#F9531E]" />
            <CardTitle>Manajemen Anggota (Khusus Owner)</CardTitle>
          </CardHeader>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead className="bg-[#FFF7ED] text-[#9A3412]">
                <tr>
                  <th className="border-b border-[#E4E4E7] px-4 py-2.5">
                    Nama
                  </th>
                  <th className="border-b border-[#E4E4E7] px-4 py-2.5">
                    Role
                  </th>
                  <th className="border-b border-[#E4E4E7] px-4 py-2.5">
                    Status
                  </th>
                  <th className="border-b border-[#E4E4E7] px-4 py-2.5 text-right">
                    Aksi
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E4E7]">
                {members.map((m) => (
                  <MemberRow
                    key={m.id}
                    member={m}
                    saving={savingId === m.id}
                    onSave={handleMemberUpdate}
                  />
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      ) : (
        <Card className="p-5 text-xs text-slate-600">
          Manajemen anggota hanya tersedia untuk role <strong>Owner</strong>.
        </Card>
      )}
    </div>
  );
}

function MemberRow({
  member,
  saving,
  onSave,
}: {
  member: Profile;
  saving: boolean;
  onSave: (id: string, role: UserRole, isActive: boolean) => void;
}) {
  const [role, setRole] = React.useState<UserRole>(member.role);
  const [isActive, setIsActive] = React.useState<boolean>(member.is_active);

  return (
    <tr>
      <td className="px-4 py-2.5 font-medium text-[#18181B]">
        <div>{member.full_name}</div>
        {member.username && (
          <div className="text-xs font-normal text-[#71717A]">
            @{member.username}
          </div>
        )}
      </td>
      <td className="px-4 py-2.5">
        <Select
          aria-label={`Role ${member.full_name}`}
          className="h-8 w-28 text-xs"
          value={role}
          onChange={(e) => setRole(e.target.value as UserRole)}
        >
          <option value="owner">Owner</option>
          <option value="admin">Admin</option>
        </Select>
      </td>
      <td className="px-4 py-2.5">
        <Select
          aria-label={`Status ${member.full_name}`}
          className="h-8 w-28 text-xs"
          value={isActive ? "active" : "inactive"}
          onChange={(e) => setIsActive(e.target.value === "active")}
        >
          <option value="active">Aktif</option>
          <option value="inactive">Nonaktif</option>
        </Select>
      </td>
      <td className="px-4 py-2.5 text-right">
        <Button
          size="sm"
          disabled={saving}
          onClick={() => onSave(member.id, role, isActive)}
        >
          {saving ? "Menyimpan..." : "Simpan"}
        </Button>
      </td>
    </tr>
  );
}
