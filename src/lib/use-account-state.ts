import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getAccountState, type AccountStateView } from "./state.functions";
import { useAuth } from "./providers";

/** Daily credits, streak and share availability for the current identity. */
export function useAccountState() {
  const { identityKey } = useAuth();
  const fetchState = useServerFn(getAccountState);

  const query = useQuery({
    queryKey: ["account-state", identityKey],
    queryFn: () => fetchState({ data: { identityKey } }),
  });

  const state: AccountStateView | null = query.data ?? null;

  return {
    dailyCredits: state?.dailyCredits ?? 5,
    creditsRemaining: state?.creditsRemaining ?? null,
    streak: state?.streak ?? null,
    lastActiveDate: state?.lastActiveDate ?? null,
    totalGenerations: state?.totalGenerations ?? 0,
    canShareToday: state?.canShareToday ?? true,
    loading: query.isPending,
    refresh: () => void query.refetch(),
  };
}
