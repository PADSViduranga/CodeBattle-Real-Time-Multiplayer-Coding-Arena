import { io, type Socket } from "socket.io-client";
import bcrypt from "bcryptjs";
import { randomUUID } from "crypto";
import { eq } from "drizzle-orm";
import { db } from "../db";
import { matches, users } from "../db/schema";
import { SOLUTIONS } from "./solutions";

const SERVER = "http://localhost:4000";
const PASS = "phase-four-123";
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const ok = (pass: boolean, label: string, detail = "") =>
  console.log(`${pass ? "✅" : "❌"} ${label}${detail ? ` (${detail})` : ""}`);

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Json = any;

interface Player {
  socket: Socket;
  id: string;
  resumed: Promise<Json | null>;
}

// Connects and waits for the welcome, which carries our player id.
// Also catches a battle:resume if the server sends one right after.
function connect(auth: Record<string, string>): Promise<Player> {
  return new Promise((resolve, reject) => {
    const socket = io(SERVER, { transports: ["websocket"], auth, reconnection: false });
    const resumed = new Promise<Json | null>((r) => {
      socket.once("battle:resume", r);
      setTimeout(() => r(null), 3000);
    });
    socket.once("welcome", (w: { id: string }) => resolve({ socket, id: w.id, resumed }));
    socket.once("connect_error", reject);
  });
}

const next = (s: Socket, event: string, ms = 10_000) =>
  Promise.race([new Promise<Json>((r) => s.once(event, r)), wait(ms).then(() => null)]);

async function match(a: Player, b: Player, mode = "quick") {
  const started = next(a.socket, "battle:start");
  a.socket.emit("queue:join", { name: "Alpha", mode });
  b.socket.emit("queue:join", { name: "Bravo", mode });
  const battle = await started;
  if (!battle) throw new Error("Match did not start");
  return battle;
}

async function makeUser(username: string) {
  const [u] = await db.insert(users).values({
    username, email: `${username}@example.test`, passwordHash: await bcrypt.hash(PASS, 10), emailVerified: true,
  }).returning({ id: users.id });
  return u.id;
}

async function login(username: string) {
  const res = await fetch(`${SERVER}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ identifier: username, password: PASS }),
  });
  return String(((await res.json()) as Json).token);
}

async function main() {
  const run = Date.now().toString().slice(-6);

  // Refresh during a battle
  const guestA = randomUUID();
  let a = await connect({ guestId: guestA });
  const b = await connect({ guestId: randomUUID() });
  ok(a.id === `g:${guestA}`, "Guests get a stable player id");
  const battle = await match(a, b);

  const gone = next(b.socket, "battle:opponent_disconnected");
  a.socket.disconnect();
  const g = await gone;
  ok(g?.playerId === a.id && g?.graceMs === 20000, "Rival is told you disconnected (20s to come back)");

  const back = next(b.socket, "battle:opponent_reconnected");
  a = await connect({ guestId: guestA });
  const resumed = await a.resumed;
  ok(resumed?.battle?.roomId === battle.roomId && resumed?.battle?.round?.problem?.id === battle.round.problem.id,
    "Coming back puts you in the same battle, same question");
  ok(Boolean(await back), "Rival is told you're back");

  const solution = SOLUTIONS[battle.round.problem.id];
  if (!solution) console.log(`⚠️  No solution in solutions.ts for "${battle.round.problem.id}"`);
  const end1 = next(b.socket, "battle:end", 30_000);
  a.socket.emit("battle:submit", { roomId: battle.roomId, language: "python", code: solution ?? "" });
  const e1 = await end1;
  ok(e1?.winnerId === a.id && e1?.reason === "solved", "Your seat still works after coming back (solved and won)");
  a.socket.disconnect();
  b.socket.disconnect();

  // Not coming back in time
  const c = await connect({ guestId: randomUUID() });
  const d = await connect({ guestId: randomUUID() });
  await match(c, d);
  const end2 = next(d.socket, "battle:end", 30_000);
  c.socket.disconnect();
  console.log("   …waiting 20 seconds for the grace period");
  const e2 = await end2;
  ok(e2?.reason === "forfeit" && e2?.winnerId === d.id, "Not back within 20 seconds = forfeit");
  d.socket.disconnect();

  // Marathon answer state survives a refresh
  const guestE = randomUUID();
  let e = await connect({ guestId: guestE });
  const f = await connect({ guestId: randomUUID() });
  const mb = await match(e, f, "marathon");
  const failed = next(f.socket, "battle:round_failed", 30_000);
  e.socket.emit("battle:submit", { roomId: mb.roomId, language: "python", code: 'print("wrong")' });
  await failed;
  e.socket.disconnect();
  await wait(300);
  e = await connect({ guestId: guestE });
  const r3 = await e.resumed;
  ok(r3?.me?.attempted === true && r3?.me?.failedPenalty === 20 && r3?.scores?.[e.id] === -20,
    "Marathon answer and score are restored after a refresh");
  const end3 = next(f.socket, "battle:end");
  e.socket.emit("battle:forfeit", { roomId: mb.roomId });
  await end3;
  e.socket.disconnect();
  f.socket.disconnect();

  // Play a friend
  const hostName = `fh_${run}`;
  const friendName = `fg_${run}`;
  const hostUserId = await makeUser(hostName);
  await makeUser(friendName);
  const host = await connect({ token: await login(hostName) });
  const friend = await connect({ token: await login(friendName) });
  ok(host.id === `u:${hostUserId}`, "Logged-in players are identified by their account");

  const created = next(host.socket, "room:created");
  host.socket.emit("room:create", { mode: "marathon" });
  const room = await created;
  ok(/^[A-HJ-NP-Z2-9]{6}$/.test(room?.code ?? ""), "Private room gets a 6-character code", room?.code);

  const badErr = next(friend.socket, "room:error");
  friend.socket.emit("room:join", { code: "ZZZZZZ" });
  ok(Boolean((await badErr)?.message), "A wrong code is refused");

  const selfErr = next(host.socket, "room:error");
  host.socket.emit("room:join", { code: room.code });
  ok(Boolean((await selfErr)?.message?.includes("own room")), "You can't join your own room");

  const privateStart = next(host.socket, "battle:start");
  friend.socket.emit("room:join", { code: room.code });
  const pb = await privateStart;
  ok(pb?.private === true && pb?.mode === "marathon", "Friend joins with the code: a private battle in the host's mode");

  const stranger = await connect({ guestId: randomUUID() });
  const reuse = next(stranger.socket, "room:error");
  stranger.socket.emit("room:join", { code: room.code });
  ok(Boolean(await reuse), "A code only works once");

  const privateEnd = next(host.socket, "battle:end");
  friend.socket.emit("battle:forfeit", { roomId: pb.roomId });
  const pe = await privateEnd;
  await wait(300);
  const [row] = await db.select().from(matches).where(eq(matches.id, pb.roomId));
  ok(pe?.winnerId === host.id && row?.player1RatingChange === null && row?.player2RatingChange === null,
    "Friendly matches are unrated");

  const host2 = await connect({ guestId: randomUUID() });
  const created2 = next(host2.socket, "room:created");
  host2.socket.emit("room:create", { mode: "quick" });
  const code2 = (await created2)?.code;
  host2.socket.disconnect();
  await wait(500);
  const leftErr = next(stranger.socket, "room:error");
  stranger.socket.emit("room:join", { code: code2 });
  ok(Boolean(await leftErr), "The code stops working when the host leaves");

  host.socket.disconnect();
  friend.socket.disconnect();
  stranger.socket.disconnect();
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
