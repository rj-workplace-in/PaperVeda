import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { BookOpen, CheckCircle2, Flame, Sparkles, Target, Zap } from "lucide-react";
import { toast } from "sonner";
import { recordActivity } from "@/lib/state.functions";
import { useAuth, useLang } from "@/lib/providers";
import { useAccountState } from "@/lib/use-account-state";
import { accuracyLabel, heatClass, loadProgress, type ProgressData } from "@/lib/progress";
import { getExam } from "@/lib/exams";
import { AppShell } from "@/components/app-shell";
import { ShareButton, UpgradeModal } from "@/components/upgrade-modal";

export const Route = createFileRoute("/")({
  component: Dashboard,
  head: () => ({
    meta: [
      { title: "Evoluter — AI study & exam platform" },
      {
        name: "description",
        content:
          "Your daily streak, AI credits, mock tests and weakness heatmap — turn any notes, PDF or recording into a mock test for GSEB, CBSE, Navodaya, GUJCET, JEE, NEET, CAT, GPSC and UPSC.",
      },
      { property: "og:title", content: "Evoluter — AI study & exam platform" },
      {
        property: "og:description",
        content:
          "Daily streaks, AI credits and weakness heatmaps — instant mock tests from your own material, in English, Gujarati and Hindi.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: "Evoluter — AI study & exam platform" },
      {
        name: "twitter:description",
        content: "Instant AI mock tests from your own material — School, Entrance and Civil Services.",
      },
    ],
  }),
});

function todayLocalUtc(): string {
  return new Date().toISOString().slice(0, 10);
}

function Dashboard() {
  const navigate = useNavigate();
  const { t } = useLang();
  const { user, identityKey, deviceId } = useAuth();
  const account = useAccountState();
  const checkIn = useServerFn(recordActivity);
  const [progress, setProgress] = useState<ProgressData | null>(null);
  const [checkingIn, setCheckingIn] = useState(false);
  const [upgradeOpen, setUpgradeOpen] = useState(false);

  useEffect(() => {
    loadProgress(deviceId, user?.id ?? null)
      .then(setProgress)
      .catch(() => {});
  }, [deviceId, user?.id]);

  const checkedInToday = account.lastActiveDate === todayLocalUtc();

  const handleCheckIn = async () => {
    if (checkingIn || checkedInToday) return;
    setCheckingIn(true);
    try {
      await checkIn({ data: { identityKey } });
      account.refresh();
      toast.success(t.checkedInToday);
    } catch {
      toast.error(t.errGeneric);
    } finally {
      setCheckingIn(false);
    }
  };

  const overallPct =
    progress && progress.overall.answered > 0
      ? Math.round((progress.overall.correct / progress.overall.answered) * 100)
      : null;

  const recent = progress?.tests.slice(0, 5) ?? [];

  return (
    <AppShell>
      <div className="animate-rise">
        <div className="font-display text-2xl font-bold">
          {t.welcomeBack}
          {user?.email ? `, ${user.email.split("@")[0]}` : ""}
        </div>
        <p className="mt-1 text-sm text-muted-foreground">{t.createCtaSub}</p>
      </div>

      {/* Streak + credits */}
      <section className="mt-6 grid gap-4 md:grid-cols-2">
        <div className="rounded-3xl border border-border card-glow bg-card p-6">
          <div className="flex items-center gap-2 text-sm font-semibold text-warning">
            <Flame className="h-5 w-5" />
            {t.streakTitle}
          </div>
          <div className="mt-3 flex items-end gap-2">
            <span className="font-display text-5xl font-bold leading-none">
              {account.streak ?? 0}
            </span>
            <span className="pb-1 text-sm text-muted-foreground">{t.streakDays}</span>
          </div>
          <p className="mt-2 text-xs text-muted-foreground">{t.streakSub}</p>
          <button
            onClick={() => void handleCheckIn()}
            disabled={checkedInToday || checkingIn}
            className={
              "mt-4 flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold transition-colors " +
              (checkedInToday
                ? "border border-success/40 bg-success/10 text-success"
                : "bg-gradient-to-r from-primary to-primary-glow text-primary-foreground hover:opacity-90")
            }
          >
            <CheckCircle2 className="h-4 w-4" />
            {checkedInToday ? t.checkedInToday : t.checkIn}
          </button>
        </div>

        <div className="rounded-3xl border border-border card-glow bg-card p-6">
          <div className="flex items-center gap-2 text-sm font-semibold text-primary">
            <Zap className="h-5 w-5" />
            {t.creditsLeft}
          </div>
          <div className="mt-3 flex items-end gap-2">
            <span className="font-display text-5xl font-bold leading-none">
              {account.creditsRemaining ?? "—"}
            </span>
            <span className="pb-1 text-sm text-muted-foreground">/ {account.dailyCredits}</span>
          </div>
          <p className="mt-2 text-xs text-muted-foreground">{t.creditsResetDaily}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <ShareButton className="flex-1" />
            <button
              onClick={() => setUpgradeOpen(true)}
              className="flex-1 rounded-xl bg-gradient-to-r from-primary to-primary-glow px-4 py-2.5 text-sm font-bold text-primary-foreground hover:opacity-90"
            >
              {t.upgrade}
            </button>
          </div>
        </div>
      </section>

      {/* Quick stats */}
      {progress && (progress.tests.length > 0 || progress.attempts.length > 0) && (
        <section className="mt-6">
          <h2 className="font-display text-xl font-bold">{t.quickStats}</h2>
          <div className="mt-3 grid grid-cols-3 gap-3">
            <StatTile label={t.testsGenerated} value={progress.tests.length} />
            <StatTile label={t.testsAttempted} value={progress.attempts.length} />
            <StatTile
              label={t.accuracyLabel}
              value={overallPct !== null ? `${overallPct}%` : "—"}
            />
          </div>
          {progress.topicStats.length > 0 && (
            <div className="mt-4 rounded-2xl border border-border bg-card p-5">
              <div className="flex items-center justify-between gap-3">
                <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  {t.weakTopics}
                </div>
                <Link to="/heatmap" className="flex items-center gap-1 text-xs font-bold text-primary hover:underline">
                  <Target className="h-3.5 w-3.5" />
                  {t.nav_heatmap}
                </Link>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                {progress.topicStats.slice(0, 6).map((s) => (
                  <span
                    key={s.topic}
                    className={
                      "rounded-lg px-2.5 py-1 text-xs font-semibold " +
                      heatClass(s.answered, s.correct)
                    }
                  >
                    {s.topic} · {accuracyLabel(s.answered, s.correct)}
                  </span>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* Create CTA */}
      <section className="mt-6">
        <button
          onClick={() => navigate({ to: "/create" })}
          className="flex w-full items-center gap-4 rounded-3xl border border-primary/40 bg-gradient-to-r from-primary/15 to-primary-glow/10 p-5 text-left transition-colors hover:border-primary"
        >
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-primary to-primary-glow text-primary-foreground">
            <Sparkles className="h-6 w-6" />
          </div>
          <div>
            <div className="font-display text-lg font-bold">{t.createCta}</div>
            <div className="text-sm text-muted-foreground">{t.createCtaSub}</div>
          </div>
        </button>
      </section>

      {/* Recent tests */}
      <section className="mt-8">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-display text-xl font-bold">{t.recent}</h2>
          {progress && progress.tests.length > 5 && (
            <Link to="/tests" className="flex items-center gap-1.5 text-sm font-bold text-primary hover:underline">
              <BookOpen className="h-4 w-4" />
              {t.viewAll}
            </Link>
          )}
        </div>
        {recent.length === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground">{t.noTests}</p>
        ) : (
          <div className="mt-3 space-y-2.5">
            {recent.map((row) => {
              const attempt = progress?.attempts.find((a) => a.test_id === row.id);
              return (
                <div
                  key={row.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card px-4 py-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="rounded-md bg-secondary px-2 py-0.5 text-[11px] font-semibold text-secondary-foreground">
                        {getExam(row.exam_id)?.name ?? row.exam_id}
                      </span>
                      <span className="truncate text-sm font-medium">
                        {row.test.title || row.test.subject}
                      </span>
                    </div>
                    <div className="mt-1 text-xs text-muted-foreground">
                      {new Date(row.created_at).toLocaleDateString()} ·{" "}
                      {row.test.questions.length} {t.question.toLowerCase()}
                      {row.test.questions.length !== 1 ? "s" : ""}
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={() => navigate({ to: "/quiz/$testId", params: { testId: row.id } })}
                      className="rounded-lg bg-primary px-3.5 py-1.5 text-sm font-semibold text-primary-foreground hover:bg-primary/90"
                    >
                      {t.startTest}
                    </button>
                    {attempt && (
                      <button
                        onClick={() =>
                          navigate({ to: "/results/$attemptId", params: { attemptId: attempt.id } })
                        }
                        className="rounded-lg border border-border px-3.5 py-1.5 text-sm font-semibold text-foreground hover:bg-accent"
                      >
                        {t.viewResults}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <UpgradeModal open={upgradeOpen} onClose={() => setUpgradeOpen(false)} />
    </AppShell>
  );
}

function StatTile({ label, value }: { label: string; value: number | string }) {
  return (
    <div className="rounded-2xl border border-border bg-card px-4 py-4 text-center">
      <div className="font-display text-2xl font-bold text-primary">{value}</div>
      <div className="mt-1 text-[11px] font-medium text-muted-foreground">{label}</div>
    </div>
  );
}
