"use client";

import Editor, { type BeforeMount } from "@monaco-editor/react";
import { useEffect, useState } from "react";
import type { Socket } from "socket.io-client";
import { Button } from "@/components/ui/Button";
import { XpBar } from "@/components/XpBar";
import { AnswerArea, KIND_INFO, KindBadge, fixedLanguage, isInstant, kindOf, startingCode } from "@/components/QuestionAnswer";
import { sfx } from "@/lib/sound";
import { formatDuration } from "@/lib/daily";
import { DIFFICULTY_LABEL, LANGUAGES, LANGUAGE_LABELS, setPreferredLanguage } from "@/lib/prefs";
import type { JudgeResult, LanguageId, Level, QuestionKind, RunOutput, SoloKind, SoloProblem, SoloResult } from "@/lib/types";

const VERDICT_LABEL: Record<string, string> = {
  passed: "Passed",
  wrong_answer: "Wrong answer",
  compile_error: "Compile error",
  runtime_error: "Runtime error",
  time_limit_exceeded: "Too slow (time limit)",
  output_limit_exceeded: "Too much output",
};

const defineTheme: BeforeMount = (monaco) => {
  monaco.editor.defineTheme("codebattle", {
    base: "vs-dark",
    inherit: true,
    rules: [
      { token: "keyword", foreground: "FFD23F" },
      { token: "comment", foreground: "A9B9AB", fontStyle: "italic" },
      { token: "string", foreground: "B8F28A" },
      { token: "number", foreground: "FF9F8A" },
    ],
    colors: {
      "editor.background": "#1B2A1F",
      "editor.lineHighlightBackground": "#24362A",
      "editorLineNumber.foreground": "#7F9284",
      "editorCursor.foreground": "#FFD23F",
    },
  });
};

interface SoloScreenProps {
  kind: SoloKind;
  level?: Level;
  questionKind?: QuestionKind | "any"; // practice only: one kind of question, or a random mix
  socket: Socket;
  initialLanguage: LanguageId;
  onSolved?: (r: SoloResult) => void;
}

// Practice and the Daily Challenge: one problem, no rival, a stopwatch instead of a countdown
export function SoloScreen({ kind, level, questionKind, socket, initialLanguage, onSolved }: SoloScreenProps) {
  const [data, setData] = useState<SoloProblem | null>(null);
  const [language, setLanguage] = useState<LanguageId>(initialLanguage);
  const [code, setCode] = useState<Record<LanguageId, string> | null>(null);
  const [customInput, setCustomInput] = useState("");
  const [tab, setTab] = useState<"input" | "results">("input");
  const [running, setRunning] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [runOutput, setRunOutput] = useState<RunOutput | null>(null);
  const [lastResult, setLastResult] = useState<JudgeResult | null>(null);
  const [hints, setHints] = useState<string[]>([]);
  const [hintBusy, setHintBusy] = useState(false);
  const [solved, setSolved] = useState<SoloResult | null>(null);
  const [answer, setAnswer] = useState("");
  const [answered, setAnswered] = useState<SoloResult | null>(null); // output and choice: the one answer given
  const [message, setMessage] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    const onProblem = (p: SoloProblem) => {
      if (p.kind !== kind) return;
      setData(p);
      setCode(startingCode(p.problem));
      setAnswer("");
      setAnswered(null);
      setCustomInput(p.problem.examples[0]?.input ?? "");
      setHints(p.hints);
      setRunOutput(null);
      setLastResult(null);
      setSolved(p.solved ? { kind, result: { passed: 1, total: 1, verdict: "passed", results: [] }, solved: true, timeMs: p.solved.timeMs, daily: p.solved.rank ? { rank: p.solved.rank, firstSolve: false } : undefined } : null);
      setMessage(null);
      setTab("input");
    };
    const onHint = (h: { kind: SoloKind; number: number; text: string }) => {
      if (h.kind !== kind) return;
      setHintBusy(false);
      setHints((prev) => [...prev.slice(0, h.number - 1), h.text]);
    };
    const onQueued = (e: { kind: SoloKind }) => {
      if (e.kind === kind) setSubmitting(true);
    };
    const onRunResult = (r: RunOutput & { kind: SoloKind }) => {
      if (r.kind !== kind) return;
      setRunning(false);
      setRunOutput(r);
      sfx(r.exitCode === 0 && !r.timedOut ? "pass" : "fail");
    };
    const onResult = (r: SoloResult) => {
      if (r.kind !== kind) return;
      setSubmitting(false);
      setLastResult(r.result);
      setTab("results");
      if (r.correctAnswer !== undefined) setAnswered(r);
      if (r.solved) {
        setSolved(r);
        sfx("win");
        onSolved?.(r);
      } else {
        sfx("fail");
      }
    };
    const onError = (e: { message: string }) => {
      setSubmitting(false);
      setRunning(false);
      setHintBusy(false);
      setMessage(e.message);
    };

    socket.on("solo:problem", onProblem);
    socket.on("solo:hint", onHint);
    socket.on("solo:submission_queued", onQueued);
    socket.on("solo:run_result", onRunResult);
    socket.on("solo:result", onResult);
    socket.on("solo:error", onError);
    socket.emit("solo:start", { kind, level, questionKind });
    return () => {
      socket.off("solo:problem", onProblem);
      socket.off("solo:hint", onHint);
      socket.off("solo:submission_queued", onQueued);
      socket.off("solo:run_result", onRunResult);
      socket.off("solo:result", onResult);
      socket.off("solo:error", onError);
    };
  }, [socket, kind, level, questionKind, onSolved]);

  if (!data || !code) {
    return (
      <div className="rounded-3xl border-[3px] border-ink bg-white p-8 text-center shadow-chunky">
        <p className="cb-pulse font-extrabold">{message ?? "Loading a problem…"}</p>
      </div>
    );
  }

  const qk = kindOf(data.problem);
  const instant = isInstant(qk);
  const usesEditor = qk === "code" || qk === "fix";
  const lang = fixedLanguage(data.problem) ?? language;

  const changeLanguage = (l: LanguageId) => {
    setLanguage(l);
    setPreferredLanguage(l);
  };
  const run = () => {
    sfx("run");
    setRunning(true);
    setTab("input");
    socket.emit("solo:run", { kind, language: lang, code: code[lang], answer, input: customInput });
  };
  const submit = () => {
    sfx("submit");
    setSubmitting(true);
    setMessage(null);
    socket.emit("solo:submit", { kind, language: lang, code: code[lang], answer });
  };
  const askHint = () => {
    setHintBusy(true);
    socket.emit("solo:hint", { kind });
  };
  const next = () => socket.emit("solo:start", { kind, level, questionKind });
  const needsAnswer = !usesEditor && !answer.trim();

  const elapsed = solved?.timeMs ?? Math.max(0, now - data.startedAt);
  const runOk = runOutput?.exitCode === 0 && !runOutput.timedOut;
  const failedStderr = lastResult?.results.find((r) => r.stderr)?.stderr;
  const daily = solved?.daily;

  return (
    <div className="flex flex-col gap-5">
      {solved && (
        <section role="status" className="cb-rise rounded-3xl border-[3px] border-ink bg-green p-6 shadow-chunky">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-3xl font-bold">Solved in {formatDuration(elapsed)}! 🎉</h2>
              <p className="mt-1 font-extrabold">
                {kind === "daily"
                  ? daily
                    ? `Rank #${daily.rank} today${daily.dailyStreak ? ` · 📅 ${daily.dailyStreak}-day streak` : ""}${daily.xpGained ? ` · +${daily.xpGained} XP` : ""}`
                    : "Come back tomorrow for a new challenge."
                  : "Practice runs don't change your rating. Try another one!"}
              </p>
            </div>
            {kind === "practice" && <Button onClick={next}>Next question</Button>}
          </div>
          {daily?.leveledUp && daily.level && (
            <p className="cb-wiggle mt-2 font-display text-2xl font-bold">🎉 Level up! You are now a {daily.level.name}</p>
          )}
          {daily?.level && <div className="mt-3 rounded-2xl border-2 border-ink bg-white p-3"><XpBar info={daily.level} /></div>}
          {daily?.newAchievements && daily.newAchievements.length > 0 && (
            <ul className="mt-3 flex flex-wrap gap-2">
              {daily.newAchievements.map((a) => (
                <li key={a.code} className="rounded-2xl border-[3px] border-ink bg-sun px-3 py-1.5 font-extrabold">{a.emoji} {a.title}</li>
              ))}
            </ul>
          )}
        </section>
      )}

      <div className="flex flex-wrap items-stretch gap-5">
        <aside className="flex min-w-0 max-w-[420px] flex-[1_1_320px] flex-col gap-5">
          <section className="rounded-3xl border-[3px] border-ink bg-white p-6 shadow-chunky">
            <div className="flex items-center justify-between gap-3 text-sm font-extrabold uppercase tracking-wider text-muted">
              <span className="flex flex-wrap items-center gap-2">
                {kind === "daily" ? `Daily Challenge · ${data.day}` : "Practice"}
                <KindBadge kind={qk} />
              </span>
              <span role="timer" aria-label="Time taken" className="rounded-xl border-2 border-ink bg-sun px-2.5 py-0.5 font-code text-base text-ink">
                {formatDuration(elapsed)}
              </span>
            </div>
            <div className="mt-2 flex items-start justify-between gap-3">
              <h1 className="font-display text-3xl font-bold leading-tight">{data.problem.title}</h1>
              <span className="rounded-full border-2 border-ink bg-green px-2.5 py-0.5 text-[13px] font-extrabold">{DIFFICULTY_LABEL[data.problem.difficulty]}</span>
            </div>
            <p className="mt-3 text-[17px] leading-relaxed text-muted">{data.problem.description}</p>
            {data.problem.examples.map((ex, i) => (
              <div key={i} className="mt-4 flex gap-3">
                <div className="min-w-0 flex-1">
                  <div className="text-[13px] font-extrabold text-muted">Example input</div>
                  <pre className="mt-1.5 whitespace-pre-wrap rounded-xl border-2 border-ink bg-ground px-3 py-2.5 font-code">{ex.input}</pre>
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-[13px] font-extrabold text-muted">Expected output</div>
                  <pre className="mt-1.5 max-h-48 overflow-auto whitespace-pre-wrap rounded-xl border-2 border-ink bg-ground px-3 py-2.5 font-code">{ex.expectedOutput}</pre>
                </div>
              </div>
            ))}

            {data.hintsAvailable > 0 && (
              <div className="mt-5 rounded-2xl border-2 border-ink bg-sun-tint p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="font-extrabold">💡 Hints {hints.length}/{data.hintsAvailable}</span>
                  <Button variant="white" size="sm" onClick={askHint} disabled={Boolean(solved) || hintBusy || hints.length >= data.hintsAvailable}>
                    {hints.length >= data.hintsAvailable ? "No hints left" : hintBusy ? "Opening…" : kind === "daily" ? "Get a hint (shown on the board)" : "Get a hint (free)"}
                  </Button>
                </div>
                {hints.map((h, i) => (
                  <p key={i} className="cb-rise mt-2.5 rounded-xl border-2 border-ink bg-white px-3 py-2 font-bold">{i + 1}. {h}</p>
                ))}
              </div>
            )}
          </section>
          {message && (
            <p role="alert" className="rounded-2xl border-[3px] border-ink bg-rival-tint px-4 py-3 font-extrabold">{message}</p>
          )}
        </aside>

        <section aria-label={usesEditor ? "Code editor" : "Your answer"} className="flex min-w-0 flex-[999_1_560px] flex-col overflow-hidden rounded-3xl border-[3px] border-ink bg-white shadow-chunky">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b-[3px] border-ink px-4 py-3.5">
            {qk === "code" ? (
              <div role="group" aria-label="Language" className="flex gap-1.5 rounded-[14px] border-2 border-ink bg-ground p-1">
                {LANGUAGES.map((l) => (
                  <button key={l} type="button" aria-pressed={language === l} onClick={() => changeLanguage(l)}
                    className={`rounded-[10px] border-2 px-3.5 py-2 font-extrabold ${language === l ? "border-ink bg-green" : "border-transparent hover:bg-green-tint"}`}>
                    {LANGUAGE_LABELS[l]}
                  </button>
                ))}
              </div>
            ) : (
              <span className="font-display text-lg font-semibold">
                {KIND_INFO[qk].emoji} {KIND_INFO[qk].detail}{fixedLanguage(data.problem) ? ` · ${LANGUAGE_LABELS[lang]}` : ""}
              </span>
            )}
            <div className="flex gap-2.5">
              {!instant && (
                <Button variant="green" size="sm" onClick={run} disabled={running || submitting || needsAnswer}>{running ? "Running…" : "▶ Run"}</Button>
              )}
              <Button size="sm" onClick={submit} disabled={submitting || Boolean(solved) || Boolean(answered) || needsAnswer}>
                {solved ? "Solved ✓" : answered ? "Answered" : submitting ? "Judging…" : "Submit"}
              </Button>
            </div>
          </div>

          {usesEditor ? (
            <div className="min-h-[320px] flex-1 bg-code">
              <Editor
                height="100%"
                theme="codebattle"
                beforeMount={defineTheme}
                language={lang}
                value={code[lang]}
                onChange={(value) => setCode((c) => (c ? { ...c, [lang]: value ?? "" } : c))}
                options={{ fontSize: 16, fontFamily: "var(--font-jetbrains)", minimap: { enabled: false }, scrollBeyondLastLine: false, padding: { top: 16 } }}
              />
            </div>
          ) : (
            <div className="flex-1">
              <AnswerArea problem={data.problem} value={answer} onChange={setAnswer} disabled={Boolean(solved) || Boolean(answered) || submitting}
                outcome={answered ? { correct: answered.solved, correctAnswer: answered.correctAnswer } : null} />
              {answered && !answered.solved && kind === "practice" && (
                <div className="px-5 pb-5"><Button onClick={next}>Next question</Button></div>
              )}
            </div>
          )}

          {!instant && <div className="border-t-[3px] border-ink p-4">
            <div role="tablist" aria-label="Output panel" className="flex gap-2">
              {[
                { key: "input" as const, label: "Custom input" },
                { key: "results" as const, label: "Test results" },
              ].map((t) => (
                <button key={t.key} role="tab" aria-selected={tab === t.key} onClick={() => setTab(t.key)}
                  className={`rounded-xl border-2 border-ink px-4 py-2 font-extrabold ${tab === t.key ? "bg-ink text-white" : "bg-white"}`}>
                  {t.label}
                </button>
              ))}
            </div>
            {tab === "input" ? (
              <div className="mt-3.5 flex flex-wrap gap-3.5">
                <label className="min-w-0 flex-[1_1_260px]">
                  <span className="text-[13px] font-extrabold text-muted">Your input</span>
                  <textarea value={customInput} onChange={(e) => setCustomInput(e.target.value)} rows={3}
                    className="mt-1.5 block w-full resize-y rounded-xl border-2 border-ink bg-ground px-3 py-2.5 font-code outline-none focus:bg-green-tint" />
                </label>
                <div className="min-w-0 flex-[1_1_260px]">
                  <span className="text-[13px] font-extrabold text-muted">Output</span>
                  <pre className={`mt-1.5 max-h-36 min-h-[84px] overflow-auto whitespace-pre-wrap rounded-xl border-2 border-ink px-3 py-2.5 font-code ${runOk ? "bg-green-tint" : "bg-white"}`}>
                    {running ? "Running in the sandbox…" : runOutput ? (runOutput.stdout || runOutput.stderr || "(no output)") : "Press Run to try your code on this input."}
                  </pre>
                </div>
              </div>
            ) : (
              <div className="mt-3.5">
                {!lastResult ? (
                  <p className="font-bold text-muted">{qk === "blank" ? "Submit your line to see how the program does on the tests." : "Submit your code to see how it does on the tests."}</p>
                ) : (
                  <>
                    <p className="font-display text-lg font-semibold">
                      {VERDICT_LABEL[lastResult.verdict]} — {lastResult.passed}/{lastResult.total} tests passed
                    </p>
                    {failedStderr && (
                      <pre className="mt-3 max-h-32 overflow-auto whitespace-pre-wrap rounded-xl border-2 border-ink bg-rival-tint px-3 py-2 font-code text-sm">{failedStderr}</pre>
                    )}
                  </>
                )}
              </div>
            )}
          </div>}
        </section>
      </div>
    </div>
  );
}
