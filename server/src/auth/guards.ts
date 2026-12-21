import type { NextFunction, Request, Response } from "express";
import { eq } from "drizzle-orm";
import { db } from "../db";
import { users } from "../db/schema";
import { verifyToken } from "./jwt";

export async function loadAccount(userId: string) {
  const [row] = await db
    .select({ id: users.id, username: users.username, role: users.role, bannedAt: users.bannedAt, banReason: users.banReason, deletedAt: users.deletedAt })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  return row ?? null;
}

export const bannedBody = (reason: string | null) => ({
  error: reason ? `This account has been banned: ${reason}` : "This account has been banned.",
  code: "BANNED",
});

const tokenUser = (req: Request) => {
  const header = req.headers.authorization ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  return token ? verifyToken(token) : null;
};

// Runs before every /api route: a banned user's saved login stops working at once.
// Public auth pages (login, sign-up, reset…) are skipped so a shared device still works.
export async function blockBanned(req: Request, res: Response, next: NextFunction) {
  if (req.path.startsWith("/auth/") && req.path !== "/auth/me") return next();
  const user = tokenUser(req);
  if (!user) return next();
  const account = await loadAccount(user.id);
  if (account?.deletedAt) {
    res.status(401).json({ error: "This account was deleted.", code: "ACCOUNT_DELETED" });
    return;
  }
  if (account?.bannedAt) {
    res.status(403).json(bannedBody(account.banReason));
    return;
  }
  next();
}

export async function requireAdmin(req: Request, res: Response, next: NextFunction) {
  const user = tokenUser(req);
  if (!user) {
    res.status(401).json({ error: "Not logged in" });
    return;
  }
  const account = await loadAccount(user.id);
  if (account?.bannedAt) {
    res.status(403).json(bannedBody(account.banReason));
    return;
  }
  if (!account || account.deletedAt || account.role !== "admin") {
    res.status(403).json({ error: "Admins only", code: "NOT_ADMIN" });
    return;
  }
  res.locals.user = { id: account.id, username: account.username };
  next();
}
