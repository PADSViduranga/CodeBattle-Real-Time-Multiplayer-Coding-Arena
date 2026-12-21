import { io, type Socket } from "socket.io-client";

const URL = "http://localhost:4000";
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const connect = () =>
  new Promise<Socket>((resolve, reject) => {
    const s = io(URL, { transports: ["websocket"] });
    s.once("connect", () => resolve(s));
    s.once("connect_error", reject);
  });
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const nextEvent = (s: Socket, event: string, ms = 3000) =>
  Promise.race([new Promise<any>((r) => s.once(event, r)), wait(ms).then(() => null)]);

async function main() {
  // 1. Different modes must NOT match
  const a = await connect();
  const b = await connect();
  let matched = false;
  a.on("match:found", () => (matched = true));
  b.on("match:found", () => (matched = true));
  a.emit("queue:join", { name: "QuickA", mode: "quick" });
  b.emit("queue:join", { name: "MarathonB", mode: "marathon" });
  await wait(1500);
  console.log(matched ? "❌ quick and marathon players were matched" : "✅ different modes are not matched");

  // 2. B switches to quick → should match A
  const quickStart = nextEvent(b, "battle:start");
  b.emit("queue:join", { name: "MarathonB", mode: "quick" });
  const q = await quickStart;
  console.log(q ? `✅ same mode matched: ${q.mode}, ${q.totalRounds} round, ${q.roundMs / 60000} min` : "❌ quick players were not matched");
  a.disconnect();
  b.disconnect();
  await wait(500);

  // 3. Marathon pair
  const c = await connect();
  const d = await connect();
  const marathonStart = nextEvent(c, "battle:start");
  c.emit("queue:join", { name: "MarathonC", mode: "marathon" });
  d.emit("queue:join", { name: "MarathonD", mode: "marathon" });
  const m = await marathonStart;
  console.log(m
    ? `✅ marathon matched: ${m.totalRounds} rounds × ${m.roundMs / 1000}s, first problem "${m.round.problem.title}"`
    : "❌ marathon players were not matched");
  c.disconnect();
  d.disconnect();
  await wait(500);

  // 4. Leaving the queue really removes you
  const e = await connect();
  e.emit("queue:join", { name: "Leaver", mode: "quick" });
  await wait(300);
  e.emit("queue:leave");
  await wait(300);
  const f = await connect();
  let fMatched = false;
  f.on("match:found", () => (fMatched = true));
  f.emit("queue:join", { name: "Late", mode: "quick" });
  await wait(1000);
  console.log(fMatched ? "❌ matched with someone who left the queue" : "✅ leaving the queue works");
  f.emit("queue:leave");
  e.disconnect();
  f.disconnect();

  // 5. Disconnecting mid-battle = forfeit for the leaver
  const g = await connect();
  const h = await connect();
  const gStart = nextEvent(g, "battle:start");
  g.emit("queue:join", { name: "Stayer", mode: "quick" });
  h.emit("queue:join", { name: "Quitter", mode: "quick" });
  await gStart;
  const gEnd = nextEvent(g, "battle:end", 25_000);
  h.disconnect();
  const end = await gEnd;
  console.log(end && end.reason === "forfeit" && end.winnerId === g.id
    ? "✅ leaving mid-battle gives the win to the other player after the 20s grace"
    : `❌ unexpected end: ${JSON.stringify(end)}`);
  g.disconnect();

  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
