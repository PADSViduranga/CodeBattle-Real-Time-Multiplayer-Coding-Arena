"use client";

import { LANGUAGE_LABELS } from "@/lib/prefs";
import type { LanguageId, PublicProblem, QuestionKind } from "@/lib/types";

export const KIND_INFO: Record<QuestionKind, { label: string; emoji: string; detail: string }> = {
  code: { label: "Write code", emoji: "💻", detail: "Write a full program" },
  fix: { label: "Fix the bug", emoji: "🐞", detail: "One line is wrong" },
  blank: { label: "Fill the blank", emoji: "✏️", detail: "Type the missing line" },
  output: { label: "Predict the output", emoji: "🔮", detail: "What does it print?" },
  choice: { label: "Quiz", emoji: "❓", detail: "Pick the right answer" },
};

export const KINDS_LIST = Object.keys(KIND_INFO) as QuestionKind[];

export const kindOf = (p: PublicProblem): QuestionKind => p.kind ?? "code";

// Output and choice questions are answered once, with no code to run
export const isInstant = (kind: QuestionKind) => kind === "output" || kind === "choice";

// Fix and blank questions are in one language only
export const fixedLanguage = (p: PublicProblem): LanguageId | null =>
  (kindOf(p) === "fix" || kindOf(p) === "blank") && p.content?.language ? p.content.language : null;

// What the editor starts with: the buggy program for fix questions, the starter code otherwise
export function startingCode(p: PublicProblem): Record<LanguageId, string> {
  const empty: Record<LanguageId, string> = { python: "", javascript: "", java: "", cpp: "" };
  const base = { ...empty, ...p.starterCode };
  const lang = p.content?.language;
  return kindOf(p) === "fix" && lang ? { ...base, [lang]: p.content?.code ?? "" } : base;
}

export function KindBadge({ kind }: { kind: QuestionKind }) {
  return (
    <span className="whitespace-nowrap rounded-full border-2 border-ink bg-sun px-2.5 py-0.5 text-[13px] font-extrabold">
      {KIND_INFO[kind].emoji} {KIND_INFO[kind].label}
    </span>
  );
}

function CodeBlock({ code, language }: { code: string; language?: LanguageId }) {
  return (
    <div>
      {language && <div className="mb-1.5 text-[13px] font-extrabold text-muted">{LANGUAGE_LABELS[language]}</div>}
      <pre className="overflow-auto whitespace-pre rounded-2xl border-2 border-ink bg-code px-4 py-3.5 font-code text-[15px] leading-relaxed text-white">
        {code}
      </pre>
    </div>
  );
}

interface AnswerAreaProps {
  problem: PublicProblem;
  value: string;
  onChange: (v: string) => void;
  disabled: boolean;
  // After answering: whether it was right, and the right answer when the server sends it
  outcome?: { correct: boolean; correctAnswer?: string | number } | null;
}

// The answer box for blank, output and choice questions (code and fix use the editor)
export function AnswerArea({ problem, value, onChange, disabled, outcome }: AnswerAreaProps) {
  const kind = kindOf(problem);
  const content = problem.content ?? {};

  if (kind === "blank") {
    const [before, after] = (content.template ?? "").split("____");
    return (
      <div className="flex flex-col gap-4 p-5">
        {content.language && <div className="text-[13px] font-extrabold text-muted">{LANGUAGE_LABELS[content.language]}</div>}
        <pre className="overflow-auto whitespace-pre rounded-2xl border-2 border-ink bg-code px-4 py-3.5 font-code text-[15px] leading-relaxed text-white">
          {before}
          <span className="rounded bg-sun px-1 text-ink">{value.trim() || "____"}</span>
          {after}
        </pre>
        <label>
          <span className="text-[13px] font-extrabold text-muted">The missing line</span>
          <input value={value} onChange={(e) => onChange(e.target.value)} disabled={disabled} maxLength={500}
            spellCheck={false} autoComplete="off" placeholder="Type the line that goes in the gap"
            className="mt-1.5 block w-full rounded-xl border-2 border-ink bg-ground px-3 py-2.5 font-code outline-none focus:bg-green-tint disabled:opacity-60" />
        </label>
      </div>
    );
  }

  if (kind === "output") {
    return (
      <div className="flex flex-col gap-4 p-5">
        <CodeBlock code={content.code ?? ""} language={content.language} />
        <label>
          <span className="text-[13px] font-extrabold text-muted">What it prints (you get one answer)</span>
          <textarea value={value} onChange={(e) => onChange(e.target.value)} disabled={disabled} rows={3} maxLength={2000}
            spellCheck={false} placeholder="Type the exact output"
            className="mt-1.5 block w-full resize-y rounded-xl border-2 border-ink bg-ground px-3 py-2.5 font-code outline-none focus:bg-green-tint disabled:opacity-60" />
        </label>
        {outcome && (
          <p role="status" className={`rounded-xl border-2 border-ink px-3 py-2 font-extrabold ${outcome.correct ? "bg-green" : "bg-rival-tint"}`}>
            {outcome.correct ? "Correct! ✓" : "Not quite ✗"}
            {!outcome.correct && outcome.correctAnswer !== undefined && (
              <span className="mt-1 block whitespace-pre-wrap font-code font-semibold">It prints: {String(outcome.correctAnswer)}</span>
            )}
          </p>
        )}
      </div>
    );
  }

  if (kind === "choice") {
    const options = content.options ?? [];
    const right = outcome?.correctAnswer !== undefined ? Number(outcome.correctAnswer) : null;
    return (
      <div className="flex flex-col gap-4 p-5">
        {content.code && <CodeBlock code={content.code} language={content.language} />}
        <div role="radiogroup" aria-label="Answers" className="grid gap-3 sm:grid-cols-2">
          {options.map((o, i) => {
            const picked = value === String(i);
            const tone = right === i ? "bg-green" : outcome && picked && !outcome.correct ? "bg-rival" : picked ? "bg-sun" : "bg-white hover:bg-green-tint";
            return (
              <button key={i} type="button" role="radio" aria-checked={picked} disabled={disabled}
                onClick={() => onChange(String(i))}
                className={`cb-press rounded-2xl border-[3px] border-ink px-4 py-3 text-left font-extrabold disabled:cursor-default ${tone}`}>
                <span className="mr-2 font-display">{String.fromCharCode(65 + i)}.</span>
                <span className="whitespace-pre-wrap font-code">{o}</span>
              </button>
            );
          })}
        </div>
        {outcome && (
          <p role="status" className={`rounded-xl border-2 border-ink px-3 py-2 font-extrabold ${outcome.correct ? "bg-green" : "bg-rival-tint"}`}>
            {outcome.correct ? "Correct! ✓" : "Not quite ✗"}
          </p>
        )}
      </div>
    );
  }

  return null;
}
