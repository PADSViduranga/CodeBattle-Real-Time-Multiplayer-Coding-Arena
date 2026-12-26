"use client";

import Editor, { type BeforeMount } from "@monaco-editor/react";
import { useEffect, useRef, useState } from "react";
import type { Socket } from "socket.io-client";
import { LogoMark } from "@/components/ui/Logo";
import { Button } from "@/components/ui/Button";
import { SoundToggle } from "@/components/ui/SoundToggle";
import { AnswerArea, KIND_INFO, KindBadge, fixedLanguage, isInstant, kindOf, startingCode } from "@/components/QuestionAnswer";
import { sfx } from "@/lib/sound";
import { LANGUAGES, LANGUAGE_LABELS, setPreferredLanguage, DIFFICULTY_LABEL } from "@/lib/prefs";
import type {
  BattleStart, HintReveal, JudgeResult, LanguageId, Progress, Reaction, ResumeState,
  RoundEnd, RoundFailed, RoundInfo, RoundSolved, RunOutput,
} from "@/lib/types";

const VERDICT_LABEL: Record<string, string> = {
  passed: "Passed",
  wrong_answer: "Wrong answer",
  compile_error: "Compile error",
  runtime_error: "Runtime error",
  time_limit_exceeded: "Too slow (time limit)",
  output_limit_exceeded: "Too much output",
};

// Editor colours that match the design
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

const formatTime = (ms: number) => {
  const total = Math.ceil(ms / 1000);
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
};

const HINT_PENALTY = 15;
const MAX_HINTS = 2;
const REACTIONS = ["👏", "🔥", "😮", "😅", "🤔", "GG"];

const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${Math.abs(n)}` : "0");

// Code typed this round is kept in the tab, so a refresh doesn't lose it
function loadDraft(key: string): Record<LanguageId, string> | null {
  try {
    const saved = sessionStorage.getItem(key);
    return saved ? (JSON.parse(saved) as Record<LanguageId, string>) : null;
  } catch {
    return null;
  }
}

function MiniProgress({ name, progress, color, reverse }: { name: string; progress: Progress | null; color: string; reverse?: boolean }) {
  const pct = progress ? (progress.passed / progress.total) * 100 : 0;
  return (
    <div className={`flex items-center gap-2.5 ${reverse ? "flex-row-reverse" : ""}`}>
      <span className={`flex h-[42px] w-[42px] items-center justify-center rounded-full border-[3px] border-ink font-display text-xl font-bold uppercase ${color}`}>
        {name[0]}
      </span>
      <div className="w-[150px]">
        <div className="flex justify-between text-sm font-extrabold">
          <span className="truncate">{name}</span>
          <span>{progress ? `${progress.passed}/${progress.total}` : "0"}</span>
        </div>
        <div className="mt-1 h-3 overflow-hidden rounded-full border-2 border-ink bg-ground">
          <div className={`h-full transition-[width] duration-700 ${color}`} style={{ width: `${pct}%` }} />
        </div>
      </div>
    </div>
  );
}

type FeedItem = { id: number; text: string; tone: "me" | "rival" | "info" };
const FEED_STYLE = { me: "bg-green-tint", rival: "bg-rival-tint", info: "bg-sun-tint" };
const DOT_STYLE = { me: "bg-green", rival: "bg-rival", info: "bg-sun" };

interface BattleScreenProps {
  battle: BattleStart;
  round: RoundInfo;
  scores: Record<string, number>;
  roundEnd: RoundEnd | null;
  myId: string;
  socket: Socket;
  initialLanguage: LanguageId;
  resume: ResumeState | null;
  connected: boolean;
}

export function BattleScreen({ battle, round, scores, roundEnd, myId, socket, initialLanguage, resume, connected }: BattleScreenProps) {
  const me = battle.players.find((p) => p.id === myId);
  const rival = battle.players.find((p) => p.id !== myId);
  const rivalName = rival?.name ?? "Rival";
  const isMarathon = battle.totalRounds > 1;
  const myScore = scores[myId] ?? 0;
  const rivalScore = rival ? scores[rival.id] ?? 0 : 0;
  const draftKey = `codebattle_draft:${battle.roomId}:${round.index}`;

  // Answer state saved on the server for this round (only after a refresh)
  const resumedFor = (index: number) =>
    resume && resume.index === index ? resume : { solvedPoints: null, failedPenalty: null, attempted: false, hints: [] as string[] };

  const [language, setLanguage] = useState<LanguageId>(initialLanguage);
  const [code, setCode] = useState<Record<LanguageId, string>>(() => loadDraft(draftKey) ?? startingCode(round.problem));
  const [answer, setAnswer] = useState("");
  const [customInput, setCustomInput] = useState(round.problem.examples[0]?.input ?? "");
  const [tab, setTab] = useState<"input" | "results">("input");
  const [submitting, setSubmitting] = useState(false);
  const [running, setRunning] = useState(false);
  const [runOutput, setRunOutput] = useState<RunOutput | null>(null);
  const [lastResult, setLastResult] = useState<JudgeResult | null>(null);
  const [myProgress, setMyProgress] = useState<Progress | null>(null);
  const [rivalProgress, setRivalProgress] = useState<Progress | null>(null);
  const [feed, setFeed] = useState<FeedItem[]>([]);
  const [now, setNow] = useState(() => Date.now());
  const [wrongCount, setWrongCount] = useState(0);
  const [solvedPoints, setSolvedPoints] = useState<number | null>(() => resumedFor(round.index).solvedPoints);
  const [failedPenalty, setFailedPenalty] = useState<number | null>(() => resumedFor(round.index).failedPenalty);
  const [attempted, setAttempted] = useState(() => resumedFor(round.index).attempted);
  const [rivalAwayUntil, setRivalAwayUntil] = useState<number | null>(null);
  const [hints, setHints] = useState<string[]>(() => resumedFor(round.index).hints ?? []);
  const [hintBusy, setHintBusy] = useState(false);
  const [bubbles, setBubbles] = useState<{ id: number; emoji: string; mine: boolean }[]>([]);
  const roundRef = useRef(round.index);

  // A new round started: reset this round's state during render, which is the
  // pattern React recommends for adjusting state when a prop changes
  const [shownRound, setShownRound] = useState(round.index);
  if (shownRound !== round.index) {
    const resumed = resumedFor(round.index);
    setShownRound(round.index);
    setCode(loadDraft(draftKey) ?? startingCode(round.problem));
    setAnswer("");
    setCustomInput(round.problem.examples[0]?.input ?? "");
    setRunOutput(null);
    setLastResult(null);
    setMyProgress(null);
    setRivalProgress(null);
    setSubmitting(false);
    setRunning(false);
    setWrongCount(0);
    setSolvedPoints(resumed.solvedPoints);
    setFailedPenalty(resumed.failedPenalty);
    setAttempted(resumed.attempted);
    setHints(resumed.hints ?? []);
    setHintBusy(false);
    setTab("input");
  }

  // Socket handlers read the current round through this ref
  useEffect(() => {
    roundRef.current = round.index;
  }, [round.index]);

  // The clock: everything time-based is calculated from `now`
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    try {
      sessionStorage.setItem(draftKey, JSON.stringify(code));
    } catch {
      // no storage
    }
  }, [draftKey, code]);

  // Round-end sound only when nobody scored (solves already played their own sound)
  useEffect(() => {
    if (!roundEnd || roundEnd.isLast) return;
    if (roundEnd.reason !== "solved") sfx("fail");
  }, [roundEnd]);

  useEffect(() => {
    const addFeed = (text: string, tone: FeedItem["tone"]) =>
      setFeed((f) => [{ id: Date.now() + Math.random(), text, tone }, ...f].slice(0, 12));

    const onQueued = () => setSubmitting(true);
    const onResult = (r: JudgeResult) => {
      setSubmitting(false);
      setLastResult(r);
      setTab("results");
      if (r.passed < r.total) {
        sfx("fail");
        setWrongCount((w) => w + 1);
      }
    };
    const onRunResult = (r: RunOutput) => {
      setRunning(false);
      setRunOutput(r);
      sfx(r.exitCode === 0 && !r.timedOut ? "pass" : "fail");
      addFeed(`You ran custom input (${r.durationMs} ms)`, "me");
    };
    const onProgress = (p: Progress) => {
      if (p.round !== undefined && p.round !== roundRef.current) return; // old round
      if (p.playerId === myId) {
        setMyProgress(p);
        addFeed(`You: ${p.passed}/${p.total} — ${VERDICT_LABEL[p.verdict]}`, "me");
      } else {
        setRivalProgress(p);
        addFeed(`${rivalName} passed ${p.passed}/${p.total} tests`, "rival");
      }
    };
    const onRoundSolved = (r: RoundSolved) => {
      if (r.index !== roundRef.current) return;
      if (r.playerId === myId) {
        setSolvedPoints(r.points);
        sfx("pass");
        addFeed(`You solved it! +${r.points} points`, "me");
        if (r.comboBonus) addFeed(`🔥 Combo x${r.combo}! +${r.comboBonus} bonus points`, "me");
      } else {
        sfx("rival");
        addFeed(`${rivalName} solved it! +${r.points} points`, "rival");
        if (r.comboBonus) addFeed(`🔥 ${rivalName} is on a x${r.combo} combo!`, "rival");
      }
    };
    const onRoundFailed = (r: RoundFailed) => {
      if (r.index !== roundRef.current) return;
      if (r.playerId === myId) {
        setFailedPenalty(r.penalty);
        addFeed(`Wrong answer! −${r.penalty} points. Waiting for ${rivalName}…`, "me");
      } else {
        sfx("pass");
        addFeed(`${rivalName} got it wrong (−${r.penalty}). Your chance!`, "rival");
      }
    };
    const onRivalGone = (e: { playerId: string; graceMs: number }) => {
      if (e.playerId === myId) return;
      setRivalAwayUntil(Date.now() + e.graceMs);
      addFeed(`${rivalName} lost connection. Waiting ${Math.round(e.graceMs / 1000)}s for them…`, "info");
    };
    const onRivalBack = (e: { playerId: string }) => {
      if (e.playerId === myId) return;
      setRivalAwayUntil(null);
      addFeed(`${rivalName} is back!`, "rival");
    };
    const onHint = (h: HintReveal) => {
      setHintBusy(false);
      if (h.index !== roundRef.current) return;
      setHints((prev) => [...prev.slice(0, h.number - 1), h.text]);
      addFeed(`💡 Hint ${h.number} used (−${h.penalty} points if you solve it)`, "me");
    };
    const onRivalHint = (e: { playerId: string; number: number }) => {
      if (e.playerId !== myId) addFeed(`💡 ${rivalName} used a hint`, "rival");
    };
    const onReaction = (r: Reaction) => {
      const id = Date.now() + Math.random();
      setBubbles((b) => [...b, { id, emoji: r.emoji, mine: r.playerId === myId }].slice(-4));
      setTimeout(() => setBubbles((b) => b.filter((x) => x.id !== id)), 2500);
    };
    const onRivalSubmitted = () => addFeed(`${rivalName} submitted an answer!`, "rival");
    const onRivalRan = () => addFeed(`${rivalName} is testing their code…`, "rival");
    const onError = (e: { message: string }) => {
      setSubmitting(false);
      setRunning(false);
      setHintBusy(false);
      if (e.message.startsWith("Submission failed")) setAttempted(false);
      addFeed(e.message, "info");
    };

    socket.on("battle:submission_queued", onQueued);
    socket.on("battle:result", onResult);
    socket.on("battle:run_result", onRunResult);
    socket.on("battle:progress", onProgress);
    socket.on("battle:round_solved", onRoundSolved);
    socket.on("battle:round_failed", onRoundFailed);
    socket.on("battle:opponent_disconnected", onRivalGone);
    socket.on("battle:opponent_reconnected", onRivalBack);
    socket.on("battle:opponent_submitted", onRivalSubmitted);
    socket.on("battle:opponent_ran", onRivalRan);
    socket.on("battle:error", onError);
    socket.on("battle:hint", onHint);
    socket.on("battle:opponent_hint", onRivalHint);
    socket.on("battle:reaction", onReaction);
    return () => {
      socket.off("battle:hint", onHint);
      socket.off("battle:opponent_hint", onRivalHint);
      socket.off("battle:reaction", onReaction);
      socket.off("battle:submission_queued", onQueued);
      socket.off("battle:result", onResult);
      socket.off("battle:run_result", onRunResult);
      socket.off("battle:progress", onProgress);
      socket.off("battle:round_solved", onRoundSolved);
      socket.off("battle:round_failed", onRoundFailed);
      socket.off("battle:opponent_disconnected", onRivalGone);
      socket.off("battle:opponent_reconnected", onRivalBack);
      socket.off("battle:opponent_submitted", onRivalSubmitted);
      socket.off("battle:opponent_ran", onRivalRan);
      socket.off("battle:error", onError);
    };
  }, [socket, myId, rivalName]);

  const changeLanguage = (l: LanguageId) => {
    setLanguage(l);
    setPreferredLanguage(l);
  };

  const qk = kindOf(round.problem);
  const instant = isInstant(qk);
  const oneShot = isMarathon || instant; // one answer per question
  const usesEditor = qk === "code" || qk === "fix";
  const lang = fixedLanguage(round.problem) ?? language;
  const needsAnswer = !usesEditor && !answer.trim();

  const submit = () => {
    sfx("submit");
    setSubmitting(true);
    if (oneShot) setAttempted(true);
    socket.emit("battle:submit", { roomId: battle.roomId, language: lang, code: code[lang], answer });
  };

  const run = () => {
    sfx("run");
    setRunning(true);
    setTab("input");
    socket.emit("battle:run", { roomId: battle.roomId, language: lang, code: code[lang], answer, input: customInput });
  };

  const askHint = () => {
    setHintBusy(true);
    socket.emit("battle:hint", { roomId: battle.roomId });
  };

  const react = (emoji: string) => socket.emit("battle:react", { roomId: battle.roomId, emoji });

  const forfeit = () => {
    if (window.confirm("Give up this battle? Your rival wins.")) {
      socket.emit("battle:forfeit", { roomId: battle.roomId });
    }
  };

  const timeLeft = Math.max(0, round.endsAt - now);
  // Same formula as the server: 100 → 10 over the round, −5 per wrong submit in Quick duel, −15 per hint
  const worth = Math.max(
    10,
    Math.round(10 + 90 * Math.min(1, timeLeft / (round.durationMs ?? battle.roundMs))) - 5 * wrongCount - HINT_PENALTY * hints.length
  );
  const lowTime = timeLeft < (isMarathon ? 20_000 : 60_000);
  const runStatus = runOutput
    ? runOutput.compileError ? "Compile error"
      : runOutput.timedOut ? "Too slow"
      : runOutput.outputLimitExceeded ? "Too much output"
      : runOutput.exitCode === 0 ? `OK · ${runOutput.durationMs} ms` : `Error · exit ${runOutput.exitCode}`
    : null;
  const runOk = runOutput?.exitCode === 0 && !runOutput.timedOut;
  const failedStderr = lastResult?.results.find((r) => r.stderr)?.stderr;
  const roundOver = roundEnd !== null && roundEnd.index === round.index;
  const locked = roundOver || solvedPoints !== null || (oneShot && attempted);
  const rivalAwaySecs = rivalAwayUntil === null ? null : Math.max(0, Math.ceil((rivalAwayUntil - now) / 1000));

  const myRoundPts = roundEnd?.roundPoints?.[myId] ?? 0;
  const rivalRoundPts = rival ? roundEnd?.roundPoints?.[rival.id] ?? 0 : 0;
  const overlay = roundOver && roundEnd
    ? roundEnd.reason === "both_failed"
      ? { title: "Both got it wrong!", bg: "bg-sun" }
      : roundEnd.reason === "time_up"
        ? { title: "Time's up! Nobody solved it", bg: "bg-sun" }
        : roundEnd.winnerId === myId
          ? { title: "You won this round!", bg: "bg-green" }
          : { title: `${rivalName} took this round`, bg: "bg-rival" }
    : null;

  return (
    <main className="flex min-h-screen flex-col bg-ground">
      {/* Top bar */}
      <header className="flex flex-wrap items-center justify-between gap-4 border-b-[3px] border-ink bg-white px-6 py-3">
        <LogoMark />
        <div className="flex flex-wrap items-center justify-center gap-5">
          <MiniProgress name={me?.name ?? "You"} progress={myProgress} color="bg-green" />
          <div className="flex flex-col items-center gap-1">
            <div className="flex items-center gap-2 text-sm font-extrabold">
              {isMarathon && <span className="rounded-full border-2 border-ink bg-white px-2.5">Round {round.index + 1}/{battle.totalRounds}</span>}
              <span className="font-display text-lg">{myScore} – {rivalScore} pts</span>
            </div>
            <div
              role="timer"
              aria-label="Time left"
              className={`rounded-2xl border-[3px] border-ink px-5 py-1.5 font-code text-[30px] font-semibold shadow-chunky-sm ${lowTime ? "cb-pulse bg-rival" : "bg-sun"}`}
            >
              {formatTime(timeLeft)}
            </div>
            <span className={`rounded-full border-2 border-ink px-2.5 text-xs font-extrabold ${solvedPoints !== null ? "bg-green" : failedPenalty !== null ? "bg-rival" : "bg-white"}`}>
              {solvedPoints !== null ? `Solved · +${solvedPoints} pts` : failedPenalty !== null ? `Wrong · −${failedPenalty} pts` : `Solve now: ${worth} pts`}
            </span>
          </div>
          <MiniProgress name={rivalName} progress={rivalProgress} color="bg-rival" reverse />
        </div>
        <div className="flex items-center gap-2.5">
          <SoundToggle />
          <Button variant="white" size="sm" onClick={forfeit}>Forfeit</Button>
        </div>
      </header>

      {!connected && (
        <div role="status" className="cb-pulse border-b-[3px] border-ink bg-sun px-6 py-2 text-center font-extrabold">
          Connection lost. Reconnecting… your seat is saved for 20 seconds.
        </div>
      )}
      {connected && rivalAwaySecs !== null && rivalAwaySecs > 0 && (
        <div role="status" className="border-b-[3px] border-ink bg-rival-tint px-6 py-2 text-center font-extrabold">
          {rivalName} lost connection. They have {rivalAwaySecs}s to come back, or you win.
        </div>
      )}

      <div className="flex flex-1 flex-wrap items-stretch gap-5 p-5">
        {/* Left: problem and live feed */}
        <aside key={round.index} className="cb-rise flex min-w-0 max-w-[400px] flex-[1_1_320px] flex-col gap-5">
          <section className="rounded-3xl border-[3px] border-ink bg-white p-6 shadow-chunky">
            {isMarathon && (
              <div className="mb-2 text-sm font-extrabold uppercase tracking-wider text-muted">
                Question {round.index + 1} of {battle.totalRounds}{round.bonusMs ? ` · +${formatTime(round.bonusMs)} bonus time` : ""}
              </div>
            )}
            <div className="mb-2"><KindBadge kind={qk} /></div>
            <div className="flex items-start justify-between gap-3">
              <h1 className="font-display text-3xl font-bold leading-tight">{round.problem.title}</h1>
              <span className="rounded-full border-2 border-ink bg-green px-2.5 py-0.5 text-[13px] font-extrabold">{DIFFICULTY_LABEL[round.problem.difficulty]}</span>
            </div>
            <p className="mt-3 text-[17px] leading-relaxed text-muted">{round.problem.description}</p>
            {round.problem.examples.map((ex, i) => (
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

            <div className="mt-5 rounded-2xl border-2 border-ink bg-sun-tint p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="font-extrabold">💡 Hints {hints.length}/{MAX_HINTS}</span>
                <Button variant="white" size="sm" onClick={askHint} disabled={locked || hintBusy || hints.length >= MAX_HINTS}>
                  {hints.length >= MAX_HINTS ? "No hints left" : hintBusy ? "Opening…" : `Get a hint (−${HINT_PENALTY} pts)`}
                </Button>
              </div>
              {hints.map((h, i) => (
                <p key={i} className="cb-rise mt-2.5 rounded-xl border-2 border-ink bg-white px-3 py-2 font-bold">
                  {i + 1}. {h}
                </p>
              ))}
            </div>
          </section>

          <section aria-labelledby="feed" className="flex-1 rounded-3xl border-[3px] border-ink bg-white p-6 shadow-chunky">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 id="feed" className="font-display text-[22px] font-semibold">Live feed</h2>
              <div role="group" aria-label="Send a reaction" className="flex gap-1">
                {REACTIONS.map((e) => (
                  <button key={e} type="button" onClick={() => react(e)} disabled={!connected}
                    aria-label={`React ${e}`}
                    className="cb-press rounded-lg border-2 border-ink bg-white px-1.5 py-0.5 text-sm font-extrabold hover:bg-sun-tint">
                    {e}
                  </button>
                ))}
              </div>
            </div>
            <ul className="mt-3.5 flex flex-col gap-2.5 text-[15px] font-bold" aria-live="polite">
              {feed.length === 0 && <li className="text-muted">Quiet… too quiet.</li>}
              {feed.map((f, i) => (
                <li key={f.id} className={`${i === 0 ? "cb-rise" : ""} flex items-start gap-2.5 rounded-[14px] border-2 border-ink px-3 py-2.5 ${FEED_STYLE[f.tone]}`}>
                  <span className={`${i === 0 ? "cb-pulse" : ""} mt-1.5 h-2.5 w-2.5 flex-none rounded-full border-2 border-ink ${DOT_STYLE[f.tone]}`} />
                  {f.text}
                </li>
              ))}
            </ul>
          </section>
        </aside>

        {/* Right: editor */}
        <section aria-label={usesEditor ? "Code editor" : "Your answer"} className="cb-rise cb-d1 flex min-w-0 flex-[999_1_600px] flex-col overflow-hidden rounded-3xl border-[3px] border-ink bg-white shadow-chunky">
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
                {KIND_INFO[qk].emoji} {KIND_INFO[qk].detail}{fixedLanguage(round.problem) ? ` · ${LANGUAGE_LABELS[lang]}` : ""}
                {instant && <span className="ml-2 text-sm font-extrabold text-muted">one answer only</span>}
              </span>
            )}
            <div className="flex gap-2.5">
              {!instant && (
                <Button variant="green" size="sm" onClick={run} disabled={running || submitting || locked || needsAnswer}>
                  {running ? "Running…" : "▶ Run"}
                </Button>
              )}
              <Button size="sm" onClick={submit} disabled={submitting || locked || needsAnswer}>
                {solvedPoints !== null ? "Solved ✓" : failedPenalty !== null ? "Wrong ✗" : submitting ? "Judging…" : oneShot && attempted ? "Answer sent" : "Submit"}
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
                onChange={(value) => setCode((c) => ({ ...c, [lang]: value ?? "" }))}
                options={{ fontSize: 16, fontFamily: "var(--font-jetbrains)", minimap: { enabled: false }, scrollBeyondLastLine: false, padding: { top: 16 } }}
              />
            </div>
          ) : (
            <div className="flex-1">
              <AnswerArea problem={round.problem} value={answer} onChange={setAnswer} disabled={locked || submitting}
                outcome={instant && (solvedPoints !== null || failedPenalty !== null) ? { correct: solvedPoints !== null } : null} />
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
                  <div className="flex items-center justify-between">
                    <span className="text-[13px] font-extrabold text-muted">Output</span>
                    {runStatus && (
                      <span className={`cb-rise rounded-full border-2 border-ink px-2 text-xs font-extrabold ${runOk ? "bg-green" : "bg-rival"}`}>{runStatus}</span>
                    )}
                  </div>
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
                    <div className="mt-2.5 flex flex-wrap gap-2 text-sm font-extrabold">
                      {Array.from({ length: lastResult.total }, (_, i) => {
                        const r = lastResult.results[i];
                        const cls = !r ? "bg-white text-muted" : r.verdict === "passed" ? "bg-green" : "bg-rival";
                        const label = !r ? "not run" : r.verdict === "passed" ? "passed" : VERDICT_LABEL[r.verdict].toLowerCase();
                        return (
                          <span key={i} className={`rounded-full border-2 border-ink px-3 py-1 ${cls}`}>
                            Test {i + 1}: {label}
                          </span>
                        );
                      })}
                    </div>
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

      {/* Emoji reactions float in for a moment */}
      <div aria-live="polite" className="pointer-events-none fixed left-1/2 top-28 z-40 flex -translate-x-1/2 gap-2">
        {bubbles.map((b) => (
          <span key={b.id}
            className={`cb-rise rounded-full border-[3px] border-ink px-4 py-2 font-display text-2xl font-bold shadow-chunky-sm ${b.mine ? "bg-green" : "bg-rival"}`}>
            {b.mine ? "You" : rivalName}: {b.emoji}
          </span>
        ))}
      </div>

      {/* Round result popup (the last round goes straight to the result screen) */}
      {overlay && roundEnd && !roundEnd.isLast && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-6">
          <div role="status" className={`cb-rise w-full max-w-[520px] rounded-[32px] border-4 border-ink p-10 text-center shadow-chunky-lg ${overlay.bg}`}>
            <div className="text-sm font-extrabold uppercase tracking-widest">Round {roundEnd.index + 1} of {battle.totalRounds}</div>
            <h2 className="mt-2 font-display text-[44px] font-bold leading-tight">{overlay.title}</h2>
            <p className="mt-3 text-lg font-extrabold">You {signed(myRoundPts)} · {rivalName} {signed(rivalRoundPts)}</p>
            <p className="mt-1 font-display text-3xl font-bold">{myScore} – {rivalScore} pts</p>
            {roundEnd.carriedMs ? (
              <p className="mt-2 font-extrabold">+{formatTime(roundEnd.carriedMs)} carried to the next question ⏱</p>
            ) : null}
            <p className="cb-pulse mt-4 font-extrabold">Next question coming up…</p>
          </div>
        </div>
      )}
    </main>
  );
}
