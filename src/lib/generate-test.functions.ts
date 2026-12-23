import { createServerFn } from "@tanstack/react-start";
import type { ModelMessage } from "ai";
import {
  DEFAULT_QUESTION_COUNT,
  EXAMS,
  tierCounts,
  type Exam,
  type Language,
} from "@/lib/exams";
import {
  IDENTITY_KEY_RE,
  applyActivity,
  applyGeneration,
  spendCredit,
  todayUtc,
  type AccountState,
} from "./credit-logic";

export type SourceType = "text" | "pdf" | "audio" | "video";
export type DifficultyTier = "normal" | "medium" | "hard";

export interface GenerateTestInput {
  examId: string;
  language: Language;
  sourceType: SourceType;
  sourceName: string;
  count?: number | undefined;
  grade?: number | undefined;
  text?: string;
  fileBase64?: string;
  fileMime?: string;
  identityKey?: string | undefined;
}

export interface GeneratedQuestion {
  type: "mcq" | "fill_blank" | "statement";
  question: string;
  options: string[] | null;
  answer_index: number | null;
  answer_text: string | null;
  explanation_steps: string[];
  topic: string;
  difficulty: string;
}

export interface GeneratedTest {
  title: string;
  subject: string;
  topics: string[];
  questions: GeneratedQuestion[];
}

export type GenerateTestResult =
  | { ok: true; test: GeneratedTest }
  | { ok: false; error: string; limitReached?: boolean };

const LANGUAGE_NAMES: Record<Language, string> = {
  en: "English",
  gu: "Gujarati",
  hi: "Hindi",
};

/** Papers are generated in per-difficulty batches; 25 questions fit one model response well. */
const BATCH_SIZE = 25;

const TIER_NOTE: Record<DifficultyTier, string> = {
  normal:
    "NORMAL level: direct one-step questions on definitions, facts and basic understanding — straightforward but never silly.",
  medium:
    "MEDIUM level: two-step application questions that combine two concepts or require a short calculation or inference.",
  hard:
    "HIGH level: the hardest section of the real paper — multi-step analytical or numerical questions with close, genuinely tempting distractors.",
};

function gradeNote(grade?: number): string {
  return grade ? ` (Standard ${grade})` : "";
}

function formatRulesFor(exam: Exam): string {
  if (exam.style === "analytical") {
    return `Every question is an analytical "statement"-type MCQ. Each presents 2 to 4 numbered statements, then asks which combination is correct. Options must be combination choices such as "1 and 2 only", "2 and 3 only", "1, 2 and 3", "All of the above", "None of the above" — exactly 4 options with answer_index 0-3. Statements must be plausible and demand careful evaluation. Every question is worth 1 mark with 1/3 negative marking (−0.33 per wrong answer), so distractors must be genuinely tempting, not silly.`;
  }
  if (exam.questionTypes.includes("fill_blank")) {
    return `Mix roughly 70% "mcq" and 30% "fill_blank" questions, all worth exactly 1 mark. MCQs must have exactly 4 options with answer_index 0-3. Fill-in-the-blank questions must use "____" for the blank, have options: null, answer_index: null, and a short answer_text (1 to 3 words) that matches the blank exactly. There is no negative marking.`;
  }
  return `Every question is an "mcq" worth exactly 1 mark, with exactly 4 options and answer_index 0-3. Match the difficulty and style of the ${exam.fullName} exam — conceptual and, where suitable, numerical. There is no negative marking.`;
}

function buildAnalysisPrompt(exam: Exam, language: Language, grade?: number): string {
  return `You are the paper-setting expert for ${exam.fullName}${gradeNote(grade)}.
Read the study material and extract what a real ${exam.name} paper would most likely ask from it.

Return ONLY a JSON object — no markdown fences, no commentary — with exactly this shape:
{"title": string, "subject": string, "topics": [string, ...], "keyPoints": [string, ...]}

Rules:
- "title" names the test after the material's chapter or theme; "subject" is a short subject name; "topics" lists 4-8 distinct short syllabus labels covering the material.
- "keyPoints" contains 25 to 45 crisp, self-contained bullet points (1-2 sentences each) covering the concepts, definitions, formulas, facts and applications from the material that have the HIGHEST probability of being asked in the real ${exam.name} exam.
- Write every string in ${LANGUAGE_NAMES[language]}. Do not use any other language anywhere.`;
}

function buildBatchPrompt(
  exam: Exam,
  language: Language,
  grade: number | undefined,
  tier: DifficultyTier,
  count: number,
): string {
  const graphRule =
    exam.style === "analytical"
      ? ""
      : ` About 1 in 8 questions must be a data-interpretation question: the stem describes a graph, chart or small data table in words (for example: "The graph of distance vs time for a car shows a straight horizontal line after 5 seconds…") and asks the student to read or infer from it. No images — all data lives in the text.`;

  return `You are the real paper-setting board for ${exam.fullName}${gradeNote(grade)}. Frame every question exactly the way the actual ${exam.name} paper frames it — same phrasing conventions, same section style, same difficulty band. Prefer the material's highest-yield concepts: the ones the real exam asks with high probability.

Write exactly ${count} questions, all of this level: ${TIER_NOTE[tier]}
Every question must be strictly answerable from the KEY POINTS provided by the user.${graphRule}

Return ONLY a JSON object — no markdown fences, no commentary:
{"questions": [ ... ]}

Each question object:
{"type": "mcq" | "fill_blank" | "statement", "question": string, "options": [string, string, string, string] | null, "answer_index": 0-3 | null, "answer_text": string | null, "explanation_steps": [string, ...], "topic": string, "difficulty": "${tier}"}

Rules:
- ${formatRulesFor(exam)}
- "explanation_steps" must contain 4 to 6 short, ordered steps that teach how to reach the answer: start from the underlying concept, work through the reasoning, and end with the final answer.
- "topic" is a short 1-3 word syllabus label; "difficulty" is exactly "${tier}".
- Write every string in ${LANGUAGE_NAMES[language]}. Do not use any other language anywhere.`;
}

function extractJson(raw: string): unknown {
  let text = raw.trim();
  const fenceStart = text.indexOf("```");
  if (fenceStart === 0) {
    text = text.replace(/^```(?:json)?\s*/, "").replace(/```\s*$/, "");
  }
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) throw new Error("no_json");
  return JSON.parse(text.slice(start, end + 1));
}

interface Analysis {
  title: string;
  subject: string;
  topics: string[];
  keyPoints: string[];
}

function coerceAnalysis(raw: unknown, exam: Exam): Analysis {
  const obj = (raw ?? {}) as Record<string, unknown>;
  const title =
    typeof obj["title"] === "string" && obj["title"].trim()
      ? obj["title"].trim()
      : `${exam.name} Practice Test`;
  const subject = typeof obj["subject"] === "string" ? obj["subject"].trim() : "";
  const topics = Array.isArray(obj["topics"])
    ? obj["topics"]
        .filter((t): t is string => typeof t === "string" && t.trim() !== "")
        .slice(0, 8)
    : [];
  const keyPoints = Array.isArray(obj["keyPoints"])
    ? obj["keyPoints"]
        .filter((k): k is string => typeof k === "string" && k.trim() !== "")
        .slice(0, 60)
    : [];
  return { title, subject, topics, keyPoints };
}

function coerceQuestions(
  raw: unknown,
  expected: number,
  tier: DifficultyTier,
): GeneratedQuestion[] {
  const list = Array.isArray(raw) ? raw : [];
  const out: GeneratedQuestion[] = [];
  for (const item of list.slice(0, expected)) {
    if (typeof item !== "object" || item === null) continue;
    const q = item as Record<string, unknown>;
    const question = typeof q["question"] === "string" ? q["question"].trim() : "";
    if (!question) continue;
    const rawType = q["type"];
    const type =
      rawType === "fill_blank" || rawType === "statement" || rawType === "mcq" ? rawType : null;
    if (!type) continue;

    const rawOptions = q["options"];
    const options = Array.isArray(rawOptions)
      ? rawOptions.filter((o): o is string => typeof o === "string" && o.trim() !== "").slice(0, 4)
      : null;
    const rawIndex = q["answer_index"];
    const answerIndex =
      typeof rawIndex === "number" && Number.isInteger(rawIndex) ? rawIndex : null;
    const rawText = q["answer_text"];
    const answerText = typeof rawText === "string" ? rawText.trim() : null;
    const rawSteps = q["explanation_steps"];
    const steps = Array.isArray(rawSteps)
      ? rawSteps.filter((s): s is string => typeof s === "string" && s.trim() !== "").slice(0, 8)
      : [];
    const rawTopic = q["topic"];
    const topic =
      typeof rawTopic === "string" && rawTopic.trim() ? rawTopic.trim() : "General";

    if (type === "fill_blank") {
      if (!answerText) continue;
      out.push({
        type,
        question,
        options: null,
        answer_index: null,
        answer_text: answerText,
        explanation_steps: steps,
        topic,
        difficulty: tier,
      });
      continue;
    }

    if (!options || options.length < 2) continue;
    let index = answerIndex;
    if (index === null && answerText) {
      const found = options.findIndex(
        (o) => o.trim().toLowerCase() === answerText.trim().toLowerCase(),
      );
      if (found >= 0) index = found;
    }
    if (index === null || index < 0 || index >= options.length) continue;
    out.push({
      type: type === "statement" ? "statement" : "mcq",
      question,
      options,
      answer_index: index,
      answer_text: options[index] ?? null,
      explanation_steps: steps,
      topic,
      difficulty: tier,
    });
  }
  return out;
}

function friendlyError(error: unknown): string {
  if (error instanceof Error) {
    const message = error.message || "";
    if (message.includes("no_json")) {
      return "The AI response could not be parsed. Please try again.";
    }
    if (/insufficient|credit|402/i.test(message)) return message.slice(0, 300);
    if (/\b(40[1349]|5\d\d)\b/.test(message)) return message.slice(0, 300);
    if (message.includes("read_failed")) return "Could not read the uploaded file.";
    return "Generation failed. Please try again.";
  }
  return "Generation failed. Please try again.";
}

export const generateTest = createServerFn({ method: "POST" })
  .inputValidator((input: GenerateTestInput) => input)
  .handler(async ({ data }): Promise<GenerateTestResult> => {
    const exam = EXAMS.find((e) => e.id === data.examId);
    if (!exam) return { ok: false, error: "Unknown exam" };
    const total = Math.min(100, Math.max(10, Math.round(data.count ?? DEFAULT_QUESTION_COUNT)));
    const grade = typeof data.grade === "number" ? data.grade : undefined;

    // Freemium gate: 5 AI test generations per day, enforced server-side.
    const today = todayUtc();
    let creditState: AccountState | null = null;
    if (data.identityKey && IDENTITY_KEY_RE.test(data.identityKey)) {
      const appState = await import("./app-state.server");
      creditState = await appState.loadAccountState(data.identityKey);
      const gate = applyGeneration(creditState, today);
      if (!gate.allowed) {
        return { ok: false, error: "LIMIT_REACHED", limitReached: true };
      }
      creditState = gate.state;
    }

    let userText = "";
    const mediaParts: unknown[] = [];
    if (data.sourceType === "text") {
      const text = (data.text ?? "").trim();
      if (!text) return { ok: false, error: "No notes were provided." };
      userText = text.slice(0, 120000);
    } else {
      const base64 = data.fileBase64 ?? "";
      if (!base64) return { ok: false, error: "No file was provided." };
      const mime = data.fileMime || "application/pdf";
      mediaParts.push({
        type: "file",
        data: base64,
        mediaType: mime,
        filename: data.sourceName || "material",
      } as unknown as (typeof mediaParts)[number]);
      userText = `The attached file "${data.sourceName}" is the study material. Read it fully and extract the key exam-probable points strictly from its content.`;
    }

    const apiKey = process.env["LOVABLE_API_KEY"];
    if (!apiKey) {
      return { ok: false, error: "AI is not configured on the server." };
    }

    const [{ streamText }, { createLovableAiGatewayProvider }] = await Promise.all([
      import("ai"),
      import("@/server/gateway.server"),
    ]);
    const provider = createLovableAiGatewayProvider(apiKey, undefined);

    const run = async (
      system: string,
      content: unknown[],
      maxOutputTokens: number,
    ): Promise<string> => {
      const result = streamText({
        model: provider("google/gemini-3.8-flash"),
        system,
        messages: [{ role: "user", content } as never],
        maxOutputTokens,
        maxRetries: 0,
      });
      return await result.text;
    };

    try {
      // Step 1 — analyse the material once (with the file, when there is one).
      const analysisRaw = await run(
        buildAnalysisPrompt(exam, data.language, grade),
        [{ type: "text", text: userText }, ...mediaParts] as never,
        4000,
      );
      const analysis = coerceAnalysis(extractJson(analysisRaw), exam);
      if (analysis.keyPoints.length < 5) {
        return {
          ok: false,
          error: "The material was too thin to build a paper from. Try richer content.",
        };
      }
      const keyPointsText = analysis.keyPoints.map((p, i) => `${i + 1}. ${p}`).join("\n");

      // Step 2 — one batch per difficulty tier (split into ~25-question model calls).
      const tiers = tierCounts(total);
      const batches: { tier: DifficultyTier; count: number }[] = [];
      for (const tier of ["normal", "medium", "hard"] as const) {
        let remaining = tiers[tier];
        while (remaining > 0) {
          const n = Math.min(BATCH_SIZE, remaining);
          batches.push({ tier, count: n });
          remaining -= n;
        }
      }

      const questions: GeneratedQuestion[] = [];
      for (const batch of batches) {
        const raw = await run(
          buildBatchPrompt(exam, data.language, grade, batch.tier, batch.count),
          [
            {
              type: "text",
              text: `Material: "${data.sourceName}"\n\nKEY POINTS:\n${keyPointsText}\n\nGenerate exactly ${batch.count} ${batch.tier}-level questions now.`,
            },
          ] as never,
          16000,
        );
        questions.push(...coerceQuestions(extractJson(raw), batch.count, batch.tier));
      }

      if (questions.length < Math.min(10, total)) {
        return {
          ok: false,
          error:
            "Not enough valid questions could be generated from this material. Try richer content.",
        };
      }

      const topics = analysis.topics.length
        ? analysis.topics
        : [...new Set(questions.map((q) => q.topic))].slice(0, 8);
      if (creditState) {
        try {
          const appState = await import("./app-state.server");
          await appState.saveAccountState(
            data.identityKey as string,
            spendCredit(applyActivity(creditState, today)),
          );
        } catch {
          // Credit bookkeeping is best-effort; the paper still belongs to the student.
        }
      }
      return {
        ok: true,
        test: { title: analysis.title, subject: analysis.subject, topics, questions },
      };
    } catch (error) {
      return { ok: false, error: friendlyError(error) };
    }
  });
