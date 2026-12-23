import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  IDENTITY_KEY_RE,
  applyActivity,
  applyShare,
  rolledOver,
  todayUtc,
  BASE_DAILY_CREDITS,
  type AccountState,
} from "./credit-logic";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface AccountStateView {
  dailyCredits: number;
  creditsRemaining: number;
  streak: number;
  lastActiveDate: string | null;
  totalGenerations: number;
  canShareToday: boolean;
}

async function loadState(identityKey: string): Promise<AccountState> {
  const h = await import("./app-state.server");
  return h.loadAccountState(identityKey);
}

async function saveState(identityKey: string, state: AccountState): Promise<void> {
  const h = await import("./app-state.server");
  await h.saveAccountState(identityKey, state);
}

export const getAccountState = createServerFn({ method: "POST" })
  .inputValidator((input: { identityKey: string }) => input)
  .handler(async ({ data }): Promise<AccountStateView | null> => {
    if (!IDENTITY_KEY_RE.test(data.identityKey)) return null;
    const today = todayUtc();
    const s = rolledOver(await loadState(data.identityKey), today);
    return {
      dailyCredits: BASE_DAILY_CREDITS,
      creditsRemaining: s.creditsRemaining,
      streak: s.streak,
      lastActiveDate: s.lastActiveDate,
      totalGenerations: s.totalGenerations,
      canShareToday: s.sharesDate !== today,
    };
  });

/** Daily study check-in (or any study activity) — keeps/extends the streak. */
export const recordActivity = createServerFn({ method: "POST" })
  .inputValidator((input: { identityKey: string }) => input)
  .handler(async ({ data }) => {
    if (!IDENTITY_KEY_RE.test(data.identityKey)) return null;
    const today = todayUtc();
    const s = applyActivity(await loadState(data.identityKey), today);
    await saveState(data.identityKey, s);
    return { streak: s.streak, lastActiveDate: s.lastActiveDate };
  });

/** Referral loop: the first share each day grants +2 credits. */
export const recordShare = createServerFn({ method: "POST" })
  .inputValidator((input: { identityKey: string }) => input)
  .handler(async ({ data }) => {
    if (!IDENTITY_KEY_RE.test(data.identityKey)) return null;
    const today = todayUtc();
    const { state, granted } = applyShare(await loadState(data.identityKey), today);
    if (!granted) {
      return { granted: false, creditsRemaining: state.creditsRemaining };
    }
    await saveState(data.identityKey, state);
    return { granted: true, creditsRemaining: state.creditsRemaining };
  });

/**
 * On sign-in, attach this device's anonymous tests and attempts to the
 * account so progress follows the user across devices.
 */
export const claimDeviceData = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { deviceId: string }) => input)
  .handler(async ({ data, context }) => {
    if (!UUID_RE.test(data.deviceId)) return { claimed: 0 };
    const { count: claimedTests } = await context.supabase
      .from("tests")
      .update({ user_id: context.userId })
      .eq("device_id", data.deviceId)
      .is("user_id", null);
    const { count: claimedAttempts } = await context.supabase
      .from("attempts")
      .update({ user_id: context.userId })
      .eq("device_id", data.deviceId)
      .is("user_id", null);
    return { claimed: (claimedTests ?? 0) + (claimedAttempts ?? 0) };
  });
