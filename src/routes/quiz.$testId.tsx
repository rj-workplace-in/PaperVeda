import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, CircleCheck, CircleX, Flag, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";
import { getDeviceId } from "@/lib/device";
import { getExam, type Language } from "@/lib/exams";
import { tr } from "@/lib/i18n";
import { useAuth } from "@/lib/providers";
import { recordActivity } from "@/lib/state.functions";
import {
  computeScore,
  normalizeAnswerText,
  type AttemptAnswers,
  type StoredQuestion,
  type StoredTest,
} from "@/lib/quiz-types";

export const Route = createFileRoute("/quiz/$testId")({
  component: QuizPage,
  head: () => ({
    meta: [
      { title: "Evoluter — Practice test" },
      {
        name: "description",
        content:
          "Attempt your AI-generated practice test with instant feedback and step-by-step explanations.",
      },
      { property: "og:title", content: "Evoluter — Practice test" },
      {
        property: "og:description",
        content: "Attempt your AI-generated practice test with instant feedback.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
});

type AnswerState = {
  status: "unanswered" | "correct" | "wrong";
  choice: number | null;
  text: string | null;
};

const UNANSWERED: AnswerState = { status: "unanswered", choice: null, text: null };

const LEVEL_STYLES: Record<string, string> = {
  normal: "bg-success/15 text-success",
  medium: "bg-warning/15 text-warning",
  hard: "bg-destructive/15 text-destructive",
};

function levelLabel(difficulty: string, dict: ReturnType<typeof tr>): string {
  if (difficulty === "medium") return dict.levelMedium;
  if (difficulty === "hard") return dict.levelHard;
  return dict.levelEasy;
}

function QuizPage() {
  const { testId } = Route.useParams();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [examId, setExamId] = useState("");
  const [language, setLanguage] = useState<Language>("en");
  const [test, setTest] = useState<StoredTest | null>(null);
  const [answers, setAnswers] = useState<AnswerState[]>([]);
  const [idx, setIdx] = useState(0);
  const [fillDraft, setFillDraft] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const startedAt = useRef<number>(Date.now());
  const { user, identityKey } = useAuth();
  const logActivity = useServerFn(recordActivity);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { data, error } = await supabase
        .from("tests")
        .select("id, exam_id, language, questions")
        .eq("id", testId)
        .single();
      if (cancelled) return;
      if (error || !data) {
        setNotFound(true);
        setLoading(false);
        return;
      }
      const stored = data.questions as unknown as StoredTest;
      setExamId(data.exam_id);
      setLanguage((data.language as Language) ?? "en");
      setTest(stored);
      setAnswers(stored.questions.map(() => ({ ...UNANSWERED })));
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [testId]);

  const t = tr(language);
  const exam = useMemo(() => getExam(examId), [examId]);
  const marks = exam?.marksPerQuestion ?? 1;
  const negative = exam?.negativeMarks ?? 0;

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (notFound || !test || answers.length !== test.questions.length) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-background px-4 text-center">
        <p className="font-display text-xl font-semibold">{t.testNotFound}</p>
        <button
          onClick={() => navigate({ to: "/" })}
          className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary/90"
        >
          {t.backHome}
        </button>
      </div>
    );
  }

  const question: StoredQuestion | undefined = test.questions[idx];
  if (!question) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-background px-4 text-center">
        <p className="font-display text-xl font-semibold">{t.errGeneric}</p>
        <button
          onClick={() => navigate({ to: "/" })}
          className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary/90"
        >
          {t.backHome}
        </button>
      </div>
    );
  }
  const state: AnswerState = answers[idx] ?? UNANSWERED;
  const answered = state.status !== "unanswered";
  const options = question.options ?? [];

  const lockIn = (choice: number | null, text: string | null, correct: boolean) => {
    setAnswers((prev) =>
      prev.map((a, i) =>
        i === idx ? { status: correct ? "correct" : "wrong", choice, text } : a,
      ),
    );
  };

  const checkFill = () => {
    if (answered || !fillDraft.trim()) return;
    const correct =
      normalizeAnswerText(fillDraft) === normalizeAnswerText(question.answer_text ?? "");
    lockIn(null, fillDraft, correct);
  };

  const goTo = (next: number) => {
    const clamped = Math.min(Math.max(0, next), test.questions.length - 1);
    setIdx(clamped);
    setFillDraft(answers[clamped]?.text ?? "");
  };

  const unansweredCount = answers.filter((a) => a.status === "unanswered").length;

  const finish = async () => {
    if (unansweredCount > 0) {
      const ok = window.confirm(t.finishConfirm.replace("{n}", String(unansweredCount)));
      if (!ok) return;
    }
    setSubmitting(true);
    try {
      const { score, correctCount, wrongCount, skipped } = computeScore(
        answers,
        marks,
        negative,
      );
      const choices = answers.map((a) => ({
        choice: a.choice,
        text: a.text,
        correct: a.status === "correct" ? true : a.status === "wrong" ? false : null,
      }));
      const payload: AttemptAnswers = {
        choices,
        durationSeconds: Math.round((Date.now() - startedAt.current) / 1000),
      };
      const { data, error } = await supabase
        .from("attempts")
        .insert({
          test_id: testId,
          device_id: getDeviceId(),
          ...(user ? { user_id: user.id } : {}),
          answers: payload as unknown as Json,
          score,
          max_score: test.questions.length * marks,
          correct_count: correctCount,
          wrong_count: wrongCount,
          skipped_count: skipped,
        })
        .select("id")
        .single();
      if (error || !data) {
        toast.error(t.errGeneric);
        setSubmitting(false);
        return;
      }
      // Finishing a test is a study activity: it keeps the daily streak alive.
      void logActivity({ data: { identityKey } }).catch(() => {});
      navigate({ to: "/results/$attemptId", params: { attemptId: data.id } });
    } catch {
      toast.error(t.errGeneric);
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-background pb-28">
      <header className="sticky top-0 z-40 border-b border-border bg-background/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-3xl flex-col gap-2 px-4 py-3">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="truncate font-display text-base font-bold">{test.title}</div>
              <div className="text-xs text-muted-foreground">
                {getExam(examId)?.fullName} · {marks} {t.marksLabel}
                {negative > 0 && ` · ${t.negativeNote.replace("{n}", String(negative))}`}
              </div>
            </div>
            <div className="shrink-0 text-xs font-semibold text-muted-foreground">
              {t.question} {idx + 1}/{test.questions.length}
            </div>
          </div>
          <div className="flex gap-1">
            {test.questions.map((_, i) => (
              <button
                key={i}
                onClick={() => goTo(i)}
                className={
                  "h-1.5 flex-1 rounded-full transition-colors " +
                  (i === idx
                    ? "bg-primary"
                    : answers[i]?.status === "correct"
                      ? "bg-success/70"
                      : answers[i]?.status === "wrong"
                        ? "bg-destructive/70"
                        : "bg-muted")
                }
                aria-label={`${t.question} ${i + 1}`}
              />
            ))}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 pt-6">
        <div key={idx} className="animate-rise rounded-3xl border border-border card-glow p-5 md:p-7">
          <div className="mb-3 flex items-center gap-2">
            <span className="rounded-md bg-secondary px-2 py-0.5 text-[11px] font-semibold text-secondary-foreground">
              {question.type === "fill_blank"
                ? "Fill in the blank"
                : question.type === "statement"
                  ? "Statement-based"
                  : "MCQ"}
            </span>
            <span
              className={
                "rounded-md px-2 py-0.5 text-[11px] font-semibold " +
                (LEVEL_STYLES[question.difficulty] ?? LEVEL_STYLES["normal"])
              }
            >
              {levelLabel(question.difficulty, t)}
            </span>
            <span className="text-[11px] font-medium text-muted-foreground">{question.topic}</span>
          </div>

          <p className="whitespace-pre-line font-display text-lg font-semibold leading-relaxed">
            {question.question}
          </p>

          {question.type === "fill_blank" ? (
            <div className="mt-5 flex flex-col gap-2 sm:flex-row">
              <input
                value={answered ? (state.text ?? "") : fillDraft}
                onChange={(e) => setFillDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") checkFill();
                }}
                disabled={answered}
                placeholder={t.fillPlaceholder}
                className="flex-1 rounded-xl border border-input bg-background px-4 py-3 text-sm outline-none placeholder:text-muted-foreground/60 focus:ring-2 focus:ring-ring disabled:opacity-70"
              />
              {!answered && (
                <button
                  onClick={checkFill}
                  className="rounded-xl bg-primary px-5 py-3 text-sm font-bold text-primary-foreground hover:bg-primary/90"
                >
                  {t.checkAnswer}
                </button>
              )}
            </div>
          ) : (
            <div className="mt-5 space-y-2.5">
              {options.map((option, i) => {
                const isChoice = state.choice === i;
                const isTrue = question.answer_index === i;
                let cls = "border-border bg-background hover:border-primary/60";
                if (answered && isTrue) {
                  cls = "border-success bg-success/15";
                } else if (answered && isChoice && !isTrue) {
                  cls = "border-destructive bg-destructive/15";
                } else if (answered) {
                  cls = "border-border bg-background opacity-60";
                }
                return (
                  <button
                    key={i}
                    disabled={answered}
                    onClick={() => lockIn(i, null, isTrue)}
                    className={
                      "flex w-full items-start gap-3 rounded-xl border px-4 py-3 text-left text-sm transition-all disabled:cursor-default " +
                      cls
                    }
                  >
                    <span
                      className={
                        "mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-xs font-bold " +
                        (answered && isTrue
                          ? "bg-success text-background"
                          : answered && isChoice
                            ? "bg-destructive text-background"
                            : "bg-secondary text-secondary-foreground")
                      }
                    >
                      {String.fromCharCode(65 + i)}
                    </span>
                    <span className="leading-relaxed">{option}</span>
                  </button>
                );
              })}
            </div>
          )}

          {answered && (
            <div className="animate-rise mt-5 space-y-3">
              <div
                className={
                  "flex items-center gap-2 rounded-xl border px-4 py-3 text-sm font-semibold " +
                  (state.status === "correct"
                    ? "border-success/50 bg-success/10 text-success"
                    : "border-destructive/50 bg-destructive/10 text-destructive")
                }
              >
                {state.status === "correct" ? (
                  <CircleCheck className="h-5 w-5" />
                ) : (
                  <CircleX className="h-5 w-5" />
                )}
                {state.status === "correct" ? t.correct : t.incorrect}
                {state.status === "wrong" && negative > 0 && (
                  <span className="ml-1 text-xs font-medium opacity-80">
                    ({t.negativeNote.replace("{n}", String(negative))})
                  </span>
                )}
              </div>

              {state.status === "wrong" && (
                <div className="rounded-xl border border-border bg-card px-4 py-3 text-sm">
                  <span className="text-muted-foreground">{t.correctAnswer}: </span>
                  <span className="font-semibold">
                    {question.type === "fill_blank"
                      ? question.answer_text
                      : (options[question.answer_index ?? 0] ?? "—")}
                  </span>
                </div>
              )}

              {question.explanation_steps.length > 0 && (
                <div className="rounded-xl border border-primary/30 bg-primary/5 px-4 py-4">
                  <div className="mb-2 text-xs font-bold uppercase tracking-wide text-primary">
                    {t.explanation}
                  </div>
                  <ol className="space-y-2">
                    {question.explanation_steps.map((s, i) => (
                      <li key={i} className="flex gap-2.5 text-sm leading-relaxed">
                        <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-primary/15 text-[11px] font-bold text-primary">
                          {i + 1}
                        </span>
                        <span>{s}</span>
                      </li>
                    ))}
                  </ol>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="mt-5 flex items-center justify-between gap-3">
          <button
            onClick={() => goTo(idx - 1)}
            disabled={idx === 0}
            className="flex items-center gap-1.5 rounded-xl border border-border px-4 py-2.5 text-sm font-semibold hover:bg-accent disabled:opacity-40"
          >
            <ArrowLeft className="h-4 w-4" />
            {t.prev}
          </button>
          {idx < test.questions.length - 1 ? (
            <button
              onClick={() => goTo(idx + 1)}
              className="flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2.5 text-sm font-bold text-primary-foreground hover:bg-primary/90"
            >
              {t.next}
              <ArrowRight className="h-4 w-4" />
            </button>
          ) : (
            <span className="text-xs text-muted-foreground">
              {unansweredCount} {t.unanswered}
            </span>
          )}
        </div>
      </main>

      <div className="fixed inset-x-0 bottom-0 border-t border-border bg-background/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 px-4 py-3">
          <div className="text-xs text-muted-foreground">
            {t.question} {idx + 1}/{test.questions.length}
          </div>
          <button
            onClick={finish}
            disabled={submitting}
            className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-primary to-primary-glow px-5 py-2.5 font-display text-sm font-bold text-primary-foreground hover:opacity-90 disabled:opacity-60"
          >
            {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Flag className="h-4 w-4" />}
            {t.finish}
          </button>
        </div>
      </div>
    </div>
  );
}
