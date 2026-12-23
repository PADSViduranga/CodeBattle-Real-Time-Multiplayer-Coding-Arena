import { io, type Socket } from "socket.io-client";
import { eq } from "drizzle-orm";
import { db, pool } from "../db";
import { matches } from "../db/schema";

const URL = "http://localhost:4000";
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const ok = (pass: boolean, label: string, detail = "") =>
  console.log(`${pass ? "✅" : "❌"} ${label}${detail ? ` (${detail})` : ""}`);
const connect = () =>
  new Promise<Socket>((resolve, reject) => {
    const s = io(URL, { transports: ["websocket"], reconnection: false });
    s.once("connect", () => resolve(s));
    s.once("connect_error", reject);
  });
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const nextEvent = (s: Socket, event: string, ms = 4000): Promise<any> =>
  Promise.race([new Promise((r) => s.once(event, r)), wait(ms).then(() => null)]);

async function pair(level: string | undefined, mode = "quick") {
  const a = await connect();
  const b = await connect();
  const start = nextEvent(a, "battle:start");
  a.emit("queue:join", { name: "LevelA", mode, level });
  await wait(150);
  b.emit("queue:join", { name: "LevelB", mode, level });
  return { a, b, start: await start };
}

async function finish(a: Socket, b: Socket, roomId: string | undefined) {
  const ended = nextEvent(b, "battle:end");
  if (roomId) a.emit("battle:forfeit", { roomId });
  await ended;
  a.disconnect();
  b.disconnect();
  await wait(300);
}

async function main() {
  // 1. Different levels never meet
  const x = await connect();
  const y = await connect();
  let crossMatched = false;
  x.on("match:found", () => (crossMatched = true));
  y.on("match:found", () => (crossMatched = true));
  x.emit("queue:join", { name: "Begin", mode: "quick", level: "beginner" });
  y.emit("queue:join", { name: "Adv", mode: "quick", level: "advanced" });
  await wait(1500);
  ok(!crossMatched, "Beginner and Advanced players are not matched with each other");

  // 2. Someone else at Advanced is matched with the waiting Advanced player
  const z = await connect();
  const zStart = nextEvent(z, "battle:start");
  z.emit("queue:join", { name: "Adv2", mode: "quick", level: "advanced" });
  const zs = await zStart;
  ok(zs?.level === "advanced" && zs?.round?.problem?.difficulty === "hard",
    "Same level is matched and gets an Advanced (hard) problem", zs ? `${zs.level}, ${zs.round.problem.title}` : "no battle");
  ok(zs?.roundMs === 15 * 60_000, "Advanced quick duel lasts 15 minutes", zs ? `${zs.roundMs / 60000} min` : "");
  await finish(y, z, zs?.roomId);
  x.emit("queue:leave");
  x.disconnect();

  // 3. Intermediate quick duel
  const i = await pair("intermediate");
  ok(i.start?.level === "intermediate" && i.start?.round?.problem?.difficulty === "medium",
    "Intermediate players get a medium problem", i.start ? i.start.round.problem.title : "no battle");
  ok(i.start?.roundMs === 12 * 60_000, "Intermediate quick duel lasts 12 minutes");
  const roomI = i.start?.roomId;
  await finish(i.a, i.b, roomI);
  if (roomI) {
    const [row] = await db.select({ level: matches.level }).from(matches).where(eq(matches.id, roomI));
    ok(row?.level === "intermediate", "The saved match remembers its level", row?.level ?? "not saved");
  }

  // 4. No level sent (older clients) means Beginner
  const d = await pair(undefined);
  ok(d.start?.level === "beginner" && d.start?.round?.problem?.difficulty === "easy", "No level chosen counts as Beginner");
  await finish(d.a, d.b, d.start?.roomId);

  // 5. Advanced Marathon: 10 rounds of 4 minutes
  const m = await pair("advanced", "marathon");
  ok(m.start?.totalRounds === 10 && m.start?.roundMs === 4 * 60_000 && m.start?.round?.problem?.difficulty === "hard",
    "Advanced Marathon has 10 rounds of 4 minutes with hard problems",
    m.start ? `${m.start.totalRounds} × ${m.start.roundMs / 60000} min` : "no battle");
  await finish(m.a, m.b, m.start?.roomId);

  // 6. Private rooms keep the host's level
  const host = await connect();
  const friend = await connect();
  const created = nextEvent(host, "room:created");
  host.emit("room:create", { name: "Host", mode: "quick", level: "advanced" });
  const room = await created;
  ok(room?.level === "advanced", "Private room is created with the chosen level");
  const fStart = nextEvent(friend, "battle:start");
  friend.emit("room:join", { code: room?.code, name: "Friend" });
  const fs = await fStart;
  ok(fs?.private === true && fs?.level === "advanced" && fs?.round?.problem?.difficulty === "hard",
    "The friend plays at the host's level");
  await finish(host, friend, fs?.roomId);

  await pool.end();
}

main().catch(async (err) => {
  console.error(err);
  await pool.end();
  process.exit(1);
});
