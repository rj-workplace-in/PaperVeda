import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Download, PlayCircle } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { getDeviceId } from "@/lib/device";
import { getExam } from "@/lib/exams";
import { useAuth, useLang } from "@/lib/providers";
import { loadProgress, type ProgressData } from "@/lib/progress";
import { AppShell } from "@/components/app-shell";

export const Route = createFileRoute("/tests")({
  component: TestsPage,
  head: () => ({
    meta: [
      { title: "Evoluter — My tests" },
      { name: "description", content: "All your AI-generated mock tests, attempts and printable papers." },
      { property: "og:title", content: "Evoluter — My tests" },
      { property: "og:description", content: "All your AI-generated mock tests and attempts." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
});

function TestsPage() {
  const navigate = useNavigate();
  const { t } = useLang();
  const { user, deviceId } = useAuth();
  const [progress, setProgress] = useState<ProgressData | null>(null);
  const [clearing, setClearing] = useState(false);

  useEffect(() => {
    loadProgress(deviceId, user?.id ?? null)
      .then(setProgress)
      .catch(() => {});
  }, [deviceId, user?.id]);

  const refresh = () => {
    loadProgress(deviceId, user?.id ?? null)
      .then(setProgress)
      .catch(() => {});
  };

  const handleClearData = async () => {
    if (!window.confirm(t.clearConfirm)) return;
    setClearing(true);
    const d = getDeviceId();
    const { error: attemptsError } = await supabase.from("attempts").delete().eq("device_id", d);
    const { error: testsError } = await supabase.from("tests").delete().eq("device_id", d);
    setClearing(false);
    if (attemptsError || testsError) {
      toast.error(t.errGeneric);
      return;
    }
    toast.success(t.cleared);
    refresh();
  };

  const tests = progress?.tests ?? [];
  const attempts = progress?.attempts ?? [];

  return (
    <AppShell>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="font-display text-2xl font-bold">{t.nav_tests}</div>
          <p className="mt-1 text-sm text-muted-foreground">
            {tests.length} {t.testsGenerated.toLowerCase()}
          </p>
        </div>
        {(tests.length > 0 || attempts.length > 0) && (
          <button
            onClick={() => void handleClearData()}
            disabled={clearing}
            className="rounded-lg px-3 py-1.5 text-xs font-semibold text-destructive transition-colors hover:bg-destructive/10 disabled:opacity-50"
          >
            {t.clearAll}
          </button>
        )}
      </div>

      {tests.length === 0 ? (
        <p className="mt-6 text-sm text-muted-foreground">{t.noTests}</p>
      ) : (
        <div className="mt-5 space-y-2.5">
          {tests.map((row) => {
            const attempt = attempts.find((a) => a.test_id === row.id);
            return (
              <div
                key={row.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card px-4 py-3"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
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
                    {attempt && ` · ${t.scoreLabel} ${Number(attempt.score)}/${Number(attempt.max_score)}`}
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={() => navigate({ to: "/quiz/$testId", params: { testId: row.id } })}
                    className="flex items-center gap-1.5 rounded-lg bg-primary px-3.5 py-1.5 text-sm font-semibold text-primary-foreground hover:bg-primary/90"
                  >
                    <PlayCircle className="h-4 w-4" />
                    {attempt ? t.startTest : t.startTest}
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
                  <button
                    onClick={() => window.open(`/print/${row.id}`, "_blank", "noopener")}
                    className="flex items-center gap-1.5 rounded-lg border border-primary/40 bg-primary/10 px-3 py-1.5 text-xs font-bold text-primary hover:bg-primary/20"
                    title={t.printHint}
                  >
                    <Download className="h-3.5 w-3.5" />
                    {t.exportPdf}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </AppShell>
  );
}
