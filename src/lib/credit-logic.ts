/**
 * Pure freemium state logic for Evoluter: daily AI credits, share bonus and
 * study streaks. Kept free of I/O so unit tests can exercise every rule.
 *
 * Identity keys look like "device:<uuid>" or "user:<uuid>".
 */

export const BASE_DAILY_CREDITS = 5;
export const SHARE_BONUS_CREDITS = 2;

export interface AccountState {
  /** YYYY-MM-DD (UTC) the current credit allowance was granted on. */
  creditsDate: string;
  creditsRemaining: number;
  /** Day the share bonus was last granted, or null. */
  sharesDate: string | null;
  streak: number;
  lastActiveDate: string | null;
  totalGenerations: number;
}

export function todayUtc(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10);
}

export function defaultState(today: string): AccountState {
  return {
    creditsDate: today,
    creditsRemaining: BASE_DAILY_CREDITS,
    sharesDate: null,
    streak: 0,
    lastActiveDate: null,
    totalGenerations: 0,
  };
}

function dayGap(from: string, to: string): number {
  const a = Date.parse(`${from}T00:00:00Z`);
  const b = Date.parse(`${to}T00:00:00Z`);
  return Math.round((b - a) / 86_400_000);
}

/** Grant a fresh daily allowance once the stored day is over. */
export function rolledOver(state: AccountState, today: string): AccountState {
  if (state.creditsDate === today) return state;
  return { ...state, creditsDate: today, creditsRemaining: BASE_DAILY_CREDITS };
}

/**
 * Attempt to spend one credit on an AI test generation.
 * Returns the (rolled-over) state and whether the generation may proceed.
 * The credit is NOT decremented here — persist the returned state with
 * creditsRemaining - 1 only after the generation actually succeeds.
 */
export function applyGeneration(
  state: AccountState,
  today: string,
): { state: AccountState; allowed: boolean } {
  const s = rolledOver(state, today);
  if (s.creditsRemaining <= 0) return { state: s, allowed: false };
  return { state: s, allowed: true };
}

/** Spend a credit after a successful generation. */
export function spendCredit(state: AccountState): AccountState {
  return {
    ...state,
    creditsRemaining: Math.max(0, state.creditsRemaining - 1),
    totalGenerations: state.totalGenerations + 1,
  };
}

/**
 * First share of the day grants the referral bonus; later shares are free.
 */
export function applyShare(
  state: AccountState,
  today: string,
): { state: AccountState; granted: boolean } {
  const s = rolledOver(state, today);
  if (s.sharesDate === today) return { state: s, granted: false };
  return {
    state: { ...s, creditsRemaining: s.creditsRemaining + SHARE_BONUS_CREDITS, sharesDate: today },
    granted: true,
  };
}

/** Daily study check-in: continues a streak when yesterday was active. */
export function applyActivity(state: AccountState, today: string): AccountState {
  const s = rolledOver(state, today);
  if (s.lastActiveDate === today) return s;
  if (s.lastActiveDate === null) return { ...s, streak: 1, lastActiveDate: today };
  const gap = dayGap(s.lastActiveDate, today);
  const streak = gap === 1 ? s.streak + 1 : 1;
  return { ...s, streak, lastActiveDate: today };
}

export const IDENTITY_KEY_RE = /^(device|user):[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
