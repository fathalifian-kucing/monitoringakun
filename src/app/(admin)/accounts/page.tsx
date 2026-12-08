import { fetchAccountsWithSlots } from "@/features/accounts/actions";
import { AccountsView } from "@/features/accounts/accounts-view";
import { getWibParts } from "@/lib/time/wib";

export const dynamic = "force-dynamic";

export default async function AccountsPage() {
  const accounts = await fetchAccountsWithSlots();
  const now = new Date();
  const todayWib = getWibParts(now).dateStr;

  return (
    <AccountsView
      initialAccounts={accounts}
      todayWib={todayWib}
      nowIso={now.toISOString()}
    />
  );
}
