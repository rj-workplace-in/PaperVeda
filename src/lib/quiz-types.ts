export type QuestionType = "mcq" | "fill_blank" | "statement";

export interface StoredQuestion {
  type: QuestionType;
  question: string;
  options: string[] | null;
  answer_index: number | null;
  answer_text: string | null;
  explanation_steps: string[];
  topic: string;
  difficulty: string;
}

export interface StoredTest {
  title: string;
  subject: string;
  topics: string[];
  questions: StoredQuestion[];
}

export interface AttemptChoice {
  choice: number | null;
  text: string | null;
  correct: boolean | null;
}

export interface AttemptAnswers {
  choices: AttemptChoice[];
  durationSeconds: number;
}

export function normalizeAnswerText(value: string): string {
  return value
    .toLowerCase()
    .replace(/[.,!?;:"'()]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export type ScoreStatus = "unanswered" | "correct" | "wrong";

/**
 * Marking rules: correct answers earn `marksPerQuestion`, wrong answers
 * cost `negativeMarks` (0 for school/entrance, 1/3 for GPSC/UPSC),
 * skipped questions score nothing.
 */
export function computeScore(
  answers: { status: ScoreStatus }[],
  marksPerQuestion: number,
  negativeMarks: number,
): { score: number; correctCount: number; wrongCount: number; skipped: number } {
  let score = 0;
  let correctCount = 0;
  let wrongCount = 0;
  let skipped = 0;
  for (const a of answers) {
    if (a.status === "unanswered") {
      skipped += 1;
    } else if (a.status === "correct") {
      score += marksPerQuestion;
      correctCount += 1;
    } else {
      score -= negativeMarks;
      wrongCount += 1;
    }
  }
  return { score: Math.round(score * 100) / 100, correctCount, wrongCount, skipped };
}
