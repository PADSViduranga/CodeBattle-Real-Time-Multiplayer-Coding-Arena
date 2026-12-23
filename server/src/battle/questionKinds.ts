import type { JudgeResult } from "../sandbox/judge";
import { isLanguageId, type LanguageId } from "../sandbox/languages";

// The kinds of question a round can use.
// code:   write a full program (the original problems)
// fix:    a program with one buggy line, fix it so the tests pass
// blank:  a program with one missing line, type that line
// output: read a program and type exactly what it prints
// choice: pick the right answer out of four
export type QuestionKind = "code" | "fix" | "blank" | "output" | "choice";

export const QUESTION_KINDS: QuestionKind[] = ["code", "fix", "blank", "output", "choice"];

export const isQuestionKind = (v: unknown): v is QuestionKind =>
  typeof v === "string" && (QUESTION_KINDS as string[]).includes(v);

// Output and choice questions are checked straight away, without the sandbox
export const isInstantKind = (kind: string) => kind === "output" || kind === "choice";

// Extra data for the non-code kinds. Fields that give the answer away
// (answer, solution) are removed by publicContent before anything is sent.
export interface QuestionContent {
  language?: LanguageId;
  code?: string;      // fix: the buggy program; output: the program to read; choice: optional snippet
  solution?: string;  // fix: a corrected program
  template?: string;  // blank: the program with ____ where the missing line goes
  answer?: string | number; // blank: the missing line; output: the exact output; choice: index of the right option
  options?: string[]; // choice
}

interface QuestionLike {
  kind: string;
  content: QuestionContent;
  tests: { input: string; expectedOutput: string }[];
}

export const BLANK = "____";

// What players may see for each kind
export function publicContent(kind: string, content: QuestionContent): QuestionContent {
  switch (kind) {
    case "fix":
      return { language: content.language, code: content.code };
    case "blank":
      return { language: content.language, template: content.template };
    case "output":
      return { language: content.language, code: content.code };
    case "choice":
      return { options: content.options, code: content.code, language: content.language };
    default:
      return {};
  }
}

// Same rule as the judge: ignore line endings, trailing spaces and blank lines at the
// ends; also treat runs of spaces inside a line as one space
export const normalizeOutput = (s: string) =>
  s
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((line) => line.trim().replace(/\s+/g, " "))
    .join("\n")
    .trim();

export function checkInstantAnswer(question: QuestionLike, answer: unknown): boolean {
  if (question.kind === "choice") {
    return Number.isInteger(Number(answer)) && answer !== "" && Number(answer) === Number(question.content.answer);
  }
  if (question.kind === "output") {
    return typeof answer === "string" && normalizeOutput(answer) === normalizeOutput(String(question.content.answer ?? ""));
  }
  return false;
}

// An instant answer reported in the same shape as a sandbox result
export function instantResult(correct: boolean): JudgeResult {
  const verdict = correct ? "passed" : "wrong_answer";
  return { passed: correct ? 1 : 0, total: 1, verdict, results: [{ index: 0, verdict, durationMs: 0 }] };
}

// Puts the player's line into the gap, keeping the gap's indentation
export function fillBlank(template: string, line: string): string {
  const clean = line.replace(/\r?\n/g, " ").trim();
  return template.replace(BLANK, clean);
}

export type Prepared =
  | { type: "instant"; result: JudgeResult }
  | { type: "sandbox"; language: LanguageId; code: string }
  | { type: "error"; message: string };

// Turns a submit payload into either an instant result or a program to run in the sandbox
export function prepareSubmission(
  question: QuestionLike,
  payload: { language?: unknown; code?: unknown; answer?: unknown }
): Prepared {
  const { kind, content } = question;

  if (isInstantKind(kind)) {
    if (typeof payload.answer !== "string" && typeof payload.answer !== "number") {
      return { type: "error", message: "Pick or type an answer first" };
    }
    if (typeof payload.answer === "string" && payload.answer.length > 2000) {
      return { type: "error", message: "That answer is too long" };
    }
    return { type: "instant", result: instantResult(checkInstantAnswer(question, payload.answer)) };
  }

  if (kind === "blank") {
    if (typeof payload.answer !== "string" || !payload.answer.trim()) {
      return { type: "error", message: "Type the missing line first" };
    }
    if (payload.answer.length > 500) return { type: "error", message: "That line is too long" };
    if (!content.language || !content.template) return { type: "error", message: "This question is broken" };
    return { type: "sandbox", language: content.language, code: fillBlank(content.template, payload.answer) };
  }

  if (typeof payload.code !== "string") return { type: "error", message: "Invalid submission" };

  if (kind === "fix") {
    // The language is part of the question, whatever the editor says
    if (!content.language) return { type: "error", message: "This question is broken" };
    return { type: "sandbox", language: content.language, code: payload.code };
  }

  if (typeof payload.language !== "string" || !isLanguageId(payload.language)) {
    return { type: "error", message: `Unsupported language: ${String(payload.language)}` };
  }
  return { type: "sandbox", language: payload.language, code: payload.code };
}

// What "Run" executes for each kind (null = nothing to run)
export function prepareRun(
  question: QuestionLike,
  payload: { language?: unknown; code?: unknown; answer?: unknown }
): { language: LanguageId; code: string } | null {
  const prepared = prepareSubmission(question, payload);
  return prepared.type === "sandbox" ? { language: prepared.language, code: prepared.code } : null;
}
