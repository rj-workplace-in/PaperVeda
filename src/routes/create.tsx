import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useMemo, useRef, useState, type DragEvent } from "react";
import { CheckCircle2, FileAudio, FileText, FileVideo, Loader2, Sparkles, X } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";
import {
  CATEGORIES,
  DEFAULT_QUESTION_COUNT,
  getExam,
  QUESTION_COUNT_OPTIONS,
  tierCounts,
  type Exam,
  type ExamCategory,
} from "@/lib/exams";
import { generateTest, type GenerateTestInput } from "@/lib/generate-test.functions";
import { useAuth, useLang } from "@/lib/providers";
import { getDeviceId } from "@/lib/device";
import { useAccountState } from "@/lib/use-account-state";
import { detectUploadKind, fileToBase64, formatBytes, normalizeMime, type UploadKind } from "@/lib/upload";
import { AppShell } from "@/components/app-shell";
import { UpgradeModal } from "@/components/upgrade-modal";

export const Route = createFileRoute("/create")({
  component: CreatePage,
  head: () => ({
    meta: [
      { title: "Evoluter — Create a mock test" },
      {
        name: "description",
        content:
          "Upload a PDF, paste notes or drop a lecture recording — get an instant AI mock test for School (GSEB, CBSE, Navodaya), Entrance (GUJCET, JEE, NEET, CAT) or Civil Services (GPSC, UPSC) in English, Gujarati or Hindi.",
      },
      { property: "og:title", content: "Evoluter — Create a mock test" },
      {
        property: "og:description",
        content:
          "Instant AI mock tests from your own material — School, Entrance and Civil Services, in English, Gujarati and Hindi.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: "Evoluter — Create a mock test" },
      {
        name: "twitter:description",
        content:
          "Instant AI mock tests from your own material — School, Entrance and Civil Services, in three languages.",
      },
    ],
  }),
});

const MAX_FILE_BYTES = 20 * 1024 * 1024;

const KIND_ICON: Record<UploadKind, typeof FileText> = {
  text: FileText,
  pdf: FileText,
  audio: FileAudio,
  video: FileVideo,
};

function CreatePage() {
  const navigate = useNavigate();
  const runGenerate = useServerFn(generateTest);
  const { t, lang } = useLang();
  const { user, identityKey } = useAuth();
  const credits = useAccountState();

  const [category, setCategory] = useState<ExamCategory>("school");
  const [examId, setExamId] = useState<string | null>(null);
  const [grade, setGrade] = useState<number | undefined>(undefined);
  const [count, setCount] = useState<number>(DEFAULT_QUESTION_COUNT);
  const [material, setMaterial] = useState<{ file: File; kind: UploadKind } | null>(null);
  const [pasted, setPasted] = useState("");
  const [dragOver, setDragOver] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [step, setStep] = useState(0);
  const [upgradeOpen, setUpgradeOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const exam = useMemo(() => getExam(examId), [examId]);

  const acceptFile = (file: File | undefined | null) => {
    if (!file) return;
    if (file.size > MAX_FILE_BYTES) {
      toast.error(t.errTooBig);
      return;
    }
    const kind = detectUploadKind(file);
    if (!kind) {
      toast.error(t.errFileType);
      return;
    }
    setMaterial({ file, kind });
    setPasted("");
  };

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    acceptFile(e.dataTransfer.files?.[0]);
  };

  const handleGenerate = async () => {
    if (!exam || generating) return;
    if ((credits.creditsRemaining ?? 0) <= 0) {
      setUpgradeOpen(true);
      return;
    }
    let input: GenerateTestInput | null = null;
    try {
      if (material) {
        if (material.kind === "text") {
          const text = await material.file.text();
          input = {
            examId: exam.id,
            language: lang,
            count,
            grade,
            sourceType: "text",
            sourceName: material.file.name,
            text,
          };
        } else {
          const base64 = await fileToBase64(material.file);
          input = {
            examId: exam.id,
            language: lang,
            count,
            grade,
            sourceType: material.kind,
            sourceName: material.file.name,
            fileBase64: base64,
            fileMime: normalizeMime(material.file, material.kind),
          };
        }
      } else if (pasted.trim().length > 40) {
        input = {
          examId: exam.id,
          language: lang,
          count,
          grade,
          sourceType: "text",
          sourceName: "Pasted notes",
          text: pasted,
        };
      } else {
        toast.error(t.errNoMaterial);
        return;
      }

      setGenerating(true);
      setStep(0);
      const timer = window.setInterval(
        () => setStep((s) => Math.min(s + 1, t.steps.length - 1)),
        16000,
      );
      try {
        const res = await runGenerate({ data: { ...input, identityKey } });
        if (!res.ok) {
          if (res.limitReached) {
            setUpgradeOpen(true);
          } else {
            toast.error(res.error);
          }
          return;
        }
        const { data: row, error } = await supabase
          .from("tests")
          .insert({
            device_id: getDeviceId(),
            ...(user ? { user_id: user.id } : {}),
            exam_id: exam.id,
            language: lang,
            material_title: input.sourceName,
            source_type: input.sourceType,
            questions: res.test as unknown as Json,
          })
          .select("id")
          .single();
        if (error || !row) {
          toast.error(t.errGeneric);
          return;
        }
        credits.refresh();
        navigate({ to: "/quiz/$testId", params: { testId: row.id } });
      } finally {
        window.clearInterval(timer);
        setGenerating(false);
      }
    } catch {
      toast.error(t.errGeneric);
      setGenerating(false);
    }
  };

  return (
    <AppShell>
      {/* Exam hub */}
      <section className="animate-rise">
        <div className="mb-1 font-display text-2xl font-bold">{t.nav_create}</div>
        <p className="mb-5 text-sm text-muted-foreground">{t.createCtaSub}</p>

        <div className="mb-4 flex justify-center">
          <div className="flex rounded-xl border border-border bg-card p-1.5">
            {CATEGORIES.map((c) => (
              <button
                key={c.id}
                onClick={() => setCategory(c.id)}
                className={
                  "rounded-lg px-4 py-2 text-sm font-semibold transition-all md:px-6 " +
                  (category === c.id
                    ? "bg-primary text-primary-foreground glow-ring"
                    : "text-muted-foreground hover:text-foreground")
                }
              >
                {t[`cat_${c.id}`]}
              </button>
            ))}
          </div>
        </div>
        <p className="mb-5 text-center text-sm text-muted-foreground">
          {t[`catDesc_${category}`]}
        </p>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {CATEGORIES.find((c) => c.id === category)!.exams.map((e: Exam) => {
            const active = e.id === examId;
            return (
              <button
                key={e.id}
                onClick={() => {
                  setExamId(e.id);
                  setGrade(e.grades ? e.grades[0] : undefined);
                }}
                className={
                  "rounded-2xl border p-4 text-left transition-all " +
                  (active
                    ? "border-primary bg-card glow-ring"
                    : "border-border bg-card hover:border-primary/50")
                }
              >
                <div className="font-display text-lg font-bold">{e.name}</div>
                <div className="mt-0.5 text-xs font-medium text-primary/80">{e.fullName}</div>
                <div className="mt-2 text-xs text-muted-foreground">{e.tagline}</div>
                <div className="mt-3 inline-block rounded-md bg-secondary px-2 py-0.5 text-[11px] font-medium text-secondary-foreground">
                  {t[`format_${e.style}`]}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Setup panel */}
      {exam && (
        <section className="animate-rise mt-10 rounded-3xl border border-border card-glow p-5 md:p-7">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-2xl font-bold">{exam.fullName}</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                {count} × {t.marksLabel} · {t[`format_${exam.style}`]}
              </p>
              <p className="mt-1 text-xs font-medium text-primary/80">
                {t.levelEasy} {tierCounts(count).normal} · {t.levelMedium}{" "}
                {tierCounts(count).medium} · {t.levelHard} {tierCounts(count).hard}
                {exam.negativeMarks > 0 &&
                  ` · ${t.negativeNote.replace("{n}", String(exam.negativeMarks))}`}
              </p>
            </div>
            {exam.grades && exam.grades.length > 1 && (
              <label className="flex items-center gap-2 text-sm">
                <span className="text-muted-foreground">{t.standardLabel}</span>
                <select
                  value={grade ?? exam.grades[0]}
                  onChange={(e) => setGrade(Number(e.target.value))}
                  className="rounded-lg border border-input bg-background px-3 py-2 text-sm font-medium outline-none focus:ring-2 focus:ring-ring"
                >
                  {exam.grades.map((g) => (
                    <option key={g} value={g}>
                      {t.standardLabel} {g}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-3">
            <span className="text-sm text-muted-foreground">{t.countLabel}</span>
            <div className="flex rounded-lg border border-border bg-muted p-1">
              {QUESTION_COUNT_OPTIONS.map((n) => (
                <button
                  key={n}
                  onClick={() => setCount(n)}
                  className={
                    "rounded-md px-4 py-1.5 text-sm font-semibold transition-colors " +
                    (count === n
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:text-foreground")
                  }
                >
                  {n}
                </button>
              ))}
            </div>
          </div>

          {generating ? (
            <div className="mt-6 rounded-2xl border border-primary/40 bg-card p-6">
              <div className="flex items-center gap-3">
                <Loader2 className="h-5 w-5 animate-spin text-primary" />
                <span className="font-display text-lg font-semibold">{t.generating}</span>
              </div>
              <ul className="mt-4 space-y-2.5">
                {t.steps.map((s, i) => (
                  <li key={s} className="flex items-center gap-2.5 text-sm">
                    {i < step ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-success" />
                    ) : (
                      <span
                        className={
                          "h-2 w-2 shrink-0 rounded-full bg-primary " +
                          (i === step ? "pulse-dot" : "opacity-30")
                        }
                      />
                    )}
                    <span className={i <= step ? "text-foreground" : "text-muted-foreground"}>
                      {s}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <>
              <div className="mt-6">
                <div className="mb-2 text-sm font-semibold">{t.uploadTitle}</div>
                {material ? (
                  <div className="flex items-center justify-between gap-3 rounded-2xl border border-primary/40 bg-card px-4 py-3">
                    {(() => {
                      const Icon = KIND_ICON[material.kind];
                      return (
                        <div className="flex items-center gap-3">
                          <Icon className="h-5 w-5 text-primary" />
                          <div className="min-w-0">
                            <div className="truncate text-sm font-medium">{material.file.name}</div>
                            <div className="text-xs text-muted-foreground">
                              {formatBytes(material.file.size)}
                            </div>
                          </div>
                        </div>
                      );
                    })()}
                    <button
                      onClick={() => setMaterial(null)}
                      className="rounded-lg p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground"
                      aria-label="Remove file"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                ) : (
                  <>
                    <label
                      onDragOver={(e) => {
                        e.preventDefault();
                        setDragOver(true);
                      }}
                      onDragLeave={() => setDragOver(false)}
                      onDrop={onDrop}
                      className={
                        "flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-4 py-10 text-center transition-colors " +
                        (dragOver
                          ? "border-primary bg-primary/10"
                          : "border-border bg-background hover:border-primary/50")
                      }
                    >
                      <input
                        ref={inputRef}
                        type="file"
                        className="hidden"
                        accept=".pdf,.txt,.md,.csv,audio/*,video/*"
                        onChange={(e) => {
                          acceptFile(e.target.files?.[0]);
                          e.target.value = "";
                        }}
                      />
                      <UploadIcon />
                      <div className="mt-3 text-sm font-medium">{t.uploadHint}</div>
                      <div className="mt-1 text-xs text-muted-foreground">{t.fileTypes}</div>
                    </label>
                    <div className="mt-4">
                      <label className="mb-1.5 block text-xs font-semibold text-muted-foreground">
                        {t.orPaste}
                      </label>
                      <textarea
                        value={pasted}
                        onChange={(e) => setPasted(e.target.value)}
                        placeholder={t.pastePlaceholder}
                        rows={5}
                        className="w-full resize-y rounded-2xl border border-input bg-background px-4 py-3 text-sm outline-none placeholder:text-muted-foreground/60 focus:ring-2 focus:ring-ring"
                      />
                    </div>
                  </>
                )}
              </div>

              <button
                onClick={handleGenerate}
                disabled={generating}
                className="mt-6 flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-primary to-primary-glow px-6 py-3.5 font-display text-base font-bold text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-50"
              >
                <Sparkles className="h-5 w-5" />
                {t.generate}
              </button>
            </>
          )}
        </section>
      )}

      <UpgradeModal open={upgradeOpen} onClose={() => setUpgradeOpen(false)} />
    </AppShell>
  );
}

function UploadIcon() {
  return (
    <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-primary/40 bg-primary/10">
      <FileText className="h-6 w-6 text-primary" />
    </div>
  );
}
