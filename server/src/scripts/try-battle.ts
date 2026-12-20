import { io, type Socket } from "socket.io-client";

const URL = "http://localhost:4000";

// Correct Python solution for each problem
const SOLUTIONS: Record<string, string> = {
  "sum-two": "a, b = map(int, input().split())\nprint(a + b)",
  "reverse-string": "print(input()[::-1])",
  "count-vowels": "s = input()\nprint(sum(1 for c in s.lower() if c in 'aeiou'))",
};

const connect = () =>
  new Promise<Socket>((resolve) => {
    const s = io(URL);
    s.on("connect", () => resolve(s));
  });

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const [alice, bob] = await Promise.all([connect(), connect()]);
  const players: [string, Socket][] = [["Alice", alice], ["Bob", bob]];

  for (const [name, s] of players) {
    s.on("battle:opponent_submitted", () => console.log(`👀 [${name} sees] Opponent submitted`));
    s.on("battle:progress", (p) =>
      console.log(`📊 [${name} sees] ${p.playerId === s.id ? "Me" : "Opponent"}: ${p.passed}/${p.total} ${p.verdict}`)
    );
    s.on("battle:error", (e) => console.log(`⚠️  [${name}] ${e.message}`));
  }

  const started = new Promise<any>((r) => alice.once("battle:start", r));
  const ended = new Promise<any>((r) => alice.once("battle:end", r));

  alice.emit("queue:join", { name: "Alice" });
  bob.emit("queue:join", { name: "Bob" });

  const battle = await started;
  console.log(`⚔️  Battle started: "${battle.problem.title}" (room ${battle.roomId.slice(0, 8)})\n`);

  alice.emit("battle:submit", { roomId: battle.roomId, language: "python", code: "print('nope')" });
  await wait(2000);
  bob.emit("battle:submit", {
    roomId: battle.roomId,
    language: "python",
    code: SOLUTIONS[battle.problem.id],
  });

  const end = await ended;
  const winner = end.winnerId === bob.id ? "Bob" : end.winnerId === alice.id ? "Alice" : "nobody";
  console.log(`\n🏆 Winner: ${winner} (${end.reason})`);

  alice.close();
  bob.close();
  process.exit(0);
}

main();
