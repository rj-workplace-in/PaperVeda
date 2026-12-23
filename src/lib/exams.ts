export type ExamCategory = "school" | "entrance" | "civil";
export type Language = "en" | "gu" | "hi";
export type QuestionType = "mcq" | "fill_blank" | "statement";

export interface Exam {
  id: string;
  name: string;
  fullName: string;
  category: ExamCategory;
  tagline: string;
  style: "objective" | "analytical";
  questionTypes: QuestionType[];
  questionCount: number;
  marksPerQuestion: number;
  negativeMarks: number;
  grades?: number[];
}

const ALL_GRADES = Array.from({ length: 12 }, (_, i) => i + 1);

export const EXAMS: Exam[] = [
  {
    id: "gseb",
    name: "GSEB",
    fullName: "GSEB (Std 1–12)",
    category: "school",
    tagline: "Gujarat Board, all standards",
    style: "objective",
    questionTypes: ["mcq", "fill_blank"],
    questionCount: 15,
    marksPerQuestion: 1,
    negativeMarks: 0,
    grades: ALL_GRADES,
  },
  {
    id: "cbse",
    name: "CBSE",
    fullName: "CBSE (Std 1–12)",
    category: "school",
    tagline: "Central Board, all standards",
    style: "objective",
    questionTypes: ["mcq", "fill_blank"],
    questionCount: 15,
    marksPerQuestion: 1,
    negativeMarks: 0,
    grades: ALL_GRADES,
  },
  {
    id: "navodaya",
    name: "Navodaya",
    fullName: "JNVST (Navodaya Vidyalaya)",
    category: "school",
    tagline: "Selection test, Std 6 & 9",
    style: "objective",
    questionTypes: ["mcq", "fill_blank"],
    questionCount: 15,
    marksPerQuestion: 1,
    negativeMarks: 0,
    grades: [6, 9],
  },
  {
    id: "gseb-ssc",
    name: "Gujarat SSC",
    fullName: "GSEB SSC (Std 10)",
    category: "school",
    tagline: "Gujarat Std 10 board exam",
    style: "objective",
    questionTypes: ["mcq", "fill_blank"],
    questionCount: 15,
    marksPerQuestion: 1,
    negativeMarks: 0,
    grades: [10],
  },
  {
    id: "gujcet",
    name: "GUJCET",
    fullName: "GUJCET",
    category: "entrance",
    tagline: "Gujarat common entrance",
    style: "objective",
    questionTypes: ["mcq"],
    questionCount: 15,
    marksPerQuestion: 1,
    negativeMarks: 0,
  },
  {
    id: "jee",
    name: "JEE",
    fullName: "JEE Main",
    category: "entrance",
    tagline: "Engineering entrance",
    style: "objective",
    questionTypes: ["mcq"],
    questionCount: 15,
    marksPerQuestion: 1,
    negativeMarks: 0,
  },
  {
    id: "neet",
    name: "NEET",
    fullName: "NEET UG",
    category: "entrance",
    tagline: "Medical entrance",
    style: "objective",
    questionTypes: ["mcq"],
    questionCount: 15,
    marksPerQuestion: 1,
    negativeMarks: 0,
  },
  {
    id: "cat",
    name: "CAT",
    fullName: "CAT",
    category: "entrance",
    tagline: "MBA entrance",
    style: "objective",
    questionTypes: ["mcq"],
    questionCount: 15,
    marksPerQuestion: 1,
    negativeMarks: 0,
  },
  {
    id: "gpsc",
    name: "GPSC",
    fullName: "GPSC Prelims",
    category: "civil",
    tagline: "Gujarat civil services",
    style: "analytical",
    questionTypes: ["statement"],
    questionCount: 10,
    marksPerQuestion: 1,
    negativeMarks: 0.33,
  },
  {
    id: "upsc",
    name: "UPSC",
    fullName: "UPSC Prelims",
    category: "civil",
    tagline: "Union civil services",
    style: "analytical",
    questionTypes: ["statement"],
    questionCount: 10,
    marksPerQuestion: 1,
    negativeMarks: 0.33,
  },
];

export const QUESTION_COUNT_OPTIONS = [50, 75, 100];
export const DEFAULT_QUESTION_COUNT = 75;

/** Split a paper total into three near-equal difficulty tiers (normal, medium, hard). */
export function tierCounts(total: number): { normal: number; medium: number; hard: number } {
  const base = Math.floor(total / 3);
  const remainder = total - base * 3;
  return {
    normal: base + (remainder > 0 ? 1 : 0),
    medium: base + (remainder > 1 ? 1 : 0),
    hard: base,
  };
}

export const CATEGORIES: { id: ExamCategory; exams: Exam[] }[] = [
  { id: "school", exams: EXAMS.filter((e) => e.category === "school") },
  { id: "entrance", exams: EXAMS.filter((e) => e.category === "entrance") },
  { id: "civil", exams: EXAMS.filter((e) => e.category === "civil") },
];

export function getExam(id: string | null | undefined): Exam | undefined {
  return EXAMS.find((e) => e.id === id);
}
