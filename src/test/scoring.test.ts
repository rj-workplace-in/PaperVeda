import { describe, expect, it } from "vitest";
import { computeScore, normalizeAnswerText } from "@/lib/quiz-types";

describe("scoring rules", () => {
  it("school exams: +1 for correct, 0 for wrong, skipped score nothing", () => {
    const res = computeScore(
      [{ status: "correct" }, { status: "wrong" }, { status: "unanswered" }],
      1,
      0,
    );
    expect(res.score).toBe(1);
    expect(res.correctCount).toBe(1);
    expect(res.wrongCount).toBe(1);
    expect(res.skipped).toBe(1);
  });

  it("GPSC/UPSC statement MCQs: 1/3 negative marking (−0.33 per wrong)", () => {
    const res = computeScore(
      [{ status: "correct" }, { status: "wrong" }, { status: "wrong" }],
      1,
      0.33,
    );
    expect(res.score).toBe(0.34);
  });

  it("all-wrong GPSC attempt goes negative", () => {
    const res = computeScore(
      [{ status: "wrong" }, { status: "wrong" }, { status: "wrong" }],
      1,
      0.33,
    );
    expect(res.score).toBe(-0.99);
  });
});

describe("fill-in-the-blank matching", () => {
  it("ignores case and punctuation", () => {
    expect(normalizeAnswerText("  Photosynthesis! ")).toBe(normalizeAnswerText("photosynthesis"));
  });
});
