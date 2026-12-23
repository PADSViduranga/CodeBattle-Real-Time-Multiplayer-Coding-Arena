import { Router, type NextFunction, type Request, type Response } from "express";
import bcrypt from "bcryptjs";
import { createHash, randomBytes } from "crypto";
import { eq } from "drizzle-orm";
import { db } from "../db";
import { users } from "../db/schema";
import { redis } from "../lib/redis";
import { sendVerificationEmail } from "../lib/mailer";
import { signToken, verifyToken, type AuthUser } from "./jwt";
import { bannedBody } from "./guards";
import { levelInfo, tierOf } from "../progress/progress";

const USERNAME_RE = /^[a-zA-Z0-9_]{3,20}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const VERIFY_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

function field(body: unknown, key: string): string {
  const value = (body as Record<string, unknown> | undefined)?.[key];
  return typeof value === "string" ? value : "";
}

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

// Postgres error code + constraint name, whether or not Drizzle wraps the error
function pgError(err: unknown) {
  const e = err as { code?: string; constraint?: string; cause?: { code?: string; constraint?: string } };
  return { code: e?.code ?? e?.cause?.code, constraint: e?.constraint ?? e?.cause?.constraint ?? "" };
}

const publicUser = (u: { id: string; username: string; rating: number; role?: string }) => ({
  id: u.id,
  username: u.username,
  rating: u.rating,
  role: u.role ?? "player",
});

// Create a fresh one-time token, store only its hash, and email the link
async function issueVerification(userId: string, username: string, email: string) {
  const token = randomBytes(32).toString("hex");
  await db
    .update(users)
    .set({ verifyTokenHash: hashToken(token), verifyExpiresAt: new Date(Date.now() + VERIFY_TTL_MS) })
    .where(eq(users.id, userId));
  await sendVerificationEmail(email, username, token);
}

export function requireAuth(req: Request, res: Response, next: NextFunction) {
  const header = req.headers.authorization ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  const user = token ? verifyToken(token) : null;
  if (!user) {
    res.status(401).json({ error: "Not logged in" });
    return;
  }
  res.locals.user = user;
  next();
}

export const authRouter = Router();

authRouter.post("/register", async (req, res) => {
  const username = field(req.body, "username").trim();
  const email = field(req.body, "email").trim().toLowerCase();
  const password = field(req.body, "password");

  if (!USERNAME_RE.test(username)) {
    res.status(400).json({ error: "Username must be 3-20 characters: letters, numbers or _" });
    return;
  }
  if (!EMAIL_RE.test(email) || email.length > 254) {
    res.status(400).json({ error: "Please enter a valid email address" });
    return;
  }
  if (password.length < 8 || password.length > 72) {
    res.status(400).json({ error: "Password must be 8-72 characters" });
    return;
  }

  const passwordHash = await bcrypt.hash(password, 12);

  let created: { id: string; username: string };
  try {
    [created] = await db
      .insert(users)
      .values({ username, email, passwordHash })
      .returning({ id: users.id, username: users.username });
  } catch (err) {
    const { code, constraint } = pgError(err);
    if (code === "23505") {
      res.status(409).json({
        error: constraint.includes("email") ? "An account with this email already exists" : "Username is already taken",
      });
      return;
    }
    throw err;
  }

  try {
    await issueVerification(created.id, created.username, email);
  } catch (err) {
    console.error("Failed to send verification email:", err);
    res.status(201).json({
      message: "Account created, but we couldn't send the email. Try 'Resend email'.",
      email,
      emailSent: false,
    });
    return;
  }

  res.status(201).json({ message: "Account created! Check your email to confirm it.", email, emailSent: true });
});

authRouter.post("/login", async (req, res) => {
  // "identifier" can be a username or an email ("username" kept for older clients)
  const identifier = (field(req.body, "identifier") || field(req.body, "username")).trim();
  const password = field(req.body, "password");

  const where = identifier.includes("@")
    ? eq(users.email, identifier.toLowerCase())
    : eq(users.username, identifier);
  const [user] = identifier ? await db.select().from(users).where(where).limit(1) : [];
  const valid = user ? await bcrypt.compare(password, user.passwordHash) : false;

  if (!user || !valid) {
    // Same message for both cases so attackers can't discover which accounts exist
    res.status(401).json({ error: "Wrong username/email or password" });
    return;
  }

  if (!user.emailVerified) {
    res.status(403).json({
      error: "Please confirm your email before logging in.",
      code: "EMAIL_NOT_VERIFIED",
      email: user.email,
    });
    return;
  }

  if (user.bannedAt) {
    res.status(403).json(bannedBody(user.banReason));
    return;
  }

  res.json({ token: signToken(user), user: publicUser(user) });
});

authRouter.post("/verify-email", async (req, res) => {
  const token = field(req.body, "token").trim();
  if (!/^[a-f0-9]{64}$/.test(token)) {
    res.status(400).json({ error: "This link is invalid or has expired.", code: "TOKEN_INVALID" });
    return;
  }

  const [user] = await db.select().from(users).where(eq(users.verifyTokenHash, hashToken(token))).limit(1);
  if (!user || !user.verifyExpiresAt || user.verifyExpiresAt.getTime() < Date.now()) {
    res.status(400).json({ error: "This link is invalid or has expired.", code: "TOKEN_INVALID" });
    return;
  }

  await db
    .update(users)
    .set({ emailVerified: true, verifyTokenHash: null, verifyExpiresAt: null })
    .where(eq(users.id, user.id));

  // Clicking the link also logs you in
  res.json({ token: signToken(user), user: publicUser(user) });
});

authRouter.post("/resend-verification", async (req, res) => {
  const email = field(req.body, "email").trim().toLowerCase();
  const generic = { message: "If that email still needs confirming, a new link is on its way." };

  if (!EMAIL_RE.test(email)) {
    res.status(400).json({ error: "Please enter a valid email address" });
    return;
  }

  // One resend per email per minute
  const allowed = await redis.set(`resend:${email}`, "1", "EX", 60, "NX");
  if (!allowed) {
    res.status(429).json({ error: "Please wait a minute before asking for another email." });
    return;
  }

  const [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);
  if (user && !user.emailVerified && user.email) {
    try {
      await issueVerification(user.id, user.username, user.email);
    } catch (err) {
      console.error("Failed to resend verification email:", err);
    }
  }
  res.json(generic);
});

authRouter.get("/me", requireAuth, async (_req, res) => {
  const authUser = res.locals.user as AuthUser;
  const [user] = await db
    .select({ id: users.id, username: users.username, email: users.email, rating: users.rating, xp: users.xp, winStreak: users.winStreak, createdAt: users.createdAt, role: users.role, pendingEmail: users.pendingEmail, usernameChangedAt: users.usernameChangedAt })
    .from(users)
    .where(eq(users.id, authUser.id))
    .limit(1);

  if (!user) {
    res.status(404).json({ error: "User not found" });
    return;
  }
  res.json({ user: { ...user, level: levelInfo(user.xp), tier: tierOf(user.rating) } });
});
