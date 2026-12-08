import { fetchAccessLogs } from "@/features/access-logs/actions";
import { HistoryView } from "@/features/history/history-view";

export const dynamic = "force-dynamic";

export default async function HistoryPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const params = await searchParams;
  const tab = params.tab === "archived" ? "archived" : "ended";
  const now = new Date();
  const nowMs = now.getTime();

  const [activeRes, archivedRes] = await Promise.all([
    fetchAccessLogs({
      onlyArchived: false,
      page: 1,
      pageSize: 100,
      includeCount: false,
    }),
    fetchAccessLogs({
      onlyArchived: true,
      page: 1,
      pageSize: 100,
      includeCount: false,
    }),
  ]);

  const endedLogs = activeRes.items.filter(
    (l) => new Date(l.logout_at).getTime() <= nowMs
  );

  return (
    <HistoryView
      key={tab}
      initialTab={tab}
      endedLogs={endedLogs}
      archivedLogs={archivedRes.items}
      nowIso={now.toISOString()}
    />
  );
}
