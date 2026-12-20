import { Router, type NextFunction, type Request, type Response } from "express";
import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { db } from "../db";
import { users } from "../db/schema";
import { signToken, verifyToken, type AuthUser } from "./jwt";

const USERNAME_RE = /^[a-zA-Z0-9_]{3,20}$/;

function readCredentials(body: unknown) {
  const b = (body ?? {}) as Record<string, unknown>;
  return {
    username: typeof b.username === "string" ? b.username.trim() : "",
    password: typeof b.password === "string" ? b.password : "",
  };
}

// Postgres error code, whether or not Drizzle wraps the error
function pgCode(err: unknown): string | undefined {
  const e = err as { code?: string; cause?: { code?: string } };
  return e?.code ?? e?.cause?.code;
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
  const { username, password } = readCredentials(req.body);

  if (!USERNAME_RE.test(username)) {
    res.status(400).json({ error: "Username must be 3-20 characters: letters, numbers or _" });
    return;
  }
  if (password.length < 8 || password.length > 72) {
    res.status(400).json({ error: "Password must be 8-72 characters" });
    return;
  }

  const passwordHash = await bcrypt.hash(password, 12);

  try {
    const [user] = await db
      .insert(users)
      .values({ username, passwordHash })
      .returning({ id: users.id, username: users.username, rating: users.rating });
    res.status(201).json({ token: signToken(user), user });
  } catch (err) {
    // 23505 = unique violation. Relying on the DB constraint is race-safe:
    // two people can't grab the same username at the same instant.
    if (pgCode(err) === "23505") {
      res.status(409).json({ error: "Username is already taken" });
      return;
    }
    throw err;
  }
});

authRouter.post("/login", async (req, res) => {
  const { username, password } = readCredentials(req.body);

  const [user] = await db.select().from(users).where(eq(users.username, username)).limit(1);
  const valid = user ? await bcrypt.compare(password, user.passwordHash) : false;

  if (!user || !valid) {
    // Same message for both cases so attackers can't discover which usernames exist
    res.status(401).json({ error: "Invalid username or password" });
    return;
  }

  res.json({
    token: signToken(user),
    user: { id: user.id, username: user.username, rating: user.rating },
  });
});

authRouter.get("/me", requireAuth, async (_req, res) => {
  const authUser = res.locals.user as AuthUser;
  const [user] = await db
    .select({ id: users.id, username: users.username, rating: users.rating, createdAt: users.createdAt })
    .from(users)
    .where(eq(users.id, authUser.id))
    .limit(1);

  if (!user) {
    res.status(404).json({ error: "User not found" });
    return;
  }
  res.json({ user });
});
