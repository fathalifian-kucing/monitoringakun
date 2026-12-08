import { fetchAccountsWithSlots } from "@/features/accounts/actions";
import { fetchAccessLogs } from "@/features/access-logs/actions";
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
    page?: string;
    size?: string;
  }>;
}) {
  const params = await searchParams;
  const page = Math.max(1, Number(params.page ?? 1) || 1);
  const pageSize = [25, 50, 100].includes(Number(params.size ?? 25))
    ? Number(params.size)
    : 25;

  const [accounts, logsRes] = await Promise.all([
    fetchAccountsWithSlots(),
    fetchAccessLogs({
      accountId: params.account,
      slotNumber: params.slot ? Number(params.slot) : undefined,
      packageType: params.pkg,
      search: params.q,
      page,
      pageSize,
    }),
  ]);

  const now = new Date();
  const todayWib = getWibParts(now).dateStr;

  return (
    <AccessLogsView
      logs={logsRes.items}
      total={logsRes.total}
      accounts={accounts}
      todayWib={todayWib}
      nowIso={now.toISOString()}
      currentPage={page}
      pageSize={pageSize}
      initialAccountId={params.account ?? ""}
      initialSlotNumber={params.slot ?? ""}
      initialPackageType={params.pkg ?? ""}
      initialSearch={params.q ?? ""}
    />
  );
}
