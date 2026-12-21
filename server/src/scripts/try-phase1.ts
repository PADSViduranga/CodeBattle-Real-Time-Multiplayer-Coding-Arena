import { io } from "socket.io-client";
import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { db } from "../db";
import { users } from "../db/schema";

const SERVER = "http://localhost:4000";
const ok = (pass: boolean, label: string, detail = "") =>
  console.log(`${pass ? "✅" : "❌"} ${label}${detail ? ` (${detail})` : ""}`);

async function call(method: string, path: string, body?: unknown, token?: string) {
  const res = await fetch(`${SERVER}/api${path}`, {
    method,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  return { status: res.status, data, headers: res.headers };
}
const login = (identifier: string, password: string) => call("POST", "/auth/login", { identifier, password });

// "connected", or the reason the server refused the connection
const trySocket = (token: string) =>
  new Promise<string>((resolve) => {
    const s = io(SERVER, { transports: ["websocket"], auth: { token }, reconnection: false });
    s.once("connect", () => { s.disconnect(); resolve("connected"); });
    s.once("connect_error", (e) => { s.disconnect(); resolve(e.message); });
  });

async function main() {
  const id = Date.now().toString().slice(-6);
  const username = `p1_${id}`;
  const password = "phase-one-123";
  await db.insert(users).values({
    username, email: `${username}@example.test`, passwordHash: await bcrypt.hash(password, 10), emailVerified: true,
  });

  // Roles
  const first = await login(username, password);
  ok(first.status === 200, "Player can log in", `HTTP ${first.status}`);
  const token = String(first.data.token);
  ok((await call("GET", "/admin/ping")).status === 401, "Admin routes refuse visitors who aren't logged in");
  ok((await call("GET", "/admin/ping", undefined, token)).status === 403, "Admin routes refuse normal players");
  await db.update(users).set({ role: "admin" }).where(eq(users.username, username));
  ok((await call("GET", "/admin/ping", undefined, token)).status === 200, "Admin routes accept admins");

  // Bans
  await db.update(users).set({ bannedAt: new Date(), banReason: "testing bans" }).where(eq(users.username, username));
  const bannedLogin = await login(username, password);
  ok(bannedLogin.status === 403 && bannedLogin.data.code === "BANNED", "Banned user can't log in", String(bannedLogin.data.error));
  ok((await call("GET", "/auth/me", undefined, token)).status === 403, "Banned user's saved login stops working");
  ok((await call("GET", "/admin/ping", undefined, token)).status === 403, "Banned admin loses admin access");
  const bannedSocket = await trySocket(token);
  ok(bannedSocket === "Account banned", "Banned user can't connect to battles", bannedSocket);

  await db.update(users).set({ bannedAt: null, banReason: null, role: "player" }).where(eq(users.username, username));
  const again = await login(username, password);
  ok(again.status === 200, "Unbanned user can log in again", `HTTP ${again.status}`);
  ok((await trySocket(String(again.data.token))) === "connected", "Unbanned user can connect again");

  // Login rate limit (per IP + account)
  const target = `nobody_${id}`;
  const probe = await login(target, "wrong-password");
  const limit = Number(probe.headers.get("ratelimit-limit"));
  let last = probe.status;
  for (let i = 1; i < limit; i++) last = (await login(target, "wrong-password")).status;
  const over = await login(target, "wrong-password");
  ok(last === 401 && over.status === 429, "Too many login attempts get blocked", `${limit} tries allowed, then HTTP ${over.status}: ${over.data.error}`);
  ok((await login(username, password)).status === 200, "Other accounts on the same computer still work");

  // Queue spam over WebSocket
  const spam = io(SERVER, { transports: ["websocket"] });
  await new Promise<void>((r) => spam.once("connect", () => r()));
  const slowDown = new Promise<string | null>((resolve) => {
    spam.once("queue:error", (e: { message: string }) => resolve(e.message));
    setTimeout(() => resolve(null), 3000);
  });
  for (let i = 0; i < 25; i++) spam.emit("queue:join", { name: "Spammer", mode: "quick" });
  const msg = await slowDown;
  ok(Boolean(msg?.includes("Slow down")), "Queue spam gets blocked", msg ?? "no error");
  spam.emit("queue:leave");
  spam.disconnect();

  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
