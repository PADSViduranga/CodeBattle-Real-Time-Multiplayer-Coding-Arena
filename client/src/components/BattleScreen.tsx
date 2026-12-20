"use client";

import Editor from "@monaco-editor/react";
import { useEffect, useState } from "react";
import type { Socket } from "socket.io-client";
import type { BattleStart, JudgeResult, LanguageId, Progress } from "@/lib/types";

const VERDICT_LABEL: Record<string, string> = {
  passed: "✅ Passed",
  wrong_answer: "❌ Wrong answer",
  compile_error: "🛠️ Compile error",
  runtime_error: "💥 Runtime error",
  time_limit_exceeded: "⏱️ Time limit exceeded",
  output_limit_exceeded: "📜 Output limit exceeded",
};

const formatTime = (ms: number) => {
  const total = Math.ceil(ms / 1000);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
};

function ProgressBar({ label, progress }: { label: string; progress: Progress | null }) {
  const pct = progress ? (progress.passed / progress.total) * 100 : 0;
  return (
    <div>
      <div className="mb-1 flex justify-between text-sm">
        <span className="text-slate-300">{label}</span>
        <span className="text-slate-400">
          {progress ? `${progress.passed}/${progress.total}` : "no submissions"}
        </span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-slate-800">
        <div className="h-full bg-emerald-500 transition-all duration-500" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

interface BattleScreenProps {
  battle: BattleStart;
  myId: string;
  socket: Socket;
}

export function BattleScreen({ battle, myId, socket }: BattleScreenProps) {
  const me = battle.players.find((p) => p.id === myId);
  const opponent = battle.players.find((p) => p.id !== myId);

  const [language, setLanguage] = useState<LanguageId>("python");
  const [code, setCode] = useState<Record<LanguageId, string>>(battle.problem.starterCode);
  const [submitting, setSubmitting] = useState(false);
  const [lastResult, setLastResult] = useState<JudgeResult | null>(null);
  const [myProgress, setMyProgress] = useState<Progress | null>(null);
  const [oppProgress, setOppProgress] = useState<Progress | null>(null);
  const [feed, setFeed] = useState<string[]>([]);
  const [timeLeft, setTimeLeft] = useState<number | null>(null);

  // Countdown timer
  useEffect(() => {
    const tick = () => setTimeLeft(Math.max(0, battle.endsAt - Date.now()));
    tick();
    const id = setInterval(tick, 250);
    return () => clearInterval(id);
  }, [battle.endsAt]);

  // Live battle events
  useEffect(() => {
    const addFeed = (msg: string) =>
      setFeed((f) => [`${new Date().toLocaleTimeString()}  ${msg}`, ...f].slice(0, 20));

    const onQueued = () => setSubmitting(true);
    const onResult = (r: JudgeResult) => {
      setSubmitting(false);
      setLastResult(r);
    };
    const onProgress = (p: Progress) => {
      if (p.playerId === myId) setMyProgress(p);
      else {
        setOppProgress(p);
        addFeed(`${opponent?.name ?? "Opponent"}: ${p.passed}/${p.total} — ${VERDICT_LABEL[p.verdict]}`);
      }
    };
    const onOpponentSubmitted = () => addFeed(`${opponent?.name ?? "Opponent"} submitted code 👀`);
    const onError = (e: { message: string }) => {
      setSubmitting(false);
      addFeed(`⚠️ ${e.message}`);
    };

    socket.on("battle:submission_queued", onQueued);
    socket.on("battle:result", onResult);
    socket.on("battle:progress", onProgress);
    socket.on("battle:opponent_submitted", onOpponentSubmitted);
    socket.on("battle:error", onError);
    return () => {
      socket.off("battle:submission_queued", onQueued);
      socket.off("battle:result", onResult);
      socket.off("battle:progress", onProgress);
      socket.off("battle:opponent_submitted", onOpponentSubmitted);
      socket.off("battle:error", onError);
    };
  }, [socket, myId, opponent?.name]);

  const submit = () => {
    setSubmitting(true);
    socket.emit("battle:submit", { roomId: battle.roomId, language, code: code[language] });
  };

  const lowTime = timeLeft !== null && timeLeft < 60_000;

  return (
    <main className="flex h-screen flex-col">
      {/* Top bar */}
      <header className="flex items-center justify-between border-b border-slate-800 bg-slate-900 px-6 py-3">
        <div className="font-semibold">
          {me?.name} <span className="text-slate-500">vs</span> {opponent?.name}
        </div>
        <div className={`font-mono text-2xl font-bold ${lowTime ? "animate-pulse text-red-400" : "text-slate-100"}`}>
          {timeLeft === null ? "--:--" : formatTime(timeLeft)}
        </div>
        <div className="text-sm text-slate-400">⚔️ Code Battle</div>
      </header>

      <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[380px_1fr]">
        {/* Left: problem + progress */}
        <aside className="space-y-6 overflow-y-auto border-r border-slate-800 p-6">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-xl font-bold">{battle.problem.title}</h2>
              <span className="rounded bg-emerald-500/15 px-2 py-0.5 text-xs uppercase text-emerald-300">
                {battle.problem.difficulty}
              </span>
            </div>
            <p className="mt-3 text-slate-300">{battle.problem.description}</p>
          </div>

          {battle.problem.examples.map((ex, i) => (
            <div key={i} className="rounded-lg bg-slate-900 p-3 font-mono text-sm">
              <div className="text-slate-500">Input</div>
              <pre className="whitespace-pre-wrap">{ex.input}</pre>
              <div className="mt-2 text-slate-500">Output</div>
              <pre className="whitespace-pre-wrap">{ex.expectedOutput}</pre>
            </div>
          ))}

          <div className="space-y-3">
            <ProgressBar label={`You (${me?.name})`} progress={myProgress} />
            <ProgressBar label={opponent?.name ?? "Opponent"} progress={oppProgress} />
          </div>

          <div>
            <h3 className="mb-2 text-sm font-semibold text-slate-400">Live feed</h3>
            <ul className="space-y-1 font-mono text-xs text-slate-400">
              {feed.length === 0 && <li>Waiting for activity...</li>}
              {feed.map((line, i) => (
                <li key={i}>{line}</li>
              ))}
            </ul>
          </div>
        </aside>

        {/* Right: editor */}
        <section className="flex min-h-0 flex-col">
          <div className="flex items-center justify-between border-b border-slate-800 px-4 py-2">
            <select
              value={language}
              onChange={(e) => setLanguage(e.target.value as LanguageId)}
              className="rounded border border-slate-700 bg-slate-900 px-2 py-1 text-sm"
            >
              <option value="python">Python</option>
              <option value="javascript">JavaScript</option>
              <option value="java">Java</option>
              <option value="cpp">C++</option>
            </select>
            <button
              onClick={submit}
              disabled={submitting}
              className="rounded-lg bg-indigo-600 px-5 py-2 font-semibold hover:bg-indigo-500 disabled:opacity-50"
            >
              {submitting ? "Running..." : "Submit"}
            </button>
          </div>

          <div className="min-h-0 flex-1">
            <Editor
              height="100%"
              theme="vs-dark"
              language={language}
              value={code[language]}
              onChange={(value) => setCode((c) => ({ ...c, [language]: value ?? "" }))}
              options={{ fontSize: 15, minimap: { enabled: false }, scrollBeyondLastLine: false }}
            />
          </div>

          {lastResult && (
            <div className="border-t border-slate-800 bg-slate-900 px-4 py-3 text-sm">
              <div className="font-semibold">
                {VERDICT_LABEL[lastResult.verdict]} — {lastResult.passed}/{lastResult.total} tests passed
              </div>
              {lastResult.results.find((r) => r.stderr)?.stderr && (
                <pre className="mt-2 max-h-32 overflow-auto whitespace-pre-wrap text-xs text-red-300">
                  {lastResult.results.find((r) => r.stderr)?.stderr}
                </pre>
              )}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
