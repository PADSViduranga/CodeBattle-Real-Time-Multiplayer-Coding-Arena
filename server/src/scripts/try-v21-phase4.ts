import { io, type Socket } from "socket.io-client";
import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { db, pool } from "../db";
import { users } from "../db/schema";
import { SOLUTIONS } from "./solutions";

const SERVER = "http://localhost:4000";
const PASS = "phase-four-123";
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

const api = async (path: string, token: string) =>
  (await (await fetch(`${SERVER}/api${path}`, { headers: { Authorization: `Bearer ${token}` } })).json()) as Json;

const connect = (token?: string) =>
  new Promise<Socket>((resolve, reject) => {
    const s = io(SERVER, { transports: ["websocket"], reconnection: false, auth: token ? { token } : {} });
    s.once("connect", () => resolve(s));
    s.once("connect_error", reject);
  });

// A wins: solves `solves` questions (1 for a quick duel), then B gives up if the battle is still going
async function battle(tokenA: string | undefined, tokenB: string | undefined, level: string, mode = "quick", solves = 1) {
  const a = await connect(tokenA);
  const b = await connect(tokenB);
  const start = nextEvent(a, "battle:start", 5000);
  a.emit("queue:join", { name: "XpA", mode, level });
  await wait(150);
  b.emit("queue:join", { name: "XpB", mode, level });
  const s = await start;
  const ended = nextEvent(a, "battle:end");
  let problemId: string = s.round.problem.id;
  for (let i = 0; i < solves; i++) {
    const next = mode === "marathon" ? nextEvent(a, "battle:round_start") : null;
    a.emit("battle:submit", { roomId: s.roomId, language: "python", code: SOLUTIONS[problemId] });
    if (next) problemId = (await next)?.round?.problem?.id;
  }
  if (mode === "marathon") b.emit("battle:forfeit", { roomId: s.roomId });
  const end = await ended;
  const keyOf = (name: string) => s.players.find((p: Json) => p.name === name)?.id;
  a.disconnect();
  b.disconnect();
  await wait(300);
  return { end, keyOf };
}

const codes = (p: Json) => (p?.newAchievements ?? []).map((x: Json) => x.code);

async function main() {
  const id = Date.now().toString().slice(-6);
  const nameA = `xp_a_${id}`;
  const nameB = `xp_b_${id}`;
  const tokenA = await makePlayer(nameA);
  const tokenB = await makePlayer(nameB);

  // 1. First rated win: XP for the win and the solve, streak 1, first achievements
  const m1 = await battle(tokenA, tokenB, "beginner");
  const pa = m1.end?.progress?.[m1.keyOf(nameA)];
  const pb = m1.end?.progress?.[m1.keyOf(nameB)];
  ok(pa?.xpGained === 45 && pa?.winStreak === 1, "Winner gets 45 XP (40 for the win + 5 for the solve)", `${pa?.xpGained} XP`);
  ok(pb?.xpGained === 10 && pb?.winStreak === 0, "Loser still gets 10 XP and the streak is 0", `${pb?.xpGained} XP`);
  ok(codes(pa).includes("first-win") && codes(pa).includes("speed-demon"), "First Victory and Speed Demon unlocked", codes(pa).join(", "));

  // 2. Three wins in a row
  const m2 = await battle(tokenA, tokenB, "beginner");
  const p2 = m2.end?.progress?.[m2.keyOf(nameA)];
  ok(p2?.winStreak === 2 && !codes(p2).includes("first-win"), "Second win: streak 2, achievements are not given twice");
  const m3 = await battle(tokenA, tokenB, "beginner");
  const p3 = m3.end?.progress?.[m3.keyOf(nameA)];
  ok(p3?.winStreak === 3 && codes(p3).includes("streak-3"), "Third win in a row unlocks On Fire", `streak ${p3?.winStreak}`);

  // 3. Advanced gives 1.5x XP; winning without hints unlocks Pure Skill
  const m4 = await battle(tokenA, tokenB, "advanced");
  const p4 = m4.end?.progress?.[m4.keyOf(nameA)];
  ok(p4?.xpGained === 68, "Advanced match gives 1.5x XP", `${p4?.xpGained} XP`);
  ok(codes(p4).includes("pure-skill"), "Advanced win without hints unlocks Pure Skill");

  // 4. Marathon: 3 rounds in a row, then the rival gives up
  const m5 = await battle(tokenA, tokenB, "beginner", "marathon", 3);
  const p5 = m5.end?.progress?.[m5.keyOf(nameA)];
  ok(p5?.xpGained === 55, "Marathon win with 3 solves gives 55 XP", `${p5?.xpGained} XP`);
  ok(["marathon-winner", "combo-king", "streak-5"].every((c) => codes(p5).includes(c)),
    "Marathon Runner, Combo King and Unstoppable unlocked", codes(p5).join(", "));
  ok(p5?.leveledUp === true && p5?.level === 3 && p5?.name === "Debugger", "Going from 203 to 258 XP is a level up to 3 (Debugger)", `level ${p5?.level}`);

  // 5. Friendly and guest matches give no XP
  const [before] = await db.select({ xp: users.xp }).from(users).where(eq(users.username, nameA));
  const host = await connect(tokenA);
  const friend = await connect(tokenB);
  const created = nextEvent(host, "room:created", 5000);
  host.emit("room:create", { mode: "quick", level: "beginner" });
  const room = await created;
  const fStart = nextEvent(host, "battle:start", 5000);
  friend.emit("room:join", { code: room?.code });
  const fs = await fStart;
  const fEnd = nextEvent(host, "battle:end");
  host.emit("battle:submit", { roomId: fs.roomId, language: "python", code: SOLUTIONS[fs.round.problem.id] });
  const fe = await fEnd;
  host.disconnect();
  friend.disconnect();
  const [afterFriendly] = await db.select({ xp: users.xp }).from(users).where(eq(users.username, nameA));
  ok(Object.keys(fe?.progress ?? {}).length === 0 && afterFriendly.xp === before.xp, "Friendly matches give no XP");
  const guests = await battle(undefined, undefined, "beginner");
  ok(Object.keys(guests.end?.progress ?? {}).length === 0, "Guest matches give no XP");

  // 6. What the website shows
  const me = await api("/auth/me", tokenA);
  ok(me?.user?.level?.level === 3 && typeof me?.user?.tier === "string" && me?.user?.winStreak === 5,
    "Account info has the level, tier and win streak", `${me?.user?.tier}, streak ${me?.user?.winStreak}`);
  const prof = await api("/profile/me", tokenA);
  const earned = (prof?.profile?.achievements ?? []).filter((a: Json) => a.earnedAt).length;
  ok(earned === 7 && prof?.profile?.achievements?.length === 10, "Profile lists 7 of 10 achievements as earned", `${earned}`);
  const board = await (await fetch(`${SERVER}/api/leaderboard`)).json() as Json;
  ok((board?.leaderboard ?? []).every((r: Json) => typeof r.tier === "string" && typeof r.level === "number"),
    "Every leaderboard row has a tier and a level");

  await pool.end();
}

main().catch(async (err) => {
  console.error(err);
  await pool.end();
  process.exit(1);
});
