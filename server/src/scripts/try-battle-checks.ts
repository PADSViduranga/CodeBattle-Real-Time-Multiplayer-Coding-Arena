import { io, type Socket } from "socket.io-client";
import * as Old from "./solutions";

const URL = "http://localhost:4000";
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const connect = () =>
  new Promise<Socket>((resolve, reject) => {
    const s = io(URL, { transports: ["websocket"] });
    s.once("connect", () => resolve(s));
    s.once("connect_error", reject);
  });
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const next = (s: Socket, event: string, ms = 60_000) =>
  Promise.race([new Promise<any>((r) => s.once(event, r)), wait(ms).then(() => null)]);

const ok = (pass: boolean, label: string, detail = "") =>
  console.log(`${pass ? "✅" : "❌"} ${label}${detail ? ` (${detail})` : ""}`);

// Python solutions for the 11 new problems
const NEW: Record<string, string> = {
  "even-or-odd": `n = int(input())\nprint("EVEN" if n % 2 == 0 else "ODD")`,
  factorial: `import math\nprint(math.factorial(int(input())))`,
  "sum-of-digits": `print(sum(map(int, input().strip())))`,
  "count-words": `print(len(input().split()))`,
  "biggest-gap": `import sys\nd = sys.stdin.read().split()\nn = int(d[0])\nx = list(map(int, d[1:1 + n]))\nprint(max(x) - min(x))`,
  "sum-of-list": `import sys\nd = sys.stdin.read().split()\nn = int(d[0])\nprint(sum(map(int, d[1:1 + n])))`,
  "title-case": `print(" ".join(w[:1].upper() + w[1:] for w in input().strip().split(" ")))`,
  "times-table": `n = int(input())\nprint("\\n".join(f"{n} x {i} = {n * i}" for i in range(1, 11)))`,
  "is-prime": `n = int(input())\nprint("YES" if n > 1 and all(n % i for i in range(2, int(n ** 0.5) + 1)) else "NO")`,
  "count-letter": `w = input().strip()\nc = input().strip()\nprint(w.count(c))`,
  fibonacci: `n = int(input())\na, b = 0, 1\nfor _ in range(n):\n    a, b = b, a + b\nprint(a)`,
};

// Find the solution for one of the original 6 problems, whatever solutions.ts exports
function oldSolution(id: string): string | undefined {
  for (const v of Object.values(Old) as unknown[]) {
    if (typeof v === "function") {
      try {
        const r = (v as (x: string) => unknown)(id);
        if (typeof r === "string") return r;
      } catch {
        // not that kind of function
      }
    } else if (v && typeof v === "object" && id in (v as object)) {
      const r = (v as Record<string, unknown>)[id];
      if (typeof r === "string") return r;
      if (r && typeof r === "object" && "python" in r) return String((r as Record<string, unknown>).python);
    }
  }
  return undefined;
}

async function startQuick(nameA: string, nameB: string) {
  const a = await connect();
  const b = await connect();
  const started = next(a, "battle:start", 5000);
  a.emit("queue:join", { name: nameA, mode: "quick" });
  b.emit("queue:join", { name: nameB, mode: "quick" });
  const battle = await started;
  if (!battle) throw new Error("Quick match did not start");
  return { a, b, battle };
}

async function submit(s: Socket, roomId: string, language: string, code: string) {
  const result = next(s, "battle:result");
  s.emit("battle:submit", { roomId, language, code });
  return result;
}

async function main() {
  const { a, b, battle } = await startQuick("Checker", "Watcher");
  const roomId: string = battle.roomId;
  const problem = battle.round.problem;
  console.log(`Battle started: "${problem.title}" (${problem.id})\n`);

  // 1. Run custom input (Python) + rival sees it
  const rivalSawRun = next(b, "battle:opponent_ran", 5000);
  const runResult = next(a, "battle:run_result");
  a.emit("battle:run", { roomId, language: "python", code: "import sys\nprint(sys.stdin.read().strip())", input: "hello" });
  const run = await runResult;
  ok(run?.stdout?.trim() === "hello", "Run custom input (Python)", `stdout="${run?.stdout?.trim()}", ${run?.durationMs} ms`);
  ok(Boolean(await rivalSawRun), "Rival sees 'testing their code'");

  // 2. Run in JavaScript too
  const jsResult = next(a, "battle:run_result");
  a.emit("battle:run", { roomId, language: "javascript", code: `console.log(require("fs").readFileSync(0, "utf8").trim())`, input: "js works" });
  const js = await jsResult;
  ok(js?.stdout?.trim() === "js works", "Run custom input (JavaScript)", `stdout="${js?.stdout?.trim()}"`);

  // 3. Wrong answer + rival sees progress
  const rivalProgress = next(b, "battle:progress", 30_000);
  const wrong = await submit(a, roomId, "python", 'print("definitely wrong")');
  ok(wrong?.verdict === "wrong_answer", "Wrong answer detected", `${wrong?.passed}/${wrong?.total}`);
  const p = await rivalProgress;
  ok(p?.playerId === a.id, "Rival sees your test progress", `${p?.passed}/${p?.total}`);

  // 4. Runtime error
  const rt = await submit(a, roomId, "python", 'raise Exception("boom")');
  ok(rt?.verdict === "runtime_error", "Runtime error detected", rt?.verdict);

  // 5. Compile error (Java)
  const ce = await submit(a, roomId, "java", 'public class Main { public static void main(String[] a) { System.out.println("x") } }');
  ok(ce?.verdict === "compile_error", "Java compile error detected", ce?.verdict);

  // 6. Time limit
  const tle = await submit(a, roomId, "python", "while True:\n    pass");
  ok(tle?.verdict === "time_limit_exceeded", "Infinite loop stopped (time limit)", tle?.verdict);

  // 7. Double submit is blocked
  const errors: string[] = [];
  const onError = (e: { message: string }) => errors.push(e.message);
  a.on("battle:error", onError);
  const firstResult = next(a, "battle:result");
  a.emit("battle:submit", { roomId, language: "python", code: 'print("x")' });
  a.emit("battle:submit", { roomId, language: "python", code: 'print("x")' });
  await firstResult;
  await wait(500);
  a.off("battle:error", onError);
  ok(errors.some((m) => m.includes("previous submission")), "Double submit blocked", errors[0] ?? "no error received");

  // 8. Solve → A wins with points
  const solution = NEW[problem.id] ?? oldSolution(problem.id);
  if (!solution) {
    console.log(`⚠️  No solution known for ${problem.id}, skipping the solve check`);
    a.emit("battle:forfeit", { roomId });
  } else {
    const end = next(b, "battle:end");
    const solved = await submit(a, roomId, "python", solution);
    const e = await end;
    ok(solved?.verdict === "passed", "Correct solution accepted", `${solved?.passed}/${solved?.total}`);
    ok(e?.winnerId === a.id && e?.reason === "solved", "Solver wins the battle", `reason=${e?.reason}, points=${e?.scores?.[a.id ?? ""]}`);
  }
  a.disconnect();
  b.disconnect();
  await wait(500);

  // 9. Forfeit
  const f = await startQuick("Stayer", "Giver");
  const fEnd = next(f.a, "battle:end", 5000);
  f.b.emit("battle:forfeit", { roomId: f.battle.roomId });
  const fe = await fEnd;
  ok(fe?.winnerId === f.a.id && fe?.reason === "forfeit", "Forfeit gives the other player the win", `reason=${fe?.reason}`);
  f.a.disconnect();
  f.b.disconnect();

  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
