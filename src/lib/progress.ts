import { supabase } from "@/integrations/supabase/client";
import type { StoredTest } from "./quiz-types";

export interface TopicStat {
  topic: string;
  answered: number;
  correct: number;
}

export interface ProgressAttempt {
  id: string;
  test_id: string;
  score: number;
  max_score: number;
  correct_count: number;
  wrong_count: number;
  skipped_count: number;
  created_at: string;
  durationSeconds: number;
  choices: { correct: boolean | null; choice: number | null; text: string | null }[];
}

export interface ProgressData {
  tests: { id: string; exam_id: string; created_at: string; test: StoredTest }[];
  attempts: ProgressAttempt[];
  topicStats: TopicStat[];
  overall: { answered: number; correct: number };
}

export async function loadProgress(
  deviceId: string,
  userId?: string | null,
): Promise<ProgressData> {
  const testsQuery = supabase
    .from("tests")
    .select("id, exam_id, questions, created_at")
    .order("created_at", { ascending: false });
  const attemptsQuery = supabase
    .from("attempts")
    .select(
      "id, test_id, score, max_score, correct_count, wrong_count, skipped_count, answers, created_at",
    )
    .order("created_at", { ascending: false });

  // Signed-in users see their account rows plus anything still on this device.
  if (userId) {
    testsQuery.or(`user_id.eq.${userId},device_id.eq.${deviceId}`);
    attemptsQuery.or(`user_id.eq.${userId},device_id.eq.${deviceId}`);
  } else {
    testsQuery.eq("device_id", deviceId);
    attemptsQuery.eq("device_id", deviceId);
  }

  const [testsRes, attemptsRes] = await Promise.all([testsQuery, attemptsQuery]);

  const tests = (testsRes.data ?? []).map((row) => ({
    id: row.id as string,
    exam_id: row.exam_id as string,
    created_at: row.created_at as string,
    test: row.questions as unknown as StoredTest,
  }));

  const attempts: ProgressAttempt[] = (attemptsRes.data ?? []).map((row) => {
    const answers = (row.answers ?? {}) as {
      choices?: { correct: boolean | null; choice: number | null; text: string | null }[];
      durationSeconds?: number;
    };
    return {
      id: row.id as string,
      test_id: row.test_id as string,
      score: Number(row.score),
      max_score: Number(row.max_score),
      correct_count: Number(row.correct_count),
      wrong_count: Number(row.wrong_count),
      skipped_count: Number(row.skipped_count),
      created_at: row.created_at as string,
      durationSeconds: answers.durationSeconds ?? 0,
      choices: answers.choices ?? [],
    };
  });

  const map = new Map<string, TopicStat>();
  let answered = 0;
  let correct = 0;
  for (const attempt of attempts) {
    const test = tests.find((t) => t.id === attempt.test_id);
    if (!test) continue;
    attempt.choices.forEach((choice, i) => {
      const question = test.test.questions[i];
      if (!question) return;
      const isAnswered = choice.choice !== null || (choice.text ?? "").trim() !== "";
      if (!isAnswered) return;
      answered += 1;
      const wasCorrect = choice.correct === true;
      if (wasCorrect) correct += 1;
      const topic = question.topic || "General";
      const stat = map.get(topic) ?? { topic, answered: 0, correct: 0 };
      stat.answered += 1;
      if (wasCorrect) stat.correct += 1;
      map.set(topic, stat);
    });
  }

  const topicStats = [...map.values()].sort((a, b) => {
    const accA = a.correct / Math.max(1, a.answered);
    const accB = b.correct / Math.max(1, b.answered);
    if (accA !== accB) return accA - accB;
    return b.answered - a.answered;
  });

  return { tests, attempts, topicStats, overall: { answered, correct } };
}

export function heatClass(answered: number, correct: number): string {
  if (!answered) return "bg-heat-none text-muted-foreground";
  const acc = correct / answered;
  if (acc >= 0.8) return "bg-heat-strong text-background";
  if (acc >= 0.6) return "bg-heat-ok text-background";
  if (acc >= 0.4) return "bg-heat-warn text-background";
  return "bg-heat-bad text-background";
}

export function accuracyLabel(answered: number, correct: number): string {
  if (!answered) return "—";
  return `${Math.round((correct / answered) * 100)}%`;
}
