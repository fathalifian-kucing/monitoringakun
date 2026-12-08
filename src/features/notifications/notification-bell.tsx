"use client";

import * as React from "react";
import Link from "next/link";
import { Bell, CheckCheck } from "lucide-react";
import {
  markAllNotificationsRead,
  markNotificationRead,
  syncAndFetchNotifications,
} from "@/features/notifications/actions";
import type { AppNotification } from "@/types/domain";

export function NotificationBell({
  initialNotifications,
}: {
  initialNotifications: AppNotification[];
}) {
  const [open, setOpen] = React.useState(false);
  const [syncedItems, setSyncedItems] = React.useState<
    AppNotification[] | null
  >(null);
  const [readIds, setReadIds] = React.useState<Set<string>>(() => new Set());
  const containerRef = React.useRef<HTMLDivElement>(null);

  // Sinkronisasi pengingat dilakukan non-blocking setelah warm-up tab awal agar tidak berebut koneksi
  React.useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      syncAndFetchNotifications()
        .then((res) => {
          if (active) setSyncedItems(res);
        })
        .catch(() => {});
    }, 1500);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, []);

  const source = syncedItems ?? initialNotifications;
  const items = React.useMemo(
    () =>
      source.map((n) => (readIds.has(n.id) ? { ...n, is_read: true } : n)),
    [source, readIds]
  );

  React.useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    window.addEventListener("mousedown", onClick);
    return () => window.removeEventListener("mousedown", onClick);
  }, [open]);

  const unreadCount = items.filter((n) => !n.is_read).length;

  async function handleMarkOne(id: string) {
    setReadIds((prev) => new Set(prev).add(id));
    await markNotificationRead(id);
  }

  async function handleMarkAll() {
    setReadIds(new Set(items.map((n) => n.id)));
    await markAllNotificationsRead();
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label="Notifikasi jadwal logout"
        className="relative flex h-9 w-9 items-center justify-center rounded-full border border-[#E4E4E7] bg-white text-[#52525B] hover:bg-[#FFF7ED] hover:text-[#EA580C] cursor-pointer"
      >
        <Bell className="h-4 w-4" />
        {unreadCount > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#F9531E] px-1 text-[10px] font-bold text-white">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-2xl border border-[#E4E4E7] bg-white text-[#18181B] z-40">
          <div className="flex items-center justify-between border-b border-[#E4E4E7] px-4 py-3">
            <div>
              <p className="text-sm font-semibold text-[#18181B]">
                Pengingat Jadwal Logout
              </p>
              <p className="text-[11px] text-[#71717A]">
                Diperbarui otomatis saat aplikasi dibuka.
              </p>
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={handleMarkAll}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#EA580C] hover:underline cursor-pointer"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                Tandai semua
              </button>
            )}
          </div>

          <div className="max-h-80 overflow-y-auto divide-y divide-[#E4E4E7]">
            {items.length === 0 ? (
              <p className="px-4 py-6 text-center text-xs text-[#71717A]">
                Belum ada pengingat jadwal logout.
              </p>
            ) : (
              items.map((n) => (
                <div
                  key={n.id}
                  onClick={() => !n.is_read && handleMarkOne(n.id)}
                  className={`px-4 py-3 text-xs transition-colors cursor-pointer ${
                    n.is_read ? "bg-white text-[#71717A]" : "bg-[#FFF7ED] text-[#18181B]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[#18181B]">
                      {n.title}
                    </span>
                    {!n.is_read && (
                      <span className="h-2 w-2 rounded-full bg-[#F9531E]" />
                    )}
                  </div>
                  <p className="mt-1">{n.message}</p>
                </div>
              ))
            )}
          </div>

          <div className="border-t border-[#E4E4E7] px-4 py-2.5 text-center">
            <Link
              href="/logout-schedule"
              onClick={() => setOpen(false)}
              className="text-xs font-semibold text-[#EA580C] hover:underline"
            >
              Lihat Semua Agenda Logout →
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
