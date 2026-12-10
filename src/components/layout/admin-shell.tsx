"use client";

import * as React from "react";
import Link, { useLinkStatus } from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BarChart3,
  BellRing,
  CalendarDays,
  Clock,
  History,
  KeyRound,
  LayoutGrid,
  Loader2,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { formatWibDateTime } from "@/lib/time/wib";
import { NotificationBell } from "@/features/notifications/notification-bell";
import type { AppNotification, Profile } from "@/types/domain";

const NAV_GROUPS = [
  {
    title: null,
    items: [{ href: "/dashboard", label: "Ringkasan", Icon: LayoutGrid }],
  },
  {
    title: "OPERASIONAL",
    items: [
      { href: "/accounts", label: "Daftar Akun", Icon: KeyRound },
      { href: "/calendar", label: "Kalender User", Icon: CalendarDays },
      { href: "/users", label: "Log Pengguna", Icon: Users },
      { href: "/logout-schedule", label: "Jadwal Logout", Icon: Clock },
    ],
  },
  {
    title: "REKAP & DATA",
    items: [
      { href: "/history", label: "Riwayat", Icon: History },
      { href: "/reports", label: "Laporan", Icon: BarChart3 },
    ],
  },
  {
    title: "SISTEM",
    items: [
      { href: "/settings", label: "Pengaturan", Icon: Settings },
      { href: "/notifications", label: "Kelola Notifikasi", Icon: BellRing },
    ],
  },
] as const;

const ROUTE_TITLES: Array<{ prefix: string; title: string }> = [
  { prefix: "/dashboard", title: "Ringkasan" },
  { prefix: "/accounts", title: "Daftar Akun" },
  { prefix: "/calendar", title: "Kalender User" },
  { prefix: "/users", title: "Log Pengguna" },
  { prefix: "/logout-schedule", title: "Jadwal Logout" },
  { prefix: "/history", title: "Riwayat" },
  { prefix: "/reports", title: "Laporan" },
  { prefix: "/settings", title: "Pengaturan" },
  { prefix: "/notifications", title: "Kelola Notifikasi" },
];

function WibClockBadge() {
  const [wibClock, setWibClock] = React.useState<string>("");

  React.useEffect(() => {
    const updateClock = () => setWibClock(formatWibDateTime(new Date()));
    updateClock();
    const timer = window.setInterval(updateClock, 30000);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <div className="flex items-center gap-1.5 rounded-full border border-[#FED7AA] bg-[#FFF7ED] px-2.5 sm:px-3 py-1 text-[11px] sm:text-xs font-medium text-[#9A3412]">
      <Clock className="h-3.5 w-3.5 shrink-0 text-[#F9531E]" />
      <span className="whitespace-nowrap">
        {wibClock ? (
          <>
            <span className="sm:hidden">{wibClock.slice(-9)}</span>
            <span className="hidden sm:inline">{wibClock}</span>
          </>
        ) : (
          "WIB"
        )}
      </span>
    </div>
  );
}

function LinkPendingSpinner() {
  const { pending } = useLinkStatus();
  if (!pending) return null;
  return (
    <Loader2
      className="ml-auto h-3.5 w-3.5 shrink-0 animate-spin text-[#F9531E]"
      aria-hidden="true"
    />
  );
}

export function AdminShell({
  profile,
  email,
  initialNotifications,
  children,
}: {
  profile: Profile;
  email: string;
  initialNotifications: AppNotification[];
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [collapsed, setCollapsed] = React.useState(false);
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const [pendingNav, setPendingNav] = React.useState<{
    targetHref: string;
    originPathname: string;
  } | null>(null);
  const prefetchedAtRef = React.useRef<Map<string, number>>(new Map());

  const pendingHref =
    pendingNav && pendingNav.originPathname === pathname
      ? pendingNav.targetHref
      : null;

  const prefetchRoute = React.useCallback(
    (href: string) => {
      if (pathname === href) return;
      const now = Date.now();
      const last = prefetchedAtRef.current.get(href) ?? 0;
      if (now - last < 25000) return;
      prefetchedAtRef.current.set(href, now);
      router.prefetch(href, { kind: "full" });
    },
    [pathname, router]
  );

  // Hangatkan cache route penuh (kind: "full") di background agar klik tab instan (0ms)
  React.useEffect(() => {
    const allHrefs = NAV_GROUPS.flatMap((g) => g.items.map((i) => i.href));
    const priorityHrefs = ["/dashboard", "/accounts", "/calendar", "/users"];
    const secondaryHrefs = allHrefs.filter((h) => !priorityHrefs.includes(h));

    const t1 = window.setTimeout(() => {
      for (const href of priorityHrefs) {
        if (href !== pathname) {
          prefetchedAtRef.current.set(href, Date.now());
          router.prefetch(href, { kind: "full" });
        }
      }
    }, 150);

    const t2 = window.setTimeout(() => {
      for (const href of secondaryHrefs) {
        if (href !== pathname) {
          prefetchedAtRef.current.set(href, Date.now());
          router.prefetch(href, { kind: "full" });
        }
      }
    }, 550);

    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
    // Sengaja hanya dijalankan sekali saat AdminShell mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleSignOut() {
    try {
      const supabase = createClient();
      await supabase.auth.signOut();
    } finally {
      router.push("/login");
      router.refresh();
    }
  }

  const initials = profile.full_name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("") || "AD";

  const currentTitle =
    ROUTE_TITLES.find((r) => pathname.startsWith(r.prefix))?.title ??
    "Monitoring Akun";

  const sidebarContent = (
    <div className="flex h-full flex-col bg-white text-[#18181B] border-r border-[#E4E4E7]">
      {/* Brand Header */}
      <div className="flex h-14 items-center justify-between border-b border-[#E4E4E7] px-4">
        {!collapsed ? (
          <Link href="/dashboard" className="flex items-center gap-2 min-w-0">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#F9531E] text-white">
              <Sparkles className="h-4 w-4" aria-hidden="true" />
            </span>
            <span className="whitespace-nowrap text-[13px] font-bold tracking-tight text-[#18181B]">
              ngampus.co.id
            </span>
            <span className="shrink-0 rounded-md bg-[#FFEDD5] px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#C2410C]">
              ADMIN
            </span>
          </Link>
        ) : (
          <Link
            href="/dashboard"
            className="mx-auto flex h-8 w-8 items-center justify-center rounded-lg bg-[#F9531E] text-white"
            title="ngampus.co.id ADMIN"
          >
            <Sparkles className="h-4 w-4" aria-hidden="true" />
          </Link>
        )}

        <button
          type="button"
          onClick={() => setCollapsed((c) => !c)}
          aria-label={collapsed ? "Perluas sidebar" : "Ciutkan sidebar"}
          className="hidden lg:flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[#71717A] hover:bg-[#FFF7ED] hover:text-[#EA580C] cursor-pointer"
        >
          {collapsed ? (
            <PanelLeftOpen className="h-4 w-4" />
          ) : (
            <PanelLeftClose className="h-4 w-4" />
          )}
        </button>

        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          aria-label="Tutup menu"
          className="lg:hidden rounded-lg p-1 text-[#71717A] hover:bg-[#FFF7ED] hover:text-[#EA580C] cursor-pointer"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Navigation Groups */}
      <nav
        className="flex-1 overflow-y-auto px-3 py-4 space-y-5"
        aria-label="Navigasi utama"
      >
        {NAV_GROUPS.map((group, idx) => (
          <div key={group.title ?? idx} className="space-y-1">
            {group.title && !collapsed && (
              <p className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-wider text-[#A1A1AA]">
                {group.title}
              </p>
            )}
            {group.items.map(({ href, label, Icon }) => {
              const isCurrent =
                pathname === href || pathname.startsWith(`${href}/`);
              const active = pendingHref ? pendingHref === href : isCurrent;
              return (
                <Link
                  key={href}
                  href={href}
                  prefetch={false}
                  onMouseEnter={() => prefetchRoute(href)}
                  onFocus={() => prefetchRoute(href)}
                  onTouchStart={() => prefetchRoute(href)}
                  onClick={() => {
                    if (!isCurrent) {
                      setPendingNav({
                        targetHref: href,
                        originPathname: pathname,
                      });
                    }
                    setMobileOpen(false);
                  }}
                  title={collapsed ? label : undefined}
                  className={`flex items-center gap-3 rounded-xl px-3 py-2 text-[13px] transition-colors ${
                    active
                      ? "bg-[#FFF7ED] text-[#EA580C] font-semibold"
                      : "text-[#52525B] font-medium hover:bg-[#F4F4F5] hover:text-[#18181B]"
                  }`}
                >
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      active ? "text-[#F9531E]" : "text-[#71717A]"
                    }`}
                    aria-hidden="true"
                  />
                  {!collapsed && <span className="truncate">{label}</span>}
                  {!collapsed && <LinkPendingSpinner />}
                </Link>
              );
            })}
          </div>
        ))}
      </nav>

      {/* Bottom Profile Card */}
      <div className="border-t border-[#E4E4E7] p-3">
        <div className="flex items-center justify-between gap-2 rounded-xl px-2 py-1.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#FFEDD5] text-xs font-bold text-[#C2410C]">
              {initials}
            </span>
            {!collapsed && (
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-[#18181B]">
                  {profile.full_name}
                </p>
                <p
                  className="truncate text-[11px] text-[#71717A]"
                  title={profile.username ? `@${profile.username}` : email}
                >
                  {profile.username
                    ? `@${profile.username} • ${profile.role}`
                    : profile.role}
                </p>
              </div>
            )}
          </div>
          {!collapsed && (
            <button
              type="button"
              onClick={handleSignOut}
              title="Keluar"
              aria-label="Keluar dari akun"
              className="rounded-lg p-1.5 text-[#71717A] hover:bg-[#FFF7ED] hover:text-[#EA580C] cursor-pointer"
            >
              <LogOut className="h-4 w-4" />
            </button>
          )}
        </div>
        {collapsed && (
          <button
            type="button"
            onClick={handleSignOut}
            title="Keluar"
            aria-label="Keluar dari akun"
            className="mt-2 flex w-full items-center justify-center rounded-lg p-2 text-[#71717A] hover:bg-[#FFF7ED] hover:text-[#EA580C] cursor-pointer"
          >
            <LogOut className="h-4 w-4" />
          </button>
        )}
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-white">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:block shrink-0 transition-all duration-200 ${
          collapsed ? "w-[68px]" : "w-64"
        }`}
      >
        <div className="sticky top-0 h-screen">{sidebarContent}</div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/40"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 w-64 max-w-[82vw] h-full">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-[#E4E4E7] bg-white px-4 lg:px-8">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Buka menu navigasi"
              className="lg:hidden rounded-xl border border-[#E4E4E7] p-2 text-[#18181B] hover:bg-[#FFF7ED] cursor-pointer"
            >
              <Menu className="h-4 w-4" />
            </button>
            <span className="truncate text-sm font-semibold sm:font-medium text-[#18181B] sm:text-[#71717A]">
              {currentTitle}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <WibClockBadge />
            <NotificationBell initialNotifications={initialNotifications} />
          </div>
        </header>

        <main className="flex-1 flex flex-col px-4 py-6 lg:px-8 lg:py-7 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
