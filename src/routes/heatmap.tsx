import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useAuth, useLang } from "@/lib/providers";
import { accuracyLabel, heatClass, loadProgress, type ProgressData } from "@/lib/progress";
import { AppShell } from "@/components/app-shell";

export const Route = createFileRoute("/heatmap")({
  component: HeatmapPage,
  head: () => ({
    meta: [
      { title: "Evoluter — Weakness & mastery heatmap" },
      {
        name: "description",
        content: "See exactly which topics are strong and which need work, across every mock test you've attempted.",
      },
      { property: "og:title", content: "Evoluter — Weakness & mastery heatmap" },
      { property: "og:description", content: "Topic-level accuracy heatmap across all your attempts." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
});

function HeatmapPage() {
  const { t } = useLang();
  const { user, deviceId } = useAuth();
  const [progress, setProgress] = useState<ProgressData | null>(null);

  useEffect(() => {
    loadProgress(deviceId, user?.id ?? null)
      .then(setProgress)
      .catch(() => {});
  }, [deviceId, user?.id]);

  const overallPct =
    progress && progress.overall.answered > 0
      ? Math.round((progress.overall.correct / progress.overall.answered) * 100)
      : null;

  return (
    <AppShell>
      <div className="font-display text-2xl font-bold">{t.heatmapTitle}</div>
      <p className="mt-1 text-sm text-muted-foreground">{t.heatmapSub}</p>

      {overallPct !== null && (
        <div className="mt-5 rounded-2xl border border-border bg-card p-5">
          <div className="flex items-center gap-4">
            <div className="font-display text-4xl font-bold text-primary">{overallPct}%</div>
            <div className="text-sm text-muted-foreground">
              {progress!.overall.correct}/{progress!.overall.answered}{" "}
              {t.accuracyLabel.toLowerCase()}
            </div>
          </div>
          <div className="mt-4 h-2.5 overflow-hidden rounded-full bg-muted">
            <div
              className="h-full rounded-full bg-gradient-to-r from-primary to-primary-glow transition-all"
              style={{ width: `${overallPct}%` }}
            />
          </div>
        </div>
      )}

      {!progress || progress.topicStats.length === 0 ? (
        <p className="mt-6 text-sm text-muted-foreground">{t.noAttempts}</p>
      ) : (
        <>
          <div className="mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-6">
            {progress.topicStats.map((s) => (
              <div
                key={s.topic}
                title={`${s.topic}: ${s.correct}/${s.answered}`}
                className={
                  "rounded-xl px-3 py-3 text-center " + heatClass(s.answered, s.correct)
                }
              >
                <div className="font-display text-lg font-bold">
                  {accuracyLabel(s.answered, s.correct)}
                </div>
                <div className="mt-0.5 truncate text-xs">{s.topic}</div>
                <div className="mt-0.5 text-[10px] opacity-80">
                  {s.correct}/{s.answered}
                </div>
              </div>
            ))}
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-3 text-[11px] text-muted-foreground">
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
        </>
      )}
    </AppShell>
  );
}
