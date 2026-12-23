// Server-only persistence for freemium account state (credits, streak).
// Safe to statically import client.server here because this module is
// server-only; consumer *.functions.ts files must dynamic-import this module.
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { defaultState, todayUtc, type AccountState } from "./credit-logic";

export interface AppStateRow {
  identity_key: string;
  credits_date: string;
  credits_remaining: number;
  shares_date: string | null;
  streak: number;
  last_active_date: string | null;
  total_generations: number;
}

export function rowToState(row: AppStateRow): AccountState {
  return {
    creditsDate: row.credits_date,
    creditsRemaining: Number(row.credits_remaining),
    sharesDate: row.shares_date,
    streak: Number(row.streak),
    lastActiveDate: row.last_active_date,
    totalGenerations: Number(row.total_generations),
  };
}

export async function loadAccountState(identityKey: string): Promise<AccountState> {
  const { data } = await supabaseAdmin
    .from("app_state")
    .select("*")
    .eq("identity_key", identityKey)
    .maybeSingle();
  return data ? rowToState(data as unknown as AppStateRow) : defaultState(todayUtc());
}

export async function saveAccountState(
  identityKey: string,
  state: AccountState,
): Promise<void> {
  await supabaseAdmin.from("app_state").upsert({
    identity_key: identityKey,
    credits_date: state.creditsDate,
    credits_remaining: state.creditsRemaining,
    shares_date: state.sharesDate,
    streak: state.streak,
    last_active_date: state.lastActiveDate,
    total_generations: state.totalGenerations,
    updated_at: new Date().toISOString(),
  });
}
