import { Router } from "express";
import { and, desc, eq, ilike, isNull, or, sql } from "drizzle-orm";
import { db } from "../db";
import { matches, problems, users } from "../db/schema";
import { redis } from "../lib/redis";
import { getIo } from "../lib/io";
import { requireAdmin } from "../auth/guards";
import type { AuthUser } from "../auth/jwt";
import { submissionEvents, submissionQueue } from "../queue/submissionQueue";
import { isLanguageId } from "../sandbox/languages";
import type { JudgeResult, TestCase } from "../sandbox/judge";
import { STARTER } from "../battle/problems";
import { adminEndBattle } from "../battle/battle";

const PAGE_SIZE = 25;
const UUID_RE = /^[0-9a-f-]{36}$/i;
const PROBLEM_ID_RE = /^[a-z0-9-]{3,64}$/;
const DIFFICULTIES = ["easy", "medium", "hard"] as const;
type Difficulty = (typeof DIFFICULTIES)[number];

export const adminRouter = Router();
adminRouter.use(requireAdmin);

const me = (res: { locals: Record<string, unknown> }) => res.locals.user as AuthUser;
const text = (value: unknown) => (typeof value === "string" ? value : "");
const isUniqueViolation = (err: unknown) => {
  const e = err as { code?: string; cause?: { code?: string } };
  return (e?.code ?? e?.cause?.code) === "23505";
};

// Every admin action is written to a short log shown on the dashboard
async function logAction(admin: string, action: string, target: string) {
  await redis.lpush("admin:log", JSON.stringify({ at: Date.now(), admin, action, target }));
  await redis.ltrim("admin:log", 0, 199);
}

adminRouter.get("/ping", (_req, res) => {
  res.json({ ok: true, admin: me(res).username });
});

// ---------------------------------------------------------------- Dashboard

interface LiveBattle {
  roomId: string;
  mode: string;
  round: number;
  totalRounds: number;
  player1: string;
  player2: string;
  score1: number;
  score2: number;
  startedAt: number;
  roundEndsAt: number;
}

async function liveBattles(): Promise<LiveBattle[]> {
  const battles: LiveBattle[] = [];
  let cursor = "0";
  do {
    const [next, keys] = await redis.scan(cursor, "MATCH", "room:*", "COUNT", 200);
    cursor = next;
    for (const key of keys) {
      const r = await redis.hgetall(key);
      if (r.status !== "in_progress") continue;
      battles.push({
        roomId: key.slice("room:".length),
        mode: r.mode || "quick",
        round: Number(r.round ?? 0) + 1,
        totalRounds: Number(r.totalRounds || 1),
        player1: r.player1Name ?? "?",
        player2: r.player2Name ?? "?",
        score1: Number(r.score1 || 0),
        score2: Number(r.score2 || 0),
        startedAt: Number(r.startedAt),
        roundEndsAt: Number(r.roundEndsAt),
      });
    }
  } while (cursor !== "0");
  return battles.sort((a, b) => a.startedAt - b.startedAt);
}

adminRouter.get("/dashboard", async (_req, res) => {
  const result = await db.execute(sql`
    select
      (select count(*)::int from users where deleted_at is null) as players,
      (select count(*)::int from users where deleted_at is null and email_verified) as confirmed,
      (select count(*)::int from users where deleted_at is null and created_at >= date_trunc('day', now())) as "signupsToday",
      (select count(*)::int from users where deleted_at is null and banned_at is not null) as banned,
      (select count(*)::int from matches) as "matchesTotal",
      (select count(*)::int from matches where ended_at >= date_trunc('day', now())) as "matchesToday",
      (select count(*)::int from problems) as problems,
      (select count(*)::int from problems where hidden) as "hiddenProblems"
  `);
  const [quick, marathon, live, sandbox, sockets, log] = await Promise.all([
    redis.llen("mm:queue:quick"),
    redis.llen("mm:queue:marathon"),
    liveBattles(),
    submissionQueue.getJobCounts("waiting", "active", "failed"),
    getIo().fetchSockets(),
    redis.lrange("admin:log", 0, 14),
  ]);
  res.json({
    counts: result.rows[0],
    online: sockets.length,
    live: live.length,
    queues: { quick, marathon },
    sandbox,
    log: log.map((entry) => JSON.parse(entry)),
  });
});

// ---------------------------------------------------------------- Users

const adminUserFields = {
  id: users.id,
  username: users.username,
  email: users.email,
  role: users.role,
  rating: users.rating,
  emailVerified: users.emailVerified,
  bannedAt: users.bannedAt,
  banReason: users.banReason,
  createdAt: users.createdAt,
  games: sql<number>`(select count(*) from matches m where m.player1_id = users.id or m.player2_id = users.id)`.mapWith(Number),
};

adminRouter.get("/users", async (req, res) => {
  const q = text(req.query.q).trim().slice(0, 100).replace(/[%_\\]/g, "\\$&");
  const page = Math.max(0, Number(req.query.page) || 0);
  const where = q
    ? and(isNull(users.deletedAt), or(ilike(users.username, `%${q}%`), ilike(users.email, `%${q}%`)))
    : isNull(users.deletedAt);
  const rows = await db
    .select(adminUserFields)
    .from(users)
    .where(where)
    .orderBy(desc(users.createdAt))
    .limit(PAGE_SIZE)
    .offset(page * PAGE_SIZE);
  res.json({ users: rows, page });
});

// Disconnect every live connection of this user (a battle in progress counts as a forfeit)
async function kickUser(userId: string) {
  const sockets = await getIo().fetchSockets();
  for (const s of sockets) {
    if ((s.data.user as AuthUser | undefined)?.id === userId) s.disconnect(true);
  }
}

adminRouter.post("/users/:id/:action", async (req, res) => {
  const admin = me(res);
  const id = String(req.params.id);
  const action = String(req.params.action);
  if (!UUID_RE.test(id)) {
    res.status(400).json({ error: "Invalid user id" });
    return;
  }
  const [target] = await db.select().from(users).where(eq(users.id, id)).limit(1);
  if (!target || target.deletedAt) {
    res.status(404).json({ error: "User not found" });
    return;
  }
  const self = target.id === admin.id;
  let message: string;

  switch (action) {
    case "ban": {
      if (self) {
        res.status(400).json({ error: "You can't ban yourself" });
        return;
      }
      const reason = text(req.body?.reason).trim().slice(0, 200) || null;
      await db.update(users).set({ bannedAt: new Date(), banReason: reason }).where(eq(users.id, id));
      await kickUser(id);
      message = `${target.username} is banned${reason ? `: ${reason}` : ""}`;
      break;
    }
    case "unban":
      await db.update(users).set({ bannedAt: null, banReason: null }).where(eq(users.id, id));
      message = `${target.username} is unbanned`;
      break;
    case "verify-email":
      await db.update(users).set({ emailVerified: true, verifyTokenHash: null, verifyExpiresAt: null }).where(eq(users.id, id));
      message = `${target.username}'s email is confirmed`;
      break;
    case "reset-rating":
      await db.update(users).set({ rating: 1200 }).where(eq(users.id, id));
      message = `${target.username}'s rating is back to 1200`;
      break;
    case "make-admin":
      await db.update(users).set({ role: "admin" }).where(eq(users.id, id));
      message = `${target.username} is now an admin`;
      break;
    case "remove-admin":
      if (self) {
        res.status(400).json({ error: "You can't remove your own admin role" });
        return;
      }
      await db.update(users).set({ role: "player" }).where(eq(users.id, id));
      message = `${target.username} is no longer an admin`;
      break;
    default:
      res.status(404).json({ error: "Unknown action" });
      return;
  }

  await logAction(admin.username, action, target.username);
  const [updated] = await db.select(adminUserFields).from(users).where(eq(users.id, id)).limit(1);
  res.json({ user: updated, message });
});

// ---------------------------------------------------------------- Problems

function readCases(value: unknown, min: number, max: number, label: string): TestCase[] | string {
  if (!Array.isArray(value) || value.length < min || value.length > max) {
    return `${label}: add between ${min} and ${max}`;
  }
  const cases: TestCase[] = [];
  for (const [i, raw] of value.entries()) {
    const input = (raw as Record<string, unknown>)?.input;
    const expectedOutput = (raw as Record<string, unknown>)?.expectedOutput;
    if (typeof input !== "string" || typeof expectedOutput !== "string") {
      return `${label} ${i + 1}: input and expected output must be text`;
    }
    if (input.length > 10_000 || expectedOutput.length > 10_000) {
      return `${label} ${i + 1}: too long (max 10,000 characters)`;
    }
    if (!expectedOutput.trim()) return `${label} ${i + 1}: expected output can't be empty`;
    cases.push({ input: input.endsWith("\n") ? input : `${input}\n`, expectedOutput: expectedOutput.trimEnd() });
  }
  return cases;
}

interface ProblemInput {
  id: string;
  title: string;
  difficulty: Difficulty;
  description: string;
  examples: TestCase[];
  tests: TestCase[];
  hidden: boolean;
}

// withTests = false for the non-code kinds: their tests and content come from the question bank
function readProblem(body: unknown, isNew: boolean, withTests = true): ProblemInput | string {
  const b = (body ?? {}) as Record<string, unknown>;
  const id = text(b.id).trim();
  const title = text(b.title).trim();
  const description = text(b.description).trim();
  const difficulty = text(b.difficulty) as Difficulty;
  if (isNew && !PROBLEM_ID_RE.test(id)) return "Id must be 3-64 characters: lowercase letters, numbers and -";
  if (title.length < 3 || title.length > 120) return "Title must be 3 to 120 characters";
  if (!DIFFICULTIES.includes(difficulty)) return "Pick a difficulty";
  if (description.length < 10 || description.length > 5000) return "Description must be 10 to 5,000 characters";
  const hidden = b.hidden === undefined ? isNew : Boolean(b.hidden);
  if (!withTests) return { id, title, difficulty, description, examples: [], tests: [], hidden };
  const examples = readCases(b.examples, 1, 5, "Examples");
  if (typeof examples === "string") return examples;
  const tests = readCases(b.tests, 1, 30, "Tests");
  if (typeof tests === "string") return tests;
  return { id, title, difficulty, description, examples, tests, hidden };
}

const plays = sql<number>`(select count(*) from matches m where m.problem_id = problems.id)`.mapWith(Number);

adminRouter.get("/problems", async (_req, res) => {
  const rows = await db
    .select({ id: problems.id, kind: problems.kind, title: problems.title, difficulty: problems.difficulty, hidden: problems.hidden,
      tests: problems.tests, createdAt: problems.createdAt, plays })
    .from(problems)
    .orderBy(desc(problems.createdAt));
  res.json({ problems: rows.map((p) => ({ ...p, tests: p.tests.length })) });
});

adminRouter.get("/problems/:id", async (req, res) => {
  const [problem] = await db.select().from(problems).where(eq(problems.id, String(req.params.id))).limit(1);
  if (!problem) {
    res.status(404).json({ error: "Problem not found" });
    return;
  }
  res.json({ problem });
});

// "Test the tests": run a reference solution against the tests in the sandbox
adminRouter.post("/problems/check", async (req, res) => {
  const language = text(req.body?.language);
  const code = text(req.body?.code);
  if (!isLanguageId(language)) {
    res.status(400).json({ error: "Pick a language" });
    return;
  }
  if (!code.trim() || code.length > 50_000) {
    res.status(400).json({ error: "Paste a reference solution first" });
    return;
  }
  const tests = readCases(req.body?.tests, 1, 30, "Tests");
  if (typeof tests === "string") {
    res.status(400).json({ error: tests });
    return;
  }
  const job = await submissionQueue.add("check", { mode: "judge", language, code, tests });
  const result = (await job.waitUntilFinished(submissionEvents, 120_000)) as JudgeResult;
  res.json({ result });
});

adminRouter.post("/problems", async (req, res) => {
  const input = readProblem(req.body, true);
  if (typeof input === "string") {
    res.status(400).json({ error: input });
    return;
  }
  try {
    const [problem] = await db.insert(problems).values({ ...input, starterCode: STARTER }).returning();
    await logAction(me(res).username, "create-problem", input.id);
    res.status(201).json({ problem, message: `Created "${input.title}"${input.hidden ? " (hidden until you show it)" : ""}` });
  } catch (err) {
    if (isUniqueViolation(err)) {
      res.status(409).json({ error: "A problem with that id already exists" });
      return;
    }
    throw err;
  }
});

adminRouter.put("/problems/:id", async (req, res) => {
  const id = String(req.params.id);
  const [existing] = await db.select({ kind: problems.kind }).from(problems).where(eq(problems.id, id)).limit(1);
  if (!existing) {
    res.status(404).json({ error: "Problem not found" });
    return;
  }
  const isCode = existing.kind === "code";
  const input = readProblem(req.body, false, isCode);
  if (typeof input === "string") {
    res.status(400).json({ error: input });
    return;
  }
  const [problem] = await db
    .update(problems)
    .set({ title: input.title, difficulty: input.difficulty, description: input.description, hidden: input.hidden,
      ...(isCode ? { examples: input.examples, tests: input.tests } : {}) })
    .where(eq(problems.id, id))
    .returning();
  if (!problem) {
    res.status(404).json({ error: "Problem not found" });
    return;
  }
  await logAction(me(res).username, "edit-problem", id);
  res.json({ problem, message: `Saved "${problem.title}"` });
});

adminRouter.post("/problems/:id/hide", async (req, res) => {
  const id = String(req.params.id);
  const hidden = Boolean(req.body?.hidden);
  const [problem] = await db.update(problems).set({ hidden }).where(eq(problems.id, id)).returning({ title: problems.title });
  if (!problem) {
    res.status(404).json({ error: "Problem not found" });
    return;
  }
  await logAction(me(res).username, hidden ? "hide-problem" : "show-problem", id);
  res.json({ message: `"${problem.title}" is now ${hidden ? "hidden" : "visible in battles"}` });
});

adminRouter.delete("/problems/:id", async (req, res) => {
  const id = String(req.params.id);
  const [row] = await db.select({ title: problems.title, plays }).from(problems).where(eq(problems.id, id)).limit(1);
  if (!row) {
    res.status(404).json({ error: "Problem not found" });
    return;
  }
  if (row.plays > 0) {
    res.status(409).json({ error: `"${row.title}" was played in ${row.plays} match(es). Hide it instead, so match history stays intact.` });
    return;
  }
  await db.delete(problems).where(eq(problems.id, id));
  await logAction(me(res).username, "delete-problem", id);
  res.json({ message: `Deleted "${row.title}"` });
});

// ---------------------------------------------------------------- Matches

adminRouter.get("/matches", async (req, res) => {
  const page = Math.max(0, Number(req.query.page) || 0);
  const rows = await db
    .select({
      id: matches.id, mode: matches.mode, problem: problems.title,
      player1Name: matches.player1Name, player2Name: matches.player2Name, winnerName: matches.winnerName,
      endReason: matches.endReason, player1Score: matches.player1Score, player2Score: matches.player2Score,
      player1RatingChange: matches.player1RatingChange, player2RatingChange: matches.player2RatingChange,
      endedAt: matches.endedAt,
    })
    .from(matches)
    .leftJoin(problems, eq(matches.problemId, problems.id))
    .orderBy(desc(matches.endedAt))
    .limit(PAGE_SIZE)
    .offset(page * PAGE_SIZE);
  res.json({ matches: rows, page });
});

adminRouter.get("/live", async (_req, res) => {
  res.json({ battles: await liveBattles() });
});

adminRouter.post("/live/:roomId/end", async (req, res) => {
  const roomId = String(req.params.roomId);
  if (!UUID_RE.test(roomId)) {
    res.status(400).json({ error: "Invalid room id" });
    return;
  }
  const ended = await adminEndBattle(getIo(), roomId);
  if (!ended) {
    res.status(404).json({ error: "That battle isn't running any more" });
    return;
  }
  await logAction(me(res).username, "force-end", roomId.slice(0, 8));
  res.json({ message: "Battle ended as a draw, with no rating change" });
});
