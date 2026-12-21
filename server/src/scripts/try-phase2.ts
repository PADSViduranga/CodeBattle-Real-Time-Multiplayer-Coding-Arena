import { randomUUID } from "crypto";
import bcrypt from "bcryptjs";
import { db } from "../db";
import { matches, users } from "../db/schema";

const SERVER = "http://localhost:4000";
const MAILPIT = "http://localhost:8025/api/v1";
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const ok = (pass: boolean, label: string, detail = "") =>
  console.log(`${pass ? "✅" : "❌"} ${label}${detail ? ` (${detail})` : ""}`);

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Json = any;
async function call(method: string, path: string, body?: unknown, token?: string) {
  const res = await fetch(`${SERVER}/api${path}`, {
    method,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = (await res.json().catch(() => ({}))) as Json;
  return { status: res.status, data };
}
const login = (identifier: string, password: string) => call("POST", "/auth/login", { identifier, password });

async function tokenFromMail(to: string): Promise<string | null> {
  for (let i = 0; i < 10; i++) {
    const list = (await (await fetch(`${MAILPIT}/messages?limit=50`)).json()) as Json;
    const msg = list.messages.find((m: Json) => m.To.some((t: Json) => t.Address === to));
    if (msg) {
      const full = (await (await fetch(`${MAILPIT}/message/${msg.ID}`)).json()) as Json;
      const match = `${full.HTML} ${full.Text}`.match(/token=([a-f0-9]{64})/);
      if (match) return match[1];
    }
    await wait(500);
  }
  return null;
}

async function makeUser(username: string, password: string, rating: number) {
  const [u] = await db.insert(users).values({
    username, email: `${username}@example.test`, passwordHash: await bcrypt.hash(password, 10), emailVerified: true, rating,
  }).returning({ id: users.id });
  return u.id;
}

async function main() {
  const id = Date.now().toString().slice(-6);
  const aName = `pa_${id}`;
  const bName = `pb_${id}`;
  let aPass = "player-a-pass-1";
  const aId = await makeUser(aName, aPass, 1216);
  const bId = await makeUser(bName, "player-b-pass-1", 1184);

  // Two finished matches: A wins a quick duel (Python), then a marathon draw
  await db.insert(matches).values([
    { id: randomUUID(), problemId: "fibonacci", player1Id: aId, player2Id: bId, player1Name: aName, player2Name: bName,
      winnerId: aId, winnerName: aName, endReason: "solved", mode: "quick", player1Score: 90, player2Score: 0,
      player1RatingChange: 16, player2RatingChange: -16, player1Language: "python", player2Language: "java",
      startedAt: new Date(Date.now() - 700_000), endedAt: new Date(Date.now() - 600_000) },
    { id: randomUUID(), problemId: "factorial", player1Id: bId, player2Id: aId, player1Name: bName, player2Name: aName,
      winnerId: null, winnerName: null, endReason: "rounds", mode: "marathon", player1Score: 150, player2Score: 150,
      player1RatingChange: 0, player2RatingChange: 0, player1Language: "java", player2Language: "python",
      startedAt: new Date(Date.now() - 400_000), endedAt: new Date(Date.now() - 300_000) },
  ]);

  let token = String((await login(aName, aPass)).data.token);

  // ---------- Profiles ----------
  const mine = await call("GET", "/profile/me", undefined, token);
  const p = mine.data.profile;
  ok(mine.status === 200 && p.stats.games === 2 && p.stats.wins === 1 && p.stats.draws === 1,
    "My profile counts games, wins and draws", `${p?.stats?.games} games, ${p?.stats?.wins}W ${p?.stats?.draws}D`);
  ok(p?.stats?.favouriteLanguage === "python", "Favourite language is detected", p?.stats?.favouriteLanguage);
  const hist = p?.ratingHistory ?? [];
  ok(hist[0]?.rating === 1200 && hist[hist.length - 1]?.rating === 1216, "Rating history is rebuilt correctly",
    hist.map((h: Json) => h.rating).join(" → "));
  ok(typeof p?.rank === "number", "Rank is shown", `#${p?.rank}`);

  const pub = await call("GET", `/users/${bName}`);
  ok(pub.status === 200 && !JSON.stringify(pub.data).includes("@example.test"), "Public profile works and hides the email");
  ok(pub.data.profile?.recent?.[0]?.opponent === aName && pub.data.profile?.recent?.[0]?.opponentIsUser === true,
    "Opponent names link to their profiles");
  ok((await call("GET", `/users/nobody_${id}`)).status === 404, "Unknown player gives 404");

  // ---------- Password ----------
  const wrong = await call("POST", "/account/password", { currentPassword: "not-it-123", newPassword: "player-a-pass-2" }, token);
  ok(wrong.status === 400, "Password change needs the right current password", wrong.data.error);
  const changed = await call("POST", "/account/password", { currentPassword: aPass, newPassword: "player-a-pass-2" }, token);
  ok(changed.status === 200, "Password changed", changed.data.message);
  ok((await login(aName, aPass)).status === 401 && (await login(aName, "player-a-pass-2")).status === 200,
    "Old password stops working, new one works");
  aPass = "player-a-pass-2";

  // ---------- Username ----------
  const newName = `pc_${id}`;
  const renamed = await call("POST", "/account/username", { username: newName }, token);
  ok(renamed.status === 200 && Boolean(renamed.data.token), "Username changed", renamed.data.message);
  token = String(renamed.data.token);
  const me = await call("GET", "/auth/me", undefined, token);
  ok(me.data.user?.username === newName, "New login token carries the new name");
  ok((await call("GET", `/users/${bName}`)).data.profile?.recent?.[0]?.opponent === newName,
    "Opponents' history shows the new name");
  const again = await call("POST", "/account/username", { username: `pd_${id}` }, token);
  ok(again.status === 400 && again.data.code === "USERNAME_COOLDOWN", "Second change within 30 days is refused", again.data.error);

  // ---------- Email ----------
  const newEmail = `pnew_${id}@example.test`;
  const asked = await call("POST", "/account/email", { email: newEmail, password: aPass }, token);
  ok(asked.status === 200, "Email change asks for confirmation", asked.data.message);
  const mailToken = await tokenFromMail(newEmail);
  ok(Boolean(mailToken), "Confirmation email sent to the NEW address");
  const confirmed = await call("POST", "/account/confirm-email", { token: mailToken });
  ok(confirmed.status === 200, "Email change confirmed", confirmed.data.message);
  ok((await login(newEmail, aPass)).status === 200, "Can log in with the new email");
  ok((await call("POST", "/account/confirm-email", { token: mailToken })).status === 400, "Confirmation link can't be reused");

  // ---------- Delete ----------
  const noConfirm = await call("POST", "/account/delete", { password: aPass, confirm: "delete" }, token);
  ok(noConfirm.status === 400, "Delete needs DELETE typed exactly", noConfirm.data.error);
  const deleted = await call("POST", "/account/delete", { password: aPass, confirm: "DELETE" }, token);
  ok(deleted.status === 200, "Account deleted", deleted.data.message);
  ok((await login(newName, aPass)).status === 401 && (await login(newEmail, aPass)).status === 401,
    "Deleted account can't log in by name or email");
  ok((await call("GET", "/auth/me", undefined, token)).status === 401, "Deleted account's saved login stops working");
  const bAfter = (await call("GET", `/users/${bName}`)).data.profile?.recent?.[0];
  ok(bAfter?.opponent === "deleted player" && bAfter?.opponentIsUser === false,
    "Opponent's history shows 'deleted player'", bAfter?.opponent);
  ok((await call("GET", `/users/${newName}`)).status === 404, "Deleted player has no public profile");

  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
