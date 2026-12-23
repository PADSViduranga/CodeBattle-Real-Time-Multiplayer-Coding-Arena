import { io, type Socket } from "socket.io-client";
import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { db, pool } from "../db";
import { users } from "../db/schema";
import { SOLUTIONS } from "./solutions";

const SERVER = "http://localhost:4000";
const PASS = "phase-five-123";
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const ok = (pass: boolean, label: string, detail = "") =>
  console.log(`${pass ? "✅" : "❌"} ${label}${detail ? ` (${detail})` : ""}`);
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Json = any;
const nextEvent = (s: Socket, event: string, ms = 30_000): Promise<Json> =>
  Promise.race([new Promise((r) => s.once(event, r)), wait(ms).then(() => null)]);

async function makePlayer(username: string) {
  await db.insert(users).values({
    username, email: `${username}@example.test`, passwordHash: await bcrypt.hash(PASS, 10), emailVerified: true,
  });
  const res = await fetch(`${SERVER}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ identifier: username, password: PASS }),
  });
  return ((await res.json()) as Json).token as string;
}

const connect = (token?: string) =>
  new Promise<Socket>((resolve, reject) => {
    const s = io(SERVER, { transports: ["websocket"], reconnection: false, auth: token ? { token } : {} });
    s.once("connect", () => resolve(s));
    s.once("connect_error", reject);
  });

async function start(s: Socket, kind: string, level?: string) {
  const got = nextEvent(s, "solo:problem", 5000);
  s.emit("solo:start", { kind, level });
  return got;
}

async function submit(s: Socket, kind: string, code: string) {
  const got = nextEvent(s, "solo:result");
  s.emit("solo:submit", { kind, language: "python", code });
  return got;
}

async function main() {
  // 1. Practice works for guests, at the chosen level, with free hints
  const g = await connect();
  const p = await start(g, "practice", "intermediate");
  ok(p?.problem?.difficulty === "medium" && p?.hintsAvailable === 2 && p?.hints?.length === 0,
    "Practice gives an Intermediate problem to a guest", p?.problem?.title ?? "none");
  const hint = nextEvent(g, "solo:hint", 5000);
  g.emit("solo:hint", { kind: "practice" });
  ok(typeof (await hint)?.text === "string", "Practice hints are free and arrive straight away");
  const wrong = await submit(g, "practice", "print('nope')");
  ok(wrong?.solved === false, "A wrong practice answer is marked as not solved");
  const right = await submit(g, "practice", SOLUTIONS[p.problem.id]);
  ok(right?.solved === true && typeof right?.timeMs === "number" && !right?.daily, "A right practice answer is solved, with a time and no rewards");
  const hard = await start(g, "practice", "advanced");
  ok(hard?.problem?.difficulty === "hard", "Advanced practice gives a hard problem");
  const runOut = nextEvent(g, "solo:run_result");
  g.emit("solo:run", { kind: "practice", language: "python", code: "print(input()[::-1])", input: "abc" });
  ok((await runOut)?.stdout?.trim() === "cba", "Run with custom input works in practice");

  // 2. The Daily Challenge needs an account
  const err = nextEvent(g, "solo:error", 5000);
  g.emit("solo:start", { kind: "daily" });
  ok(/Log in/.test((await err)?.message ?? ""), "Guests are asked to log in for the Daily Challenge");
  g.disconnect();

  // 3. Same problem for everyone, and the clock doesn't reset when you reopen it
  const id = Date.now().toString().slice(-6);
  const tokenA = await makePlayer(`day_a_${id}`);
  const tokenB = await makePlayer(`day_b_${id}`);
  const tokenC = await makePlayer(`day_c_${id}`);
  const a = await connect(tokenA);
  const b = await connect(tokenB);
  const da = await start(a, "daily");
  const db2 = await start(b, "daily");
  ok(da?.problem?.id && da.problem.id === db2?.problem?.id && da.problem.difficulty === "medium",
    "Everyone gets the same Intermediate problem today", da?.problem?.title ?? "none");
  await wait(1200);
  const again = await start(a, "daily");
  ok(again?.startedAt === da?.startedAt, "Reopening the challenge keeps the same start time");

  // 4. First solve of the day: XP, streak and a place on the board
  const h = nextEvent(a, "solo:hint", 5000);
  a.emit("solo:hint", { kind: "daily" });
  await h;
  const sa = await submit(a, "daily", SOLUTIONS[da.problem.id]);
  ok(sa?.solved && sa?.daily?.firstSolve === true && sa?.daily?.xpGained === 25 && sa?.daily?.dailyStreak === 1,
    "First daily solve gives 25 XP and a 1-day streak", `rank ${sa?.daily?.rank}`);
  const sa2 = await submit(a, "daily", SOLUTIONS[da.problem.id]);
  ok(sa2?.solved && sa2?.daily?.firstSolve === false, "Solving again the same day doesn't count twice");
  const sb = await submit(b, "daily", SOLUTIONS[da.problem.id]);
  ok(sb?.daily?.rank > sa?.daily?.rank, "A slower solve is ranked below a faster one", `A #${sa?.daily?.rank}, B #${sb?.daily?.rank}`);
  const reopened = await start(a, "daily");
  ok(reopened?.solved?.timeMs === sa?.timeMs, "Coming back later shows that today's challenge is done");

  const [rowA] = await db.select({ xp: users.xp, streak: users.dailyStreak }).from(users).where(eq(users.username, `day_a_${id}`));
  ok(rowA?.xp === 25 && rowA?.streak === 1, "XP and streak are saved", `${rowA?.xp} XP`);

  // 5. A streak that continues from yesterday unlocks Daily Habit at 3 days
  const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  await db.update(users).set({ dailyStreak: 2, lastDailyDate: yesterday }).where(eq(users.username, `day_c_${id}`));
  const c = await connect(tokenC);
  await start(c, "daily");
  const sc = await submit(c, "daily", SOLUTIONS[da.problem.id]);
  ok(sc?.daily?.dailyStreak === 3 && (sc?.daily?.newAchievements ?? []).some((x: Json) => x.code === "daily-habit"),
    "Third day in a row unlocks Daily Habit", `streak ${sc?.daily?.dailyStreak}`);

  // 6. Today's board
  const board = (await (await fetch(`${SERVER}/api/daily`)).json()) as Json;
  const entry = (board?.leaderboard ?? []).find((r: Json) => r.username === `day_a_${id}`);
  ok(Boolean(entry) && entry.hintsUsed === 1 && board.solvers >= 3, "Today's board lists the solvers with their hints", `${board?.solvers} solved`);

  a.disconnect();
  b.disconnect();
  c.disconnect();
  await pool.end();
}

main().catch(async (err) => {
  console.error(err);
  await pool.end();
  process.exit(1);
});
