import { io, type Socket } from "socket.io-client";
import { SOLUTIONS } from "./solutions";

const URL = "http://localhost:4000";
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const connect = () =>
  new Promise<Socket>((resolve, reject) => {
    const s = io(URL, { transports: ["websocket"] });
    s.once("connect", () => resolve(s));
    s.once("connect_error", reject);
  });
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const next = (s: Socket, event: string, ms = 30_000) =>
  Promise.race([new Promise<any>((r) => s.once(event, r)), wait(ms).then(() => null)]);
const ok = (pass: boolean, label: string, detail = "") =>
  console.log(`${pass ? "✅" : "❌"} ${label}${detail ? ` (${detail})` : ""}`);

async function main() {
  const c = await connect();
  const d = await connect();
  const cid = c.id ?? "";
  const did = d.id ?? "";

  const started = next(c, "battle:start", 5000);
  c.emit("queue:join", { name: "MarathonC", mode: "marathon" });
  d.emit("queue:join", { name: "MarathonD", mode: "marathon" });
  const battle = await started;
  if (!battle) throw new Error("Marathon did not start");
  const roomId: string = battle.roomId;
  const problemId: string = battle.round.problem.id;
  console.log(`Round 1: "${battle.round.problem.title}"\n`);

  // C answers wrong → −20 and locked out
  const failed = next(d, "battle:round_failed");
  c.emit("battle:submit", { roomId, language: "python", code: 'print("wrong")' });
  const f = await failed;
  ok(f?.playerId === cid && f?.penalty === 20, "Wrong answer costs 20 points", `C total ${f?.scores?.[cid]}`);

  const refused = next(c, "battle:error", 5000);
  c.emit("battle:submit", { roomId, language: "python", code: SOLUTIONS[problemId] });
  const e = await refused;
  ok(Boolean(e?.message?.includes("already used")), "Second answer on the same question is refused", e?.message);

  // D answers right → round ends at once, next question starts
  const roundEnd = next(c, "battle:round_end");
  const roundStart = next(c, "battle:round_start");
  d.emit("battle:submit", { roomId, language: "python", code: SOLUTIONS[problemId] });
  const re = await roundEnd;
  ok(re?.reason === "solved" && re?.winnerId === did, "Correct answer wins the round straight away",
    `D +${re?.roundPoints?.[did]}, C ${re?.roundPoints?.[cid]}`);
  const rs = await roundStart;
  ok(rs?.round?.index === 1, "Next question starts automatically", `Round 2: "${rs?.round?.problem?.title}"`);
  ok((re?.carriedMs ?? 0) > 0 && rs?.round?.durationMs === 120_000 + re?.carriedMs,
    "Leftover time carried to the next question",
    `+${Math.round((re?.carriedMs ?? 0) / 1000)}s → question 2 lasts ${Math.round((rs?.round?.durationMs ?? 0) / 1000)}s`);

  // Both answer wrong → round ends, next question
  const roundEnd2 = next(c, "battle:round_end");
  const roundStart2 = next(c, "battle:round_start");
  c.emit("battle:submit", { roomId, language: "python", code: 'print("wrong")' });
  d.emit("battle:submit", { roomId, language: "python", code: 'print("also wrong")' });
  const re2 = await roundEnd2;
  ok(re2?.reason === "both_failed", "Both wrong → next question", `totals C ${re2?.scores?.[cid]}, D ${re2?.scores?.[did]}`);
  const rs2 = await roundStart2;
  ok(rs2?.round?.index === 2, "Round 3 starts");

  // Finish with a forfeit
  const end = next(d, "battle:end", 5000);
  c.emit("battle:forfeit", { roomId });
  const en = await end;
  ok(en?.reason === "forfeit" && en?.winnerId === did, "Forfeit ends the marathon",
    `final D ${en?.scores?.[did]} – C ${en?.scores?.[cid]}`);

  c.disconnect();
  d.disconnect();
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
