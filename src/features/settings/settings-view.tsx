"use client";

import * as React from "react";
import { ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select } from "@/components/ui/input";
import { useToast } from "@/components/shared/toast";
import { updateMemberAction } from "@/features/settings/actions";
import { formatWibDateTime } from "@/lib/time/wib";
import type { AuditLog, Profile, UserRole } from "@/types/domain";

export function SettingsView({
  currentProfile,
  email,
  members,
  auditLogs,
}: {
  currentProfile: Profile;
  email: string;
  members: Profile[];
  auditLogs: AuditLog[];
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
          Profil admin, preferensi zona waktu WIB, manajemen anggota, dan audit
          administratif.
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

      {isOwner ? (
        <>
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

          <Card className="overflow-hidden">
            <CardHeader>
              <CardTitle>Log Audit Administratif (Khusus Owner)</CardTitle>
            </CardHeader>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead className="bg-[#FFF7ED] text-[#9A3412]">
                  <tr>
                    <th className="border-b border-[#E4E4E7] px-4 py-2.5">
                      Waktu (WIB)
                    </th>
                    <th className="border-b border-[#E4E4E7] px-4 py-2.5">
                      Aksi
                    </th>
                    <th className="border-b border-[#E4E4E7] px-4 py-2.5">
                      Entitas
                    </th>
                    <th className="border-b border-[#E4E4E7] px-4 py-2.5">
                      Ringkasan Perubahan
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4E4E7]">
                  {auditLogs.length === 0 ? (
                    <tr>
                      <td
                        colSpan={4}
                        className="px-4 py-6 text-center text-[#71717A]"
                      >
                        Belum ada catatan audit.
                      </td>
                    </tr>
                  ) : (
                    auditLogs.map((a) => (
                      <tr key={a.id} className="hover:bg-[#FFF7ED]/40">
                        <td className="px-4 py-2.5 whitespace-nowrap">
                          {formatWibDateTime(a.created_at)}
                        </td>
                        <td className="px-4 py-2.5 font-semibold text-[#18181B]">
                          {a.action}
                        </td>
                        <td className="px-4 py-2.5">
                          {a.entity_type} ({a.entity_id?.slice(0, 8) ?? "-"})
                        </td>
                        <td className="px-4 py-2.5 font-mono text-[11px] text-slate-600">
                          {JSON.stringify(
                            a.changed_fields ?? a.metadata_redacted ?? {}
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      ) : (
        <Card className="p-5 text-xs text-slate-600">
          Manajemen anggota dan log audit administratif hanya tersedia untuk
          role <strong>Owner</strong>.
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
