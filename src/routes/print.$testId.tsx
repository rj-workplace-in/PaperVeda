import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ArrowLeft, Printer } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { getExam, type Language } from "@/lib/exams";
import { tr } from "@/lib/i18n";
import type { StoredTest } from "@/lib/quiz-types";

export const Route = createFileRoute("/print/$testId")({
  component: PrintPage,
  head: () => ({
    meta: [
      { title: "Evoluter — Printable practice paper" },
      {
        name: "description",
        content: "Print a high-probability practice paper with its answer key, watermarked with Evoluter.",
      },
      { property: "og:title", content: "Evoluter — Printable practice paper" },
      { property: "og:description", content: "Practice paper with answer key, watermarked with Evoluter." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
});

const LETTERS = ["A", "B", "C", "D"];

function PrintPage() {
  const { testId } = Route.useParams();
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [examId, setExamId] = useState("");
  const [language, setLanguage] = useState<Language>("en");
  const [test, setTest] = useState<StoredTest | null>(null);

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
      } else {
        setExamId(data.exam_id);
        setLanguage((data.language as Language) ?? "en");
        setTest(data.questions as unknown as StoredTest);
      }
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [testId]);

  const t = tr(language);
  const exam = getExam(examId);

  if (loading) {
    return (
      <div className="print-root flex min-h-screen items-center justify-center">
        <p className="text-sm text-neutral-500">…</p>
      </div>
    );
  }

  if (notFound || !test) {
    return (
      <div className="print-root flex min-h-screen flex-col items-center justify-center gap-4 px-4 text-center">
        <p className="font-display text-xl font-semibold">{t.testNotFound}</p>
        <Link to="/" className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground">
          {t.printBack}
        </Link>
      </div>
    );
  }

  return (
    <div className="print-root min-h-screen pb-16">
      {/* Toolbar — hidden when printing */}
      <div className="print-no mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-3 px-4 py-4">
        <Link
          to="/"
          className="flex items-center gap-1.5 rounded-lg border border-black/15 px-3 py-1.5 text-sm font-semibold text-black/70"
        >
          <ArrowLeft className="h-4 w-4" />
          {t.printBack}
        </Link>
        <div className="text-xs text-black/50">{t.printHint}</div>
        <button
          onClick={() => window.print()}
          className="flex items-center gap-2 rounded-lg bg-black px-4 py-2 text-sm font-bold text-white"
        >
          <Printer className="h-4 w-4" />
          {t.printSave}
        </button>
      </div>

      <div className="print-watermark" aria-hidden="true">
        Made with Evoluter
      </div>

      <article className="print-paper mx-auto max-w-3xl px-8">
        <header className="mb-6 border-b-2 border-black/70 pb-4 text-center">
          <h1 className="font-display text-2xl font-bold">{test.title || t.testNotFound}</h1>
          <p className="mt-1 text-sm text-black/60">
            {exam?.fullName ?? examId} · {test.questions.length} {t.question.toLowerCase()}
            {test.questions.length !== 1 ? "s" : ""} ·{" "}
            {exam?.marksPerQuestion ?? 1} {t.marksLabel} each
            {exam && exam.negativeMarks > 0
              ? ` · ${t.negativeNote.replace("{n}", String(exam.negativeMarks))}`
              : ""}
          </p>
          <p className="mt-1 text-xs text-black/40">{test.subject}</p>
        </header>

        <ol className="list-none">
          {test.questions.map((q, i) => (
            <li key={i} className="print-q">
              <p className="whitespace-pre-line text-[15px] font-medium leading-relaxed">
                <span className="font-bold">{i + 1}. </span>
                {q.question}
              </p>
              {q.options && q.options.length > 0 ? (
                <div className="mt-2 grid gap-1 sm:grid-cols-2">
                  {q.options.map((option, j) => (
                    <div key={j} className="text-sm text-black/80">
                      <span className="font-semibold">({LETTERS[j] ?? j + 1}) </span>
                      {option}
                    </div>
                  ))}
                </div>
              ) : (
                <div className="mt-2 text-sm text-black/40">
                  {t.yourAnswer}: ______________________
                </div>
              )}
            </li>
          ))}
        </ol>

        <section className="print-key mt-8 pt-4">
          <h2 className="font-display text-lg font-bold">{t.answerKey}</h2>
          <div className="mt-3 grid grid-cols-4 gap-x-4 gap-y-1.5 text-sm sm:grid-cols-6">
            {test.questions.map((q, i) => (
              <div key={i}>
                <span className="font-semibold">{i + 1}. </span>
                <span>
                  {q.type === "fill_blank"
                    ? (q.answer_text ?? "—")
                    : (LETTERS[q.answer_index ?? -1] ?? "—")}
                </span>
              </div>
            ))}
          </div>
          <p className="mt-4 text-center text-[11px] text-black/40">Made with Evoluter</p>
        </section>
      </article>
    </div>
  );
}
