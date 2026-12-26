import { io, type Socket } from "socket.io-client";
import { and, eq, sql } from "drizzle-orm";
import { db, pool } from "../db";
import { problems } from "../db/schema";
import { getProblemById, type ProblemRow } from "../db/problemsRepo";
import { toPublicProblem } from "../battle/problems";
import { fillBlank, normalizeOutput } from "../battle/questionKinds";
import { judge } from "../sandbox/judge";
import { dailyProblemId } from "../solo";
import { redis } from "../lib/redis";
import { SOLUTIONS } from "./solutions";

// v2.2 question bank: fix the bug, fill in the blank, predict the output, multiple choice.
// Practice runs against the main backend (port 4000). The battle checks need a second
// backend that picks the new kinds: PORT=4001 BATTLE_KINDS=fix,blank,output,choice
const SERVER = "http://localhost:4000";
const BANK_SERVER = process.env.BANK_SERVER || "http://localhost:4001";
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const ok = (pass: boolean, label: string, detail = "") =>
  console.log(`${pass ? "✅" : "❌"} ${label}${detail ? ` (${detail})` : ""}`);
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Json = any;
const nextEvent = (s: Socket, event: string, ms = 30_000): Promise<Json> =>
  Promise.race([new Promise((r) => s.once(event, r)), wait(ms).then(() => null)]);

const connect = (server = SERVER) =>
  new Promise<Socket>((resolve, reject) => {
    const s = io(server, { transports: ["websocket"], reconnection: false });
    s.once("connect", () => resolve(s));
    s.once("connect_error", reject);
  });

const an = (word: string) => (/^[aeiou]/.test(word) ? `an ${word}` : `a ${word}`);
const sample = <T>(list: T[], n: number) => [...list].sort(() => Math.random() - 0.5).slice(0, n);

// A correct and a wrong answer for any question, read from the database
function rightAnswer(row: ProblemRow) {
  const c = row.content;
  switch (row.kind) {
    case "fix":
      return { language: c.language, code: c.solution };
    case "blank":
    case "output":
    case "choice":
      return { answer: c.answer };
    default:
      return { language: "python", code: SOLUTIONS[row.id] };
  }
}

function wrongAnswer(row: ProblemRow) {
  const c = row.content;
  switch (row.kind) {
    case "fix":
      return { language: c.language, code: c.code };
    case "blank":
      return { answer: c.language === "python" ? "print('nope')" : "console.log('nope');" };
    case "output":
      return { answer: "definitely not the output" };
    case "choice":
      return { answer: (Number(c.answer) + 1) % (c.options?.length ?? 4) };
    default:
      return { language: "python", code: "print('nope')" };
  }
}

async function practice(s: Socket, questionKind: string, level = "beginner") {
  const got = nextEvent(s, "solo:problem", 5000);
  s.emit("solo:start", { kind: "practice", level, questionKind });
  return got;
}

async function soloSubmit(s: Socket, payload: Json) {
  const got = Promise.race([nextEvent(s, "solo:result"), nextEvent(s, "solo:error").then((e) => ({ error: e }))]);
  s.emit("solo:submit", { kind: "practice", ...payload });
  return got;
}

async function checkBank() {
  const counts = await db
    .select({ kind: problems.kind, difficulty: problems.difficulty, n: sql<number>`count(*)::int` })
    .from(problems)
    .where(eq(problems.hidden, false))
    .groupBy(problems.kind, problems.difficulty);
  const total = counts.reduce((a, r) => a + Number(r.n), 0);
  ok(total >= 4000, "The question bank has 4000+ questions", String(total));
  const codeShort = ["easy", "medium", "hard"].filter(
    (d) => (counts.find((r) => r.kind === "code" && r.difficulty === d)?.n ?? 0) < 1000
  );
  ok(codeShort.length === 0, "Every level has 1000+ coding problems", codeShort.join(", ") || "all there");
  const missing = ["fix", "blank", "output", "choice"].flatMap((k) =>
    ["easy", "medium", "hard"].filter((d) => !counts.some((r) => r.kind === k && r.difficulty === d)).map((d) => `${k}/${d}`)
  );
  ok(missing.length === 0, "Every new kind has questions at every level", missing.join(", ") || "all there");

  const all = await db.select().from(problems);
  const rows = all.filter((r) => r.kind !== "code");
  const leaks = all.filter((r) => {
    const pub = JSON.stringify(toPublicProblem(r));
    return "answer" in toPublicProblem(r).content || "solution" in toPublicProblem(r).content || pub.includes('"tests"');
  });
  ok(leaks.length === 0, "No answers, solutions or hidden tests are sent to players", `${all.length} checked`);

  // A few generated coding problems through the real sandbox, two per level
  const generated = all.filter((r) => r.kind === "code" && r.content.solution);
  let codeOk = 0;
  const picks = ["easy", "medium", "hard"].flatMap((d) => sample(generated.filter((r) => r.difficulty === d), 2));
  for (const r of picks) {
    const res = await judge("python", r.content.solution!, r.tests);
    if (res.passed === res.total) codeOk++;
    else console.log(`   ${r.id}: ${res.verdict} ${res.passed}/${res.total}`);
  }
  ok(codeOk === picks.length, "Generated coding problems pass with their reference solution", `${codeOk}/${picks.length}`);
  ok(generated.every((r) => r.starterCode.python?.length > 0), "Generated coding problems have starter code");
  ok(rows.every((r) => r.hints.length === 2), "Every bank question has 2 hints");

  // A few fix and blank questions through the real sandbox
  const fixes = sample(rows.filter((r) => r.kind === "fix"), 4);
  let fixOk = 0;
  for (const r of fixes) {
    const good = await judge(r.content.language!, r.content.solution!, r.tests);
    const bad = await judge(r.content.language!, r.content.code!, r.tests);
    if (good.passed === good.total && bad.passed < bad.total) fixOk++;
  }
  ok(fixOk === fixes.length, "Fix-the-bug: the fixed program passes and the buggy one fails", `${fixOk}/${fixes.length}`);

  const blanks = sample(rows.filter((r) => r.kind === "blank"), 4);
  let blankOk = 0;
  for (const r of blanks) {
    const good = await judge(r.content.language!, fillBlank(r.content.template!, String(r.content.answer)), r.tests);
    if (good.passed === good.total) blankOk++;
  }
  ok(blankOk === blanks.length, "Fill-in-the-blank: the right line makes the program pass", `${blankOk}/${blanks.length}`);

  ok(normalizeOutput("  7   5 \r\n\n") === "7 5", "Output answers ignore extra spaces and line endings");

  await redis.del(`daily:problem:2099-01-01`);
  const dailyId = await dailyProblemId("2099-01-01");
  const daily = dailyId ? await getProblemById(dailyId) : undefined;
  ok(daily?.kind === "code", "The Daily Challenge is always a coding problem", dailyId ?? "none");
  await redis.del(`daily:problem:2099-01-01`);
}

async function checkPractice() {
  const s = await connect();

  // Each kind on request, and the right / wrong answers
  for (const kind of ["fix", "blank", "output", "choice"]) {
    const p = await practice(s, kind, "intermediate");
    const row = p ? await getProblemById(p.problem.id) : undefined;
    ok(p?.problem?.kind === kind && p?.problem?.difficulty === "medium" && Boolean(row), `Practice can ask for ${kind} questions`, p?.problem?.id ?? "none");
    if (!row) continue;
    ok(!("answer" in p.problem.content) && !("solution" in p.problem.content), `The ${kind} question arrives without its answer`);

    const wrong = await soloSubmit(s, wrongAnswer(row));
    ok(wrong?.solved === false, `A wrong ${kind} answer is marked wrong`);

    if (kind === "output" || kind === "choice") {
      ok(wrong?.correctAnswer !== undefined && String(wrong.correctAnswer) === String(row.content.answer), `Practice shows the right ${kind} answer afterwards`);
      const again = await soloSubmit(s, rightAnswer(row));
      ok(Boolean(again?.error), `${an(kind).replace(/^a/, "A")} question takes one answer only`, again?.error?.message ?? "accepted twice");
      const p2 = await practice(s, kind, "intermediate");
      const row2 = await getProblemById(p2.problem.id);
      const answer = kind === "output" ? `  ${String(row2!.content.answer).replace(/ /g, "  ")}  \n` : row2!.content.answer;
      const right = await soloSubmit(s, { answer });
      ok(right?.solved === true, `A right ${kind} answer is solved${kind === "output" ? " (even with extra spaces)" : ""}`);
    } else {
      const right = await soloSubmit(s, rightAnswer(row));
      ok(right?.solved === true, `A right ${kind} answer is solved`);
      const runOut = nextEvent(s, "solo:run_result");
      s.emit("solo:run", { kind: "practice", ...rightAnswer(row), input: row.examples[0]?.input ?? "" });
      const r = await runOut;
      ok(normalizeOutput(r?.stdout ?? "") === normalizeOutput(row.examples[0]?.expectedOutput ?? ""), `Run works for ${kind} questions`);
    }
  }

  // Nothing to run for a choice question
  await practice(s, "choice");
  const err = nextEvent(s, "solo:error", 5000);
  s.emit("solo:run", { kind: "practice", language: "python", code: "print(1)", input: "" });
  ok(/nothing to run/i.test((await err)?.message ?? ""), "Run is refused for choice questions");

  // A fix question is judged in its own language, whatever the client says
  const f = await practice(s, "fix");
  const fixRow = await getProblemById(f.problem.id);
  const other = fixRow!.content.language === "python" ? "javascript" : "python";
  const forced = await soloSubmit(s, { language: other, code: fixRow!.content.solution });
  ok(forced?.solved === true, "Fix-the-bug always runs in the question's language");

  s.disconnect();
}

// Quick duel between two guests on the bank backend
async function duel(script: (q: ProblemRow, a: Socket, b: Socket, roomId: string) => Promise<void>) {
  const a = await connect(BANK_SERVER);
  const b = await connect(BANK_SERVER);
  const start = nextEvent(a, "battle:start", 5000);
  a.emit("queue:join", { name: "BankA", mode: "quick", level: "beginner" });
  await wait(150);
  b.emit("queue:join", { name: "BankB", mode: "quick", level: "beginner" });
  const s = await start;
  const row = s ? await getProblemById(s.round.problem.id) : undefined;
  if (!s || !row) {
    a.disconnect();
    b.disconnect();
    return { row: undefined, end: null, s };
  }
  const ended = nextEvent(a, "battle:end");
  await script(row, a, b, s.roomId);
  const end = await ended;
  a.disconnect();
  b.disconnect();
  return { row, end, s };
}

async function checkBattles() {
  const health = await fetch(`${BANK_SERVER}/health`).then((r) => r.json() as Promise<Json>).catch(() => null);
  if (!health || health.battleKinds?.includes("code")) {
    ok(false, `Battle checks need a second backend: PORT=4001 BATTLE_KINDS=fix,blank,output,choice`, BANK_SERVER);
    return;
  }

  const seen = new Set<string>();
  let instantWrongDone = false;
  let sandboxRetryDone = false;
  for (let i = 0; i < 8 && (!instantWrongDone || !sandboxRetryDone || seen.size < 3); i++) {
    const { row, end, s } = await duel(async (q, a, b, roomId) => {
      if (q.kind === "output" || q.kind === "choice") {
        // A answers wrong and can't try again; B answers right and wins
        const failed = nextEvent(a, "battle:round_failed", 5000);
        a.emit("battle:submit", { roomId, ...wrongAnswer(q) });
        const f = await failed;
        const err = nextEvent(a, "battle:error", 5000);
        a.emit("battle:submit", { roomId, ...rightAnswer(q) });
        const e = await err;
        ok(Boolean(f) && /already used your answer/i.test(e?.message ?? ""), `Quick duel: one answer only for ${q.kind}`, e?.message ?? "none");
        b.emit("battle:submit", { roomId, ...rightAnswer(q) });
        instantWrongDone = true;
      } else {
        // A gets it wrong, may try again, and then gets it right
        const res = nextEvent(a, "battle:result");
        a.emit("battle:submit", { roomId, ...wrongAnswer(q) });
        const r = await res;
        ok(r && r.passed < r.total, `Quick duel: a wrong ${q.kind} answer fails the tests`);
        a.emit("battle:submit", { roomId, ...rightAnswer(q) });
        sandboxRetryDone = true;
      }
    });
    if (!row) {
      ok(false, "A battle on the bank backend started", "no battle:start");
      return;
    }
    seen.add(row.kind);
    const winnerName = s.players.find((p: Json) => p.id === end?.winnerId)?.name;
    const expected = row.kind === "output" || row.kind === "choice" ? "BankB" : "BankA";
    ok(winnerName === expected, `Quick duel with ${an(row.kind)} question ends with the right winner`, winnerName ?? "none");
  }
  ok(seen.size >= 3, "Battles mix the question kinds", [...seen].join(", "));
  ok(instantWrongDone && sandboxRetryDone, "Both instant and sandbox questions were tried in battles");

  // Advanced level picks hard questions of the new kinds
  const rows = await db.select({ n: sql<number>`count(*)::int` }).from(problems)
    .where(and(eq(problems.difficulty, "hard"), sql`${problems.kind} <> 'code'`));
  ok(Number(rows[0]?.n) > 100, "Advanced has plenty of new questions", String(rows[0]?.n));
}

async function main() {
  await checkBank();
  await checkPractice();
  await checkBattles();
  await redis.quit();
  await pool.end();
  process.exit(0);
}

main().catch(async (err) => {
  console.error("❌", err);
  await pool.end().catch(() => {});
  process.exit(1);
});
