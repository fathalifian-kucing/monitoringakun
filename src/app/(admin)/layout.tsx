import { AdminShell } from "@/components/layout/admin-shell";
import { syncAndFetchNotifications } from "@/features/notifications/actions";
import { requireActiveMember } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { profile, email } = await requireActiveMember();
  const notifications = await syncAndFetchNotifications();

  return (
    <AdminShell
      profile={profile}
      email={email}
      initialNotifications={notifications}
    >
      {children}
    </AdminShell>
  );
}
