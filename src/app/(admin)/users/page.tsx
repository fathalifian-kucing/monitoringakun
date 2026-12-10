import { fetchAccountsWithSlots } from "@/features/accounts/actions";
import {
  fetchAccessLogs,
  fetchAccessLogTabCounts,
} from "@/features/access-logs/actions";
import { AccessLogsView } from "@/features/access-logs/access-logs-view";
import { getWibParts } from "@/lib/time/wib";

export const dynamic = "force-dynamic";

export default async function UsersPage({
  searchParams,
}: {
  searchParams: Promise<{
    account?: string;
    slot?: string;
    pkg?: string;
    q?: string;
    view?: string;
    page?: string;
    size?: string;
  }>;
}) {
  const params = await searchParams;
  const view = params.view === "expired" ? "expired" : "active";
  const page = Math.max(1, Number(params.page ?? 1) || 1);
  const pageSize = [25, 50, 100].includes(Number(params.size ?? 25))
    ? Number(params.size)
    : 25;

  const now = new Date();
  const nowIso = now.toISOString();
  const todayWib = getWibParts(now).dateStr;

  const filterParams = {
    accountId: params.account,
    slotNumber: params.slot ? Number(params.slot) : undefined,
    packageType: params.pkg,
    search: params.q,
    nowIso,
  };

  const [accounts, logsRes, tabCounts] = await Promise.all([
    fetchAccountsWithSlots(),
    fetchAccessLogs({
      ...filterParams,
      lifecycle: view,
      page,
      pageSize,
    }),
    fetchAccessLogTabCounts(filterParams),
  ]);

  return (
    <AccessLogsView
      logs={logsRes.items}
      total={logsRes.total}
      activeCount={tabCounts.activeCount}
      expiredCount={tabCounts.expiredCount}
      activeView={view}
      accounts={accounts}
      todayWib={todayWib}
      nowIso={nowIso}
      currentPage={page}
      pageSize={pageSize}
      initialAccountId={params.account ?? ""}
      initialSlotNumber={params.slot ?? ""}
      initialPackageType={params.pkg ?? ""}
      initialSearch={params.q ?? ""}
    />
  );
}
