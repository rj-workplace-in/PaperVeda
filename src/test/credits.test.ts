import { describe, expect, it } from "vitest";
import {
  applyActivity,
  applyGeneration,
  applyShare,
  rolledOver,
  spendCredit,
  defaultState,
  BASE_DAILY_CREDITS,
  SHARE_BONUS_CREDITS,
  todayUtc,
  type AccountState,
} from "@/lib/credit-logic";

const DAY1 = "2026-01-01";
const DAY2 = "2026-01-02";
const DAY3 = "2026-01-05"; // gap of 3 days

function fresh(day = DAY1): AccountState {
  return defaultState(day);
}

describe("daily AI credits", () => {
  it("grants 5 credits for a new identity", () => {
    const s = fresh();
    expect(BASE_DAILY_CREDITS).toBe(5);
    expect(s.creditsRemaining).toBe(5);
  });

  it("spends one credit per successful generation", () => {
    const s = fresh(DAY1);
    const gate = applyGeneration(s, DAY1);
    expect(gate.allowed).toBe(true);
    const after = spendCredit(gate.state);
    expect(after.creditsRemaining).toBe(4);
    expect(after.totalGenerations).toBe(1);
  });

  it("denies generation when the daily credits are exhausted", () => {
    let s = fresh(DAY1);
    for (let i = 0; i < BASE_DAILY_CREDITS; i++) {
      const gate = applyGeneration(s, DAY1);
      expect(gate.allowed).toBe(true);
      s = spendCredit(gate.state);
    }
    expect(s.creditsRemaining).toBe(0);
    expect(applyGeneration(s, DAY1).allowed).toBe(false);
  });

  it("resets the allowance to 5 on the next day", () => {
    const exhausted = { ...fresh(DAY1), creditsRemaining: 0, totalGenerations: 5 };
    const next = rolledOver(exhausted, DAY2);
    expect(next.creditsRemaining).toBe(BASE_DAILY_CREDITS);
    expect(applyGeneration(next, DAY2).allowed).toBe(true);
    // Same day keeps the remaining balance.
    expect(rolledOver(next, DAY2).creditsRemaining).toBe(BASE_DAILY_CREDITS);
  });
});

describe("share bonus", () => {
  it("grants +2 credits on the first share of the day", () => {
    const s = fresh(DAY1);
    const { state, granted } = applyShare(s, DAY1);
    expect(granted).toBe(true);
    expect(state.creditsRemaining).toBe(BASE_DAILY_CREDITS + SHARE_BONUS_CREDITS);
    expect(SHARE_BONUS_CREDITS).toBe(2);
  });

  it("does not grant again on the same day", () => {
    const s = fresh(DAY1);
    const first = applyShare(s, DAY1).state;
    const second = applyShare(first, DAY1);
    expect(second.granted).toBe(false);
    expect(second.state.creditsRemaining).toBe(BASE_DAILY_CREDITS + SHARE_BONUS_CREDITS);
  });

  it("grants again on a new day", () => {
    const s = fresh(DAY1);
    const shared = applyShare(s, DAY1).state;
    const nextDay = applyShare(shared, DAY2);
    expect(nextDay.granted).toBe(true);
  });

  it("bonus survives into the same day's remaining balance", () => {
    let s = fresh(DAY1);
    s = applyShare(s, DAY1).state;
    for (let i = 0; i < BASE_DAILY_CREDITS + SHARE_BONUS_CREDITS; i++) {
      const gate = applyGeneration(s, DAY1);
      expect(gate.allowed).toBe(true);
      s = spendCredit(gate.state);
    }
    expect(applyGeneration(s, DAY1).allowed).toBe(false);
  });
});

describe("study streak", () => {
  it("starts at 1 on the first check-in", () => {
    const s = applyActivity(fresh(DAY1), DAY1);
    expect(s.streak).toBe(1);
    expect(s.lastActiveDate).toBe(DAY1);
  });

  it("keeps the streak when active twice on the same day", () => {
    const s = applyActivity(fresh(DAY1), DAY1);
    const again = applyActivity(s, DAY1);
    expect(again.streak).toBe(1);
  });

  it("increments when yesterday was active", () => {
    const s = applyActivity(fresh(DAY1), DAY1);
    expect(applyActivity(s, DAY2).streak).toBe(2);
  });

  it("resets to 1 after a gap of more than one day", () => {
    const s = applyActivity(fresh(DAY1), DAY1);
    expect(applyActivity(s, DAY3).streak).toBe(1);
  });

  it("streak activity does not consume credits", () => {
    const s = applyActivity(fresh(DAY1), DAY1);
    expect(s.creditsRemaining).toBe(BASE_DAILY_CREDITS);
  });
});

describe("todayUtc", () => {
  it("formats the UTC date", () => {
    expect(todayUtc(new Date(Date.UTC(2026, 0, 1, 23, 30)))).toBe("2026-01-01");
  });
});
