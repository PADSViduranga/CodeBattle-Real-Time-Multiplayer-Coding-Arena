import { Router } from "express";
import bcrypt from "bcryptjs";
import { createHash, randomBytes } from "crypto";
import { and, eq } from "drizzle-orm";
import { db } from "../db";
import { users } from "../db/schema";
import { redis } from "../lib/redis";
import { sendPasswordResetEmail } from "../lib/mailer";
import { signToken } from "./jwt";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const RESET_TTL_MS = 60 * 60 * 1000; // 1 hour
const GENERIC = "If an account with that email exists, we've sent a password reset link.";
const INVALID = "This reset link is invalid or has expired. Please request a new one.";

function field(body: unknown, key: string): string {
  const value = (body as Record<string, unknown> | undefined)?.[key];
  return typeof value === "string" ? value : "";
}

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export const passwordResetRouter = Router();

// Always the same answer, so this can't be used to find out which emails have accounts
passwordResetRouter.post("/forgot-password", async (req, res) => {
  const email = field(req.body, "email").trim().toLowerCase();
  if (!EMAIL_RE.test(email)) {
    res.status(400).json({ error: "Please enter a valid email address" });
    return;
  }

  // At most one reset email per address per minute
  const first = await redis.set(`reset:${email}`, "1", "EX", 60, "NX");
  if (first) {
    const [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);
    if (user) {
      const token = randomBytes(32).toString("hex");
      await db
        .update(users)
        .set({ resetTokenHash: hashToken(token), resetExpiresAt: new Date(Date.now() + RESET_TTL_MS) })
        .where(eq(users.id, user.id));
      try {
        await sendPasswordResetEmail(email, user.username, token);
      } catch (err) {
        console.error("Failed to send reset email:", err);
      }
    }
  }

  res.json({ message: GENERIC });
});

passwordResetRouter.post("/reset-password", async (req, res) => {
  const token = field(req.body, "token");
  const password = field(req.body, "password");

  if (!/^[a-f0-9]{64}$/.test(token)) {
    res.status(400).json({ error: INVALID });
    return;
  }
  if (password.length < 8 || password.length > 72) {
    res.status(400).json({ error: "Password must be 8 to 72 characters" });
    return;
  }

  const tokenHash = hashToken(token);
  const [user] = await db.select().from(users).where(eq(users.resetTokenHash, tokenHash)).limit(1);
  if (!user || !user.resetExpiresAt || user.resetExpiresAt.getTime() < Date.now()) {
    res.status(400).json({ error: INVALID });
    return;
  }

  // Only succeeds if the token is still there, so two clicks at once can't both use it
  const passwordHash = await bcrypt.hash(password, 10);
  const [updated] = await db
    .update(users)
    .set({ passwordHash, resetTokenHash: null, resetExpiresAt: null, emailVerified: true })
    .where(and(eq(users.id, user.id), eq(users.resetTokenHash, tokenHash)))
    .returning();

  if (!updated) {
    res.status(400).json({ error: INVALID });
    return;
  }

  res.json({
    token: signToken(updated),
    user: { id: updated.id, username: updated.username, rating: updated.rating },
  });
});
