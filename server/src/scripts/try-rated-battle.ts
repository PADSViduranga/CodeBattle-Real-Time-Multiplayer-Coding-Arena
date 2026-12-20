import { io, type Socket } from "socket.io-client";

const URL = "http://localhost:4000";

const SOLUTIONS: Record<string, string> = {
  "sum-two": "a, b = map(int, input().split())\nprint(a + b)",
  "reverse-string": "print(input()[::-1])",
  "count-vowels": "s = input()\nprint(sum(1 for c in s.lower() if c in 'aeiou'))",
};

interface Account {
  token: string;
  user: { username: string; rating: number };
}

// Sign up, or log in if the account already exists
async function account(username: string): Promise<Account> {
  const init = {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, password: "testpass123" }),
  };
  let res = await fetch(`${URL}/api/auth/register`, init);
  if (res.status === 409) res = await fetch(`${URL}/api/auth/login`, init);
  const data = await res.json();
  if (!res.ok) throw new Error(data.error);
  return data;
}

const connect = (token: string) =>
  new Promise<Socket>((resolve, reject) => {
    const s = io(URL, { auth: { token } });
    s.on("connect", () => resolve(s));
    s.on("connect_error", reject);
  });

async function main() {
  const alice = await account("test_alice");
  const bob = await account("test_bob");
  console.log(`Before: test_alice ${alice.user.rating} | test_bob ${bob.user.rating}`);

  const [a, b] = await Promise.all([connect(alice.token), connect(bob.token)]);
  const started = new Promise<any>((r) => a.once("battle:start", r));
  const ended = new Promise<any>((r) => a.once("battle:end", r));

  a.emit("queue:join", {});
  b.emit("queue:join", {});

  const battle = await started;
  console.log(`⚔️  "${battle.problem.title}" — test_bob will solve it`);
  b.emit("battle:submit", { roomId: battle.roomId, language: "python", code: SOLUTIONS[battle.problem.id] });

  const end = await ended;
  console.log(`🏆 Rating changes: test_alice ${end.ratingChanges[a.id!]} | test_bob +${end.ratingChanges[b.id!]}`);

  const board = await (await fetch(`${URL}/api/leaderboard`)).json();
  console.log("\n📊 Leaderboard:");
  for (const p of board.leaderboard) {
    console.log(`  #${p.rank} ${p.username.padEnd(12)} ${p.rating}  (${p.wins}W / ${p.gamesPlayed} games)`);
  }

  const history = await (
    await fetch(`${URL}/api/matches/me`, { headers: { Authorization: `Bearer ${bob.token}` } })
  ).json();
  console.log("\n📜 test_bob's latest match:", history.matches[0]);

  a.close();
  b.close();
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
