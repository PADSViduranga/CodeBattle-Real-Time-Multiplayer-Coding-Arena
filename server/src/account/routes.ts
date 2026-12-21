import { Router } from "express";
import bcrypt from "bcryptjs";
import { createHash, randomBytes } from "crypto";
import { and, eq } from "drizzle-orm";
import { db } from "../db";
import { matches, users } from "../db/schema";
import { requireAuth } from "../auth/routes";
import { signToken, type AuthUser } from "../auth/jwt";
import { hit } from "../lib/rateLimit";
import { sendEmailChangeEmail } from "./email";

const USERNAME_RE = /^[a-zA-Z0-9_]{3,20}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const DAY_MS = 24 * 60 * 60 * 1000;
const USERNAME_COOLDOWN_MS = 30 * DAY_MS;
const INVALID_LINK = "This link is invalid or has expired. Please ask for a new one in Settings.";

function field(body: unknown, key: string): string {
  const value = (body as Record<string, unknown> | undefined)?.[key];
  return typeof value === "string" ? value : "";
}
const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");
const isUniqueViolation = (err: unknown) => {
  const e = err as { code?: string; cause?: { code?: string } };
  return (e?.code ?? e?.cause?.code) === "23505";
};

type PasswordCheck = { ok: true; user: typeof users.$inferSelect } | { ok: false; status: number; error: string };

// Checks the account password, with a limit on wrong guesses
async function verifyPassword(userId: string, password: string): Promise<PasswordCheck> {
  const [user] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
  if (!user || user.deletedAt) return { ok: false, status: 404, error: "Account not found" };
  const { count } = await hit(`pwcheck:${userId}`, 15 * 60_000);
  if (count > 10) return { ok: false, status: 429, error: "Too many attempts. Try again in 15 minutes." };
  if (!(await bcrypt.compare(password, user.passwordHash))) return { ok: false, status: 400, error: "Your current password is wrong" };
  return { ok: true, user };
}

export const accountRouter = Router();

// Public: the link in the email may be opened on any device
accountRouter.post("/confirm-email", async (req, res) => {
  const token = field(req.body, "token");
  if (!/^[a-f0-9]{64}$/.test(token)) {
    res.status(400).json({ error: INVALID_LINK });
    return;
  }
  const tokenHash = hashToken(token);
  const [user] = await db.select().from(users).where(eq(users.emailChangeTokenHash, tokenHash)).limit(1);
  if (!user || user.deletedAt || !user.pendingEmail || !user.emailChangeExpiresAt || user.emailChangeExpiresAt.getTime() < Date.now()) {
    res.status(400).json({ error: INVALID_LINK });
    return;
  }
  try {
    const [updated] = await db
      .update(users)
      .set({ email: user.pendingEmail, emailVerified: true, pendingEmail: null, emailChangeTokenHash: null, emailChangeExpiresAt: null })
      .where(and(eq(users.id, user.id), eq(users.emailChangeTokenHash, tokenHash)))
      .returning({ email: users.email });
    if (!updated) {
      res.status(400).json({ error: INVALID_LINK });
      return;
    }
    res.json({ message: `Your email is now ${updated.email}` });
  } catch (err) {
    if (isUniqueViolation(err)) {
      res.status(409).json({ error: "That email is already used by another account" });
      return;
    }
    throw err;
  }
});

// Everything below needs a login
accountRouter.use(requireAuth);

accountRouter.post("/password", async (req, res) => {
  const me = res.locals.user as AuthUser;
  const newPassword = field(req.body, "newPassword");
  if (newPassword.length < 8 || newPassword.length > 72) {
    res.status(400).json({ error: "New password must be 8 to 72 characters" });
    return;
  }
  const check = await verifyPassword(me.id, field(req.body, "currentPassword"));
  if (!check.ok) {
    res.status(check.status).json({ error: check.error });
    return;
  }
  await db
    .update(users)
    .set({ passwordHash: await bcrypt.hash(newPassword, 10), resetTokenHash: null, resetExpiresAt: null })
    .where(eq(users.id, me.id));
  res.json({ message: "Password changed" });
});

accountRouter.post("/username", async (req, res) => {
  const me = res.locals.user as AuthUser;
  const username = field(req.body, "username").trim();
  if (!USERNAME_RE.test(username)) {
    res.status(400).json({ error: "Username must be 3-20 characters: letters, numbers or _" });
    return;
  }
  const [current] = await db.select().from(users).where(eq(users.id, me.id)).limit(1);
  if (!current || current.deletedAt) {
    res.status(404).json({ error: "Account not found" });
    return;
  }
  if (current.username === username) {
    res.status(400).json({ error: "That's already your username" });
    return;
  }
  if (current.usernameChangedAt) {
    const nextAllowed = current.usernameChangedAt.getTime() + USERNAME_COOLDOWN_MS;
    if (Date.now() < nextAllowed) {
      res.status(400).json({
        error: `You can change your username again on ${new Date(nextAllowed).toDateString()}`,
        code: "USERNAME_COOLDOWN",
      });
      return;
    }
  }
  try {
    await db.transaction(async (tx) => {
      await tx.update(users).set({ username, usernameChangedAt: new Date() }).where(eq(users.id, me.id));
      // Keep everyone's match history showing the new name
      await tx.update(matches).set({ player1Name: username }).where(eq(matches.player1Id, me.id));
      await tx.update(matches).set({ player2Name: username }).where(eq(matches.player2Id, me.id));
      await tx.update(matches).set({ winnerName: username }).where(eq(matches.winnerId, me.id));
    });
  } catch (err) {
    if (isUniqueViolation(err)) {
      res.status(409).json({ error: "Username is already taken" });
      return;
    }
    throw err;
  }
  // The login token contains the username, so hand out a fresh one
  res.json({
    message: `You're now ${username}`,
    token: signToken({ id: me.id, username }),
    user: { id: me.id, username, rating: current.rating },
  });
});

accountRouter.post("/email", async (req, res) => {
  const me = res.locals.user as AuthUser;
  const email = field(req.body, "email").trim().toLowerCase();
  if (!EMAIL_RE.test(email)) {
    res.status(400).json({ error: "Please enter a valid email address" });
    return;
  }
  const check = await verifyPassword(me.id, field(req.body, "password"));
  if (!check.ok) {
    res.status(check.status).json({ error: check.error });
    return;
  }
  if (check.user.email === email) {
    res.status(400).json({ error: "That's already your email" });
    return;
  }
  const [taken] = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
  if (taken) {
    res.status(409).json({ error: "That email is already used by another account" });
    return;
  }
  const { count } = await hit(`emailchange:${me.id}`, 60 * 60_000);
  if (count > 5) {
    res.status(429).json({ error: "Too many email changes. Try again in an hour." });
    return;
  }

  const token = randomBytes(32).toString("hex");
  await db
    .update(users)
    .set({ pendingEmail: email, emailChangeTokenHash: hashToken(token), emailChangeExpiresAt: new Date(Date.now() + DAY_MS) })
    .where(eq(users.id, me.id));
  try {
    await sendEmailChangeEmail(email, check.user.username, token);
  } catch (err) {
    console.error("Failed to send email-change email:", err);
    res.status(502).json({ error: "We couldn't send the confirmation email. Please try again." });
    return;
  }
  res.json({ message: `We sent a link to ${email}. Your email changes when you click it.` });
});

accountRouter.post("/delete", async (req, res) => {
  const me = res.locals.user as AuthUser;
  if (field(req.body, "confirm") !== "DELETE") {
    res.status(400).json({ error: "Type DELETE to confirm" });
    return;
  }
  const check = await verifyPassword(me.id, field(req.body, "password"));
  if (!check.ok) {
    res.status(check.status).json({ error: check.error });
    return;
  }

  // Anonymise: nobody can log in again, and opponents' histories stay intact
  const anonymous = `deleted_${me.id.slice(0, 8)}`;
  const unusablePassword = await bcrypt.hash(randomBytes(32).toString("hex"), 10);
  await db.transaction(async (tx) => {
    await tx.update(matches).set({ player1Name: "deleted player" }).where(eq(matches.player1Id, me.id));
    await tx.update(matches).set({ player2Name: "deleted player" }).where(eq(matches.player2Id, me.id));
    await tx.update(matches).set({ winnerName: "deleted player" }).where(eq(matches.winnerId, me.id));
    await tx
      .update(users)
      .set({
        username: anonymous,
        email: null,
        pendingEmail: null,
        passwordHash: unusablePassword,
        emailVerified: false,
        verifyTokenHash: null,
        verifyExpiresAt: null,
        resetTokenHash: null,
        resetExpiresAt: null,
        emailChangeTokenHash: null,
        emailChangeExpiresAt: null,
        deletedAt: new Date(),
      })
      .where(eq(users.id, me.id));
  });
  res.json({ message: "Your account has been deleted." });
});
