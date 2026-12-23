import { describe, expect, it } from "vitest";
import {
  DEFAULT_QUESTION_COUNT,
  QUESTION_COUNT_OPTIONS,
  tierCounts,
} from "@/lib/exams";

describe("tierCounts", () => {
  it("splits 75 evenly into 25/25/25 (normal/medium/hard)", () => {
    expect(tierCounts(75)).toEqual({ normal: 25, medium: 25, hard: 25 });
  });

  it("splits 50 into 17/17/16 without losing or adding questions", () => {
    expect(tierCounts(50)).toEqual({ normal: 17, medium: 17, hard: 16 });
  });

  it("splits 100 into 34/33/33 without losing or adding questions", () => {
    expect(tierCounts(100)).toEqual({ normal: 34, medium: 33, hard: 33 });
  });

  it("tiers always sum exactly to the requested total", () => {
    for (const total of QUESTION_COUNT_OPTIONS) {
      const tiers = tierCounts(total);
      expect(tiers.normal + tiers.medium + tiers.hard).toBe(total);
    }
  });

  it("offers 50–100 question papers with a 75 default", () => {
    expect(QUESTION_COUNT_OPTIONS).toEqual([50, 75, 100]);
    expect(QUESTION_COUNT_OPTIONS).toContain(DEFAULT_QUESTION_COUNT);
  });
});
