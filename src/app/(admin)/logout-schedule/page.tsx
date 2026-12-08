import { fetchAccessLogs } from "@/features/access-logs/actions";
import { LogoutScheduleView } from "@/features/logout-schedule/logout-schedule-view";

export const dynamic = "force-dynamic";

export default async function LogoutSchedulePage() {
  const { items } = await fetchAccessLogs({
    page: 1,
    pageSize: 100,
    includeCount: false,
  });
  const now = new Date();

  return <LogoutScheduleView logs={items} serverNowIso={now.toISOString()} />;
}
