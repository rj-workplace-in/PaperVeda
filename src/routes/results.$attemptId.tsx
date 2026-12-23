import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { CircleCheck, CircleX, Loader2, MinusCircle } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { getExam } from "@/lib/exams";
import { tr } from "@/lib/i18n";
import { accuracyLabel, heatClass, loadProgress, type ProgressData } from "@/lib/progress";
import { useAuth } from "@/lib/providers";
import type { Language } from "@/lib/exams";
import type { StoredTest } from "@/lib/quiz-types";
import { AppShell } from "@/components/app-shell";

export const Route = createFileRoute("/results/$attemptId")({
  component: ResultsPage,
  head: () => ({
    meta: [
      { title: "Evoluter — Test results" },
      {
        name: "description",
        content: "Your score, topic-level weakness heatmap and full answer review.",
      },
      { property: "og:title", content: "Evoluter — Test results" },
      { property: "og:description", content: "Your score, weakness heatmap and answer review." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
})

interface AttemptRow {
  id: string;
  test_id: string;
  score: number;
  max_score: number;
  correct_count: number;
  wrong_count: number;
  skipped_count: number;
  created_at: string;
  choices: { choice: number | null; text: string | null; correct: boolean | null }[];
  durationSeconds: number;
}

function formatDuration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

function ResultsPage() {
  const { attemptId } = Route.useParams();
  const navigate = useNavigate();
  const { user, deviceId } = useAuth();

  const [loading, setLoading] = useState(true);
  const [missing, setMissing] = useState(false);
  const [examId, setExamId] = useState("");
  const [language, setLanguage] = useState<Language>("en");
  const [attempt, setAttempt] = useState<AttemptRow | null>(null);
  const [test, setTest] = useState<StoredTest | null>(null);
  const [progress, setProgress] = useState<ProgressData | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { data, error } = await supabase
        .from("attempts")
        .select(
          "id, test_id, score, max_score, correct_count, wrong_count, skipped_count, answers, created_at",
        )
        .eq("id", attemptId)
        .single();
      if (cancelled) return;
      if (error || !data) {
        setMissing(true);
        setLoading(false);
        return;
      }
      const answers = (data.answers ?? {}) as {
        choices?: AttemptRow["choices"];
        durationSeconds?: number;
      };
      setAttempt({
        id: data.id,
        test_id: data.test_id,
        score: Number(data.score),
        max_score: Number(data.max_score),
        correct_count: Number(data.correct_count),
        wrong_count: Number(data.wrong_count),
        skipped_count: Number(data.skipped_count),
        created_at: data.created_at,
        choices: answers.choices ?? [],
        durationSeconds: answers.durationSeconds ?? 0,
      });
      const testRes = await supabase
        .from("tests")
        .select("id, exam_id, language, questions")
        .eq("id", data.test_id)
        .single();
      if (cancelled) return;
      if (testRes.data) {
        setExamId(testRes.data.exam_id);
        setLanguage((testRes.data.language as Language) ?? "en");
        setTest(testRes.data.questions as unknown as StoredTest);
      }
      loadProgress(deviceId, user?.id ?? null)
        .then((p) => {
          if (!cancelled) setProgress(p);
        })
        .catch(() => {});
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [attemptId]);

  const t = tr(language);
  const exam = useMemo(() => getExam(examId), [examId]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (missing || !attempt || !test) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-background px-4 text-center">
        <p className="font-display text-xl font-semibold">{t.errNoTest}</p>
        <button
          onClick={() => navigate({ to: "/" })}
          className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary/90"
        >
          {t.backHome}
        </button>
      </div>
    );
  }

  const total = test.questions.length;
  const accuracy = total > 0 ? attempt.correct_count / total : 0;
  const pct = Math.round(accuracy * 100);
  const R = 52;
  const C = 2 * Math.PI * R;

  const LEVELS = ["normal", "medium", "hard"] as const;
  const levelStats = LEVELS.map((level) => {
    let totalQ = 0;
    let answered = 0;
    let correct = 0;
    test.questions.forEach((q, i) => {
      if ((q.difficulty ?? "normal") !== level) return;
      totalQ += 1;
      const choice = attempt.choices[i];
      if (choice && choice.correct !== null && choice.correct !== undefined) answered += 1;
      if (choice?.correct === true) correct += 1;
    });
    return { level, totalQ, answered, correct };
  });

  const levelLabel = (difficulty: string): string => {
    if (difficulty === "medium") return t.levelMedium;
    if (difficulty === "hard") return t.levelHard;
    return t.levelEasy;
  };

  return (
    <AppShell>
      <main className="mx-auto max-w-3xl">
        {/* Score hero */}
        <section className="animate-rise rounded-3xl border border-border card-glow p-6 text-center md:p-8">
          <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            {exam?.fullName ?? examId} · {t.attemptLabel}
          </div>
          <h1 className="mt-1 font-display text-2xl font-bold">{test.title}</h1>

          <div className="relative mx-auto mt-6 h-40 w-40">
            <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90">
              <defs>
                <linearGradient id="scoreGrad" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="var(--primary)" />
                  <stop offset="100%" stopColor="var(--primary-glow)" />
                </linearGradient>
              </defs>
              <circle cx="60" cy="60" r={R} fill="none" stroke="var(--muted)" strokeWidth="10" />
              <circle
                cx="60"
                cy="60"
                r={R}
                fill="none"
                stroke="url(#scoreGrad)"
                strokeWidth="10"
                strokeLinecap="round"
                strokeDasharray={`${(C * accuracy).toFixed(1)} ${C.toFixed(1)}`}
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <div className="font-display text-4xl font-bold">{pct}%</div>
              <div className="text-xs text-muted-foreground">{t.accuracyLabel}</div>
            </div>
          </div>

          <div className="mt-2 font-display text-xl font-bold">
            {attempt.score} / {attempt.max_score} {t.marksLabel}
          </div>

          <div className="mt-5 flex flex-wrap justify-center gap-2 text-sm">
            <Chip tone="success" icon={<CircleCheck className="h-4 w-4" />}>
              {t.correctLabel} {attempt.correct_count}
            </Chip>
            <Chip tone="destructive" icon={<CircleX className="h-4 w-4" />}>
              {t.wrongLabel} {attempt.wrong_count}
            </Chip>
            <Chip tone="muted" icon={<MinusCircle className="h-4 w-4" />}>
              {t.skipped} {attempt.skipped_count}
            </Chip>
            <Chip tone="muted">
              {t.timeLabel} {formatDuration(attempt.durationSeconds)}
            </Chip>
          </div>
        </section>

        {/* Accuracy by difficulty level */}
        <section className="animate-rise mt-8">
          <h2 className="font-display text-xl font-bold">{t.levelBreakdown}</h2>
          <div className="mt-3 space-y-2.5">
            {levelStats.map((s) => {
              const levelPct = s.answered > 0 ? Math.round((s.correct / s.answered) * 100) : null;
              return (
                <div key={s.level} className="rounded-2xl border border-border bg-card px-4 py-3">
                  <div className="flex items-center justify-between gap-3 text-sm">
                    <span className="font-semibold">{levelLabel(s.level)}</span>
                    <span className="text-xs text-muted-foreground">
                      {s.correct}/{s.answered} {t.accuracyLabel.toLowerCase()}
                    </span>
                  </div>
                  <div className="mt-2 h-2 overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-primary to-primary-glow transition-all"
                      style={{ width: `${levelPct ?? 0}%` }}
                    />
                  </div>
                  <div className="mt-1 text-[11px] text-muted-foreground">
                    {s.totalQ} {t.question.toLowerCase()}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Weakness heatmap */}
        {progress && progress.topicStats.length > 0 && (
          <section className="animate-rise mt-8">
            <h2 className="font-display text-xl font-bold">{t.heatmapTitle}</h2>
            <p className="mt-1 text-sm text-muted-foreground">{t.heatmapSub}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {progress.topicStats.map((s) => (
                <div
                  key={s.topic}
                  title={`${s.topic}: ${accuracyLabel(s.answered, s.correct)} (${s.correct}/${s.answered})`}
                  className={
                    "rounded-xl px-3 py-2 text-center text-xs font-semibold " +
                    heatClass(s.answered, s.correct)
                  }
                >
                  <div className="font-display text-sm font-bold">
                    {accuracyLabel(s.answered, s.correct)}
                  </div>
                  <div className="mt-0.5">{s.topic}</div>
                </div>
              ))}
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-3 text-[11px] text-muted-foreground">
              {[
                ["bg-heat-strong", t.legendStrong],
                ["bg-heat-ok", t.legendOk],
                ["bg-heat-warn", t.legendWeak],
                ["bg-heat-bad", t.legendPoor],
                ["bg-heat-none", t.legendNone],
              ].map(([cls, label]) => (
                <span key={label} className="flex items-center gap-1.5">
                  <span className={`h-3 w-3 rounded-sm ${cls}`} />
                  {label}
                </span>
              ))}
            </div>
          </section>
        )}

        {/* Answer review */}
        <section className="animate-rise mt-8">
          <h2 className="font-display text-xl font-bold">{t.reviewTitle}</h2>
          <div className="mt-3 space-y-3">
            {test.questions.map((q, i) => {
              const choice = attempt.choices[i];
              const status =
                choice?.correct === true ? "correct" : choice?.correct === false ? "wrong" : "skipped";
              const yourAnswer =
                q.type === "fill_blank"
                  ? (choice?.text ?? "")
                  : choice?.choice !== null && choice?.choice !== undefined
                    ? ((q.options ?? [])[choice.choice] ?? "—")
                    : "—";
              const rightAnswer =
                q.type === "fill_blank" ? q.answer_text : (q.options ?? [])[q.answer_index ?? 0];
              return (
                <details
                  key={i}
                  open={status !== "correct"}
                  className="rounded-2xl border border-border bg-card px-4 py-3"
                >
                  <summary className="flex cursor-pointer list-none items-start gap-3">
                    <span
                      className={
                        "mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md " +
                        (status === "correct"
                          ? "bg-success/20 text-success"
                          : status === "wrong"
                            ? "bg-destructive/20 text-destructive"
                            : "bg-muted text-muted-foreground")
                      }
                    >
                      {i + 1}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block whitespace-pre-line text-sm font-medium leading-relaxed">
                        {q.question}
                      </span>
                      <span className="mt-1 block text-xs text-muted-foreground">
                        {q.topic} · {levelLabel(q.difficulty ?? "normal")}
                      </span>
                    </span>
                  </summary>
                  <div className="mt-3 space-y-1.5 pl-9 text-sm">
                    <div>
                      <span className="text-muted-foreground">{t.yourAnswer}: </span>
                      <span className={status === "correct" ? "text-success" : "text-destructive"}>
                        {yourAnswer || "—"}
                      </span>
                    </div>
                    {status !== "correct" && (
                      <div>
                        <span className="text-muted-foreground">{t.correctAnswer}: </span>
                        <span className="font-semibold text-success">{rightAnswer}</span>
                      </div>
                    )}
                    {q.explanation_steps.length > 0 && (
                      <div className="mt-2 rounded-xl border border-primary/25 bg-primary/5 px-3 py-2.5">
                        <div className="mb-1 text-[11px] font-bold uppercase tracking-wide text-primary">
                          {t.explanation}
                        </div>
                        <ol className="space-y-1.5">
                          {q.explanation_steps.map((s, j) => (
                            <li key={j} className="text-xs leading-relaxed">
                              <span className="font-bold text-primary">{j + 1}. </span>
                              {s}
                            </li>
                          ))}
                        </ol>
                      </div>
                    )}
                  </div>
                </details>
              );
            })}
          </div>
        </section>

        <div className="mt-8 text-center">
          <button
            onClick={() => navigate({ to: "/" })}
            className="rounded-xl bg-primary px-5 py-2.5 text-sm font-bold text-primary-foreground hover:bg-primary/90"
          >
            {t.backHome}
          </button>
        </div>
      </main>
    </AppShell>
  );
}

function Chip({
  tone,
  icon,
  children,
}: {
  tone: "success" | "destructive" | "muted";
  icon?: React.ReactNode;
  children: React.ReactNode;
}) {
  const cls =
    tone === "success"
      ? "border-success/40 bg-success/10 text-success"
      : tone === "destructive"
        ? "border-destructive/40 bg-destructive/10 text-destructive"
        : "border-border bg-muted text-muted-foreground";
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-medium ${cls}`}>
      {icon}
      {children}
    </span>
  );
}
