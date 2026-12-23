import { io, type Socket } from "socket.io-client";
import { randomUUID } from "crypto";
import { SOLUTIONS } from "./solutions";

const URL = "http://localhost:4000";
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const ok = (pass: boolean, label: string, detail = "") =>
  console.log(`${pass ? "✅" : "❌"} ${label}${detail ? ` (${detail})` : ""}`);
const connect = (guestId?: string) =>
  new Promise<Socket>((resolve, reject) => {
    const s = io(URL, { transports: ["websocket"], reconnection: false, auth: guestId ? { guestId } : {} });
    s.once("connect", () => resolve(s));
    s.once("connect_error", reject);
  });
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const nextEvent = (s: Socket, event: string, ms = 5000): Promise<any> =>
  Promise.race([new Promise((r) => s.once(event, r)), wait(ms).then(() => null)]);

async function pair(mode: string, a?: Socket, b?: Socket) {
  const p = a ?? (await connect());
  const q = b ?? (await connect());
  const start = nextEvent(p, "battle:start");
  p.emit("queue:join", { name: "HintA", mode, level: "beginner" });
  await wait(150);
  q.emit("queue:join", { name: "HintB", mode, level: "beginner" });
  return { a: p, b: q, start: await start };
}

async function end(a: Socket, b: Socket, roomId?: string) {
  const ended = nextEvent(b, "battle:end");
  if (roomId) a.emit("battle:forfeit", { roomId });
  await ended;
  a.disconnect();
  b.disconnect();
  await wait(300);
}

async function main() {
  // 1. Hints: two per question, only the asker sees the text
  const h = await pair("quick");
  const roomId = h.start?.roomId;
  const rivalSaw = nextEvent(h.b, "battle:opponent_hint");
  const first = nextEvent(h.a, "battle:hint");
  h.a.emit("battle:hint", { roomId });
  const h1 = await first;
  ok(h1?.number === 1 && typeof h1?.text === "string" && h1.text.length > 0, "First hint arrives with its text", h1?.text ?? "none");
  const seen = await rivalSaw;
  ok(seen?.number === 1 && !("text" in (seen ?? {})), "The rival is told a hint was used, but not what it says");
  const second = nextEvent(h.a, "battle:hint");
  h.a.emit("battle:hint", { roomId });
  ok((await second)?.number === 2, "Second hint arrives");
  const noMore = nextEvent(h.a, "battle:error");
  h.a.emit("battle:hint", { roomId });
  ok(/No hints left/.test((await noMore)?.message ?? ""), "A third hint is refused");

  // 2. Solving after 2 hints is worth 30 points less (never below 10)
  const solved = nextEvent(h.a, "battle:round_solved", 30_000);
  h.a.emit("battle:submit", { roomId, language: "python", code: SOLUTIONS[h.start.round.problem.id] });
  const s = await solved;
  ok(s?.hintsUsed === 2 && s.points <= 70 && s.points >= 10, "Each hint took 15 points off the solve", s ? `${s.points} pts` : "no solve");
  await wait(500);
  const late = nextEvent(h.a, "battle:error");
  h.a.emit("battle:hint", { roomId });
  ok(Boolean(await late), "No hints once the battle is over");
  h.a.disconnect();
  h.b.disconnect();
  await wait(300);

  // 3. Emoji reactions reach both players, with a short cooldown and only allowed emojis
  const r = await pair("quick");
  const rRoom = r.start?.roomId;
  const toRival = nextEvent(r.b, "battle:reaction");
  const toMe = nextEvent(r.a, "battle:reaction");
  r.a.emit("battle:react", { roomId: rRoom, emoji: "🔥" });
  const got = await toRival;
  ok(got?.emoji === "🔥" && Boolean(await toMe), "A reaction reaches both players");
  let extra = 0;
  r.b.on("battle:reaction", () => extra++);
  r.a.emit("battle:react", { roomId: rRoom, emoji: "😮" });
  r.a.emit("battle:react", { roomId: rRoom, emoji: "💩" });
  await wait(600);
  ok(extra === 0, "Spam and unknown emojis are ignored");
  const outsider = await connect();
  outsider.emit("battle:react", { roomId: rRoom, emoji: "GG" });
  await wait(600);
  ok(extra === 0, "Someone outside the battle can't send reactions into it");
  outsider.disconnect();
  await end(r.a, r.b, rRoom);

  // 4. Marathon combo: winning rounds back to back earns +10, then +20
  const m = await pair("marathon");
  const mRoom = m.start?.roomId;
  let problemId: string = m.start?.round?.problem?.id;
  const bonuses: number[] = [];
  for (let i = 0; i < 3; i++) {
    const got = nextEvent(m.a, "battle:round_solved", 30_000);
    const next = nextEvent(m.a, "battle:round_start", 30_000);
    m.a.emit("battle:submit", { roomId: mRoom, language: "python", code: SOLUTIONS[problemId] });
    const rs = await got;
    bonuses.push(rs?.comboBonus ?? -1);
    const ns = await next;
    problemId = ns?.round?.problem?.id;
  }
  ok(bonuses.join(",") === "0,10,20", "Combo bonus grows for back-to-back round wins", bonuses.join(", "));

  // A round nobody wins breaks the combo
  const both = nextEvent(m.a, "battle:round_end", 30_000);
  const after = nextEvent(m.a, "battle:round_start", 30_000);
  m.a.emit("battle:submit", { roomId: mRoom, language: "python", code: "import sys\nsys.exit(1)" });
  m.b.emit("battle:submit", { roomId: mRoom, language: "python", code: "import sys\nsys.exit(1)" });
  ok((await both)?.reason === "both_failed", "Both wrong: nobody wins the round");
  problemId = (await after)?.round?.problem?.id;
  const reset = nextEvent(m.a, "battle:round_solved", 30_000);
  m.a.emit("battle:submit", { roomId: mRoom, language: "python", code: SOLUTIONS[problemId] });
  ok((await reset)?.comboBonus === 0, "After a round nobody won, the combo starts again");
  await end(m.a, m.b, mRoom);

  // 5. A refresh keeps the hints already opened
  const gid = randomUUID();
  const p = await connect(gid);
  const q = await connect();
  const pq = await pair("quick", p, q);
  const pRoom = pq.start?.roomId;
  const one = nextEvent(p, "battle:hint");
  p.emit("battle:hint", { roomId: pRoom });
  await one;
  p.disconnect();
  await wait(500);
  const back = io(URL, { transports: ["websocket"], reconnection: false, auth: { guestId: gid }, autoConnect: false });
  const resumedEvent = nextEvent(back, "battle:resume");
  back.connect();
  const resumed = await resumedEvent;
  ok(resumed?.me?.hints?.length === 1, "After a refresh the opened hint is shown again");
  await end(back, q, pRoom);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
