import { io, type Socket } from "socket.io-client";
import bcrypt from "bcryptjs";
import { randomUUID } from "crypto";
import { eq } from "drizzle-orm";
import { db } from "../db";
import { matches, users } from "../db/schema";
import { getRandomProblems } from "../db/problemsRepo";

const SERVER = "http://localhost:4000";
const PASS = "phase-three-123";
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const ok = (pass: boolean, label: string, detail = "") =>
  console.log(`${pass ? "✅" : "❌"} ${label}${detail ? ` (${detail})` : ""}`);

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Json = any;
async function call(method: string, path: string, body?: unknown, token?: string) {
  const res = await fetch(`${SERVER}/api${path}`, {
    method,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, data: (await res.json().catch(() => ({}))) as Json };
}
const login = (identifier: string) => call("POST", "/auth/login", { identifier, password: PASS });
const connect = (token?: string) =>
  new Promise<Socket>((resolve, reject) => {
    const s = io(SERVER, { transports: ["websocket"], auth: token ? { token } : {}, reconnection: false });
    s.once("connect", () => resolve(s));
    s.once("connect_error", reject);
  });
const next = (s: Socket, event: string, ms = 10_000) =>
  Promise.race([new Promise<Json>((r) => s.once(event, r)), wait(ms).then(() => null)]);

async function makeUser(username: string, opts: { admin?: boolean; verified?: boolean } = {}) {
  const [u] = await db.insert(users).values({
    username, email: `${username}@example.test`, passwordHash: await bcrypt.hash(PASS, 10),
    emailVerified: opts.verified ?? true, role: opts.admin ? "admin" : "player",
  }).returning({ id: users.id });
  return u.id;
}

async function main() {
  const id = Date.now().toString().slice(-6);
  const adminName = `ad_${id}`;
  const playerName = `pl_${id}`;
  const adminId = await makeUser(adminName, { admin: true });
  const playerId = await makeUser(playerName);
  const adminToken = String((await login(adminName)).data.token);
  const playerToken = String((await login(playerName)).data.token);

  // ---------- Dashboard ----------
  ok((await call("GET", "/admin/dashboard", undefined, playerToken)).status === 403, "Players can't open the admin dashboard");
  const dash = await call("GET", "/admin/dashboard", undefined, adminToken);
  ok(dash.status === 200 && typeof dash.data.counts?.players === "number", "Admin dashboard loads",
    `${dash.data.counts?.players} players, ${dash.data.online} online, ${dash.data.live} live`);

  // ---------- Users ----------
  const found = await call("GET", `/admin/users?q=${playerName}`, undefined, adminToken);
  ok(found.data.users?.length === 1 && found.data.users[0].username === playerName, "User search finds the player");

  const liveSocket = await connect(playerToken);
  const kicked = next(liveSocket, "disconnect", 5000);
  const ban = await call("POST", `/admin/users/${playerId}/ban`, { reason: "admin test" }, adminToken);
  ok(ban.status === 200 && Boolean(ban.data.user?.bannedAt), "Admin can ban a player", ban.data.message);
  ok(Boolean(await kicked), "Banned player is kicked out of the game straight away");
  ok((await login(playerName)).status === 403, "Banned player can't log in");
  const unban = await call("POST", `/admin/users/${playerId}/unban`, {}, adminToken);
  ok(unban.status === 200 && (await login(playerName)).status === 200, "Unban lets them back in");

  const selfBan = await call("POST", `/admin/users/${adminId}/ban`, {}, adminToken);
  ok(selfBan.status === 400, "Admins can't ban themselves", selfBan.data.error);
  const selfDemote = await call("POST", `/admin/users/${adminId}/remove-admin`, {}, adminToken);
  ok(selfDemote.status === 400, "Admins can't remove their own admin role", selfDemote.data.error);

  await db.update(users).set({ rating: 1337 }).where(eq(users.id, playerId));
  const reset = await call("POST", `/admin/users/${playerId}/reset-rating`, {}, adminToken);
  ok(reset.data.user?.rating === 1200, "Reset rating puts it back to 1200");

  const uvName = `uv_${id}`;
  const uvId = await makeUser(uvName, { verified: false });
  ok((await login(uvName)).status === 403, "Unconfirmed account is blocked");
  await call("POST", `/admin/users/${uvId}/verify-email`, {}, adminToken);
  ok((await login(uvName)).status === 200, "Admin can confirm an email by hand");

  await call("POST", `/admin/users/${playerId}/make-admin`, {}, adminToken);
  ok((await call("GET", "/admin/ping", undefined, playerToken)).status === 200, "Make admin gives admin access");
  await call("POST", `/admin/users/${playerId}/remove-admin`, {}, adminToken);
  ok((await call("GET", "/admin/ping", undefined, playerToken)).status === 403, "Remove admin takes it away");

  // ---------- Problems ----------
  const pid = `t-${id}`;
  const bad = await call("POST", "/admin/problems",
    { id: pid, title: "Broken", difficulty: "easy", description: "No tests here at all.", examples: [], tests: [] }, adminToken);
  ok(bad.status === 400, "Problems without tests are refused", bad.data.error);

  const created = await call("POST", "/admin/problems", {
    id: pid, title: "Double It", difficulty: "easy", description: "Read an integer n and print n * 2.",
    examples: [{ input: "4", expectedOutput: "8" }],
    tests: [{ input: "4", expectedOutput: "8" }, { input: "-3", expectedOutput: "-6" }, { input: "0", expectedOutput: "0" }],
  }, adminToken);
  ok(created.status === 201 && created.data.problem?.hidden === true, "Admin can create a problem (starts hidden)", created.data.message);
  const tests = created.data.problem?.tests;

  const good = await call("POST", "/admin/problems/check", { language: "python", code: "print(int(input()) * 2)", tests }, adminToken);
  ok(good.data.result?.verdict === "passed", "Test the tests: a right solution passes", `${good.data.result?.passed}/${good.data.result?.total}`);
  const wrong = await call("POST", "/admin/problems/check", { language: "python", code: "print(int(input()) + 2)", tests }, adminToken);
  ok(wrong.data.result?.verdict === "wrong_answer", "Test the tests: a wrong solution is caught", wrong.data.result?.verdict);

  ok(!(await getRandomProblems(100_000)).some((p) => p.id === pid), "Hidden problems never appear in battles");
  await call("POST", `/admin/problems/${pid}/hide`, { hidden: false }, adminToken);
  ok((await getRandomProblems(100_000)).some((p) => p.id === pid), "Shown problems can appear in battles");
  await call("POST", `/admin/problems/${pid}/hide`, { hidden: true }, adminToken);

  const edited = await call("PUT", `/admin/problems/${pid}`, { ...created.data.problem, title: "Double It!" }, adminToken);
  ok(edited.data.problem?.title === "Double It!", "Admin can edit a problem");
  // Record one match on "fibonacci" so this check also works on an empty database
  await db.insert(matches).values({
    id: randomUUID(), problemId: "fibonacci", player1Name: "a", player2Name: "b",
    endReason: "solved", mode: "quick", startedAt: new Date(),
  });
  const playedDelete = await call("DELETE", "/admin/problems/fibonacci", undefined, adminToken);
  ok(playedDelete.status === 409, "Played problems can't be deleted", playedDelete.data.error);
  ok((await call("DELETE", `/admin/problems/${pid}`, undefined, adminToken)).status === 200, "Unplayed problem can be deleted");

  // ---------- Live battles ----------
  const a = await connect(adminToken);
  const b = await connect(playerToken);
  const started = next(a, "battle:start");
  a.emit("queue:join", { mode: "quick" });
  b.emit("queue:join", { mode: "quick" });
  const battle = await started;
  const roomId: string = battle?.roomId ?? "";

  const liveList = await call("GET", "/admin/live", undefined, adminToken);
  ok(liveList.data.battles?.some((x: Json) => x.roomId === roomId), "Live battles list shows the running battle");

  const ended = next(b, "battle:end");
  const force = await call("POST", `/admin/live/${roomId}/end`, {}, adminToken);
  const end = await ended;
  ok(force.status === 200 && end?.reason === "admin", "Force end stops the battle for both players", end?.reason);

  await wait(500);
  const [row] = await db.select().from(matches).where(eq(matches.id, roomId));
  ok(Boolean(row) && row.player1RatingChange === null && row.player2RatingChange === null,
    "Force-ended battle is a draw with no rating change");
  const recent = await call("GET", "/admin/matches", undefined, adminToken);
  ok(recent.data.matches?.some((m: Json) => m.id === roomId), "Recent matches list includes it");

  const log = (await call("GET", "/admin/dashboard", undefined, adminToken)).data.log ?? [];
  ok(log.some((e: Json) => e.action === "force-end") && log.some((e: Json) => e.action === "ban"), "Admin actions are logged");

  a.disconnect();
  b.disconnect();
  liveSocket.disconnect();
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
