import { Router } from "express";
import type { Server, Socket } from "socket.io";
import { and, asc, eq, lt, sql } from "drizzle-orm";
import { redis } from "./lib/redis";
import { hit } from "./lib/rateLimit";
import { playerKey } from "./lib/playerKey";
import { db } from "./db";
import { dailyResults, problems, users } from "./db/schema";
import { getProblemById, getRandomProblems } from "./db/problemsRepo";
import { submissionQueue, submissionEvents } from "./queue/submissionQueue";
import type { JudgeResult } from "./sandbox/judge";
import { toPublicProblem } from "./battle/problems";
import { isInstantKind, isQuestionKind, prepareRun, prepareSubmission } from "./battle/questionKinds";
import { config } from "./config";
import { LEVELS, levelOf } from "./battle/levels";
import { grantAchievements, levelInfo, type Achievement } from "./progress/progress";
import type { AuthUser } from "./auth/jwt";

// Solo play: Practice (any level, free hints, nothing saved) and the
// Daily Challenge (one problem a day for everyone, timed, with a leaderboard)
type SoloKind = "practice" | "daily";

const MAX_HINTS = 2;
const DAILY_XP = 25;
const SESSION_TTL_SECONDS = 26 * 60 * 60;

const dayOf = (ms: number) => new Date(ms).toISOString().slice(0, 10); // UTC day
const today = () => dayOf(Date.now());
const yesterday = () => dayOf(Date.now() - 24 * 60 * 60 * 1000);

const sessionKey = (kind: SoloKind, socket: Socket) => {
  const user = socket.data.user as AuthUser | undefined;
  return kind === "daily" && user ? `solo:daily:${today()}:${user.id}` : `solo:practice:${playerKey(socket)}`;
};

// The same Intermediate coding problem for everyone on a given UTC day
export async function dailyProblemId(day = today()): Promise<string | null> {
  const key = `daily:problem:${day}`;
  const saved = await redis.get(key);
  if (saved) return saved;
  const rows = await db
    .select({ id: problems.id })
    .from(problems)
    .where(and(eq(problems.hidden, false), eq(problems.difficulty, "medium"), eq(problems.kind, "code")))
    .orderBy(asc(problems.id));
  if (rows.length === 0) return null;
  let hash = 0;
  for (const c of day) hash = (hash * 31 + c.charCodeAt(0)) >>> 0;
  await redis.set(key, rows[hash % rows.length].id, "EX", 3 * 24 * 60 * 60, "NX");
  return redis.get(key);
}

async function dailyRank(day: string, timeMs: number) {
  const [row] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(dailyResults)
    .where(and(eq(dailyResults.day, day), lt(dailyResults.timeMs, timeMs)));
  return Number(row?.n ?? 0) + 1;
}

export const soloRouter = Router();

// Today's Daily Challenge leaderboard (fastest first)
soloRouter.get("/daily", async (_req, res) => {
  const day = today();
  const problemId = await dailyProblemId(day);
  const problem = problemId ? await getProblemById(problemId) : undefined;
  const rows = await db
    .select({
      username: users.username,
      timeMs: dailyResults.timeMs,
      language: dailyResults.language,
      hintsUsed: dailyResults.hintsUsed,
    })
    .from(dailyResults)
    .innerJoin(users, eq(users.id, dailyResults.userId))
    .where(eq(dailyResults.day, day))
    .orderBy(asc(dailyResults.timeMs), asc(dailyResults.solvedAt))
    .limit(20);
  const [count] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(dailyResults)
    .where(eq(dailyResults.day, day));
  res.json({
    day,
    problemTitle: problem?.title ?? null,
    solvers: Number(count?.n ?? 0),
    leaderboard: rows.map((r, i) => ({ rank: i + 1, ...r })),
  });
});

export function registerSolo(io: Server, socket: Socket) {
  const me = playerKey(socket);
  const user = () => socket.data.user as AuthUser | undefined;
  const fail = (message: string) => socket.emit("solo:error", { message });
  const kindOf = (v: unknown): SoloKind => (v === "daily" ? "daily" : "practice");

  socket.on("solo:start", async (payload: { kind?: string; level?: string; questionKind?: string } = {}) => {
    try {
      const kind = kindOf(payload.kind);
      const { count } = await hit(`solo-start:${me}`, 60_000);
      if (count > 30) return fail("Slow down — try again in a minute.");

      if (kind === "practice") {
        const level = levelOf(payload.level);
        // Practice can ask for one kind of question; otherwise it's a random mix
        const kinds = isQuestionKind(payload.questionKind) ? [payload.questionKind] : config.battleKinds;
        const [problem] = await getRandomProblems(1, LEVELS[level].difficulty, kinds);
        if (!problem) return fail("No questions like that at this level yet");
        const startedAt = Date.now();
        const key = sessionKey(kind, socket);
        await redis.del(key);
        await redis.hset(key, { problemId: problem.id, startedAt: String(startedAt), hints: "0" });
        await redis.expire(key, SESSION_TTL_SECONDS);
        socket.emit("solo:problem", {
          kind, level, questionKind: isQuestionKind(payload.questionKind) ? payload.questionKind : "any",
          problem: toPublicProblem(problem), startedAt, hints: [],
          hintsAvailable: Math.min(MAX_HINTS, problem.hints.length), solved: null,
        });
        return;
      }

      const u = user();
      if (!u) return fail("Log in to play the Daily Challenge");
      const day = today();
      const problemId = await dailyProblemId(day);
      const problem = problemId ? await getProblemById(problemId) : undefined;
      if (!problem) return fail("There is no Daily Challenge today");

      // The clock starts the first time you open today's challenge and never resets
      const key = sessionKey(kind, socket);
      await redis.hsetnx(key, "startedAt", String(Date.now()));
      await redis.hsetnx(key, "problemId", problem.id);
      await redis.hsetnx(key, "hints", "0");
      await redis.expire(key, SESSION_TTL_SECONDS);
      const session = await redis.hgetall(key);

      const [done] = await db
        .select()
        .from(dailyResults)
        .where(and(eq(dailyResults.day, day), eq(dailyResults.userId, u.id)))
        .limit(1);
      const [account] = await db.select({ dailyStreak: users.dailyStreak }).from(users).where(eq(users.id, u.id));

      socket.emit("solo:problem", {
        kind,
        day,
        level: "intermediate",
        problem: toPublicProblem(problem),
        startedAt: Number(session.startedAt),
        hints: problem.hints.slice(0, Number(session.hints || 0)),
        hintsAvailable: Math.min(MAX_HINTS, problem.hints.length),
        solved: done ? { timeMs: done.timeMs, rank: await dailyRank(day, done.timeMs), hintsUsed: done.hintsUsed } : null,
        dailyStreak: account?.dailyStreak ?? 0,
      });
    } catch (err) {
      console.error("solo:start failed:", err);
      fail("Couldn't load a problem, please try again");
    }
  });

  socket.on("solo:hint", async (payload: { kind?: string } = {}) => {
    const kind = kindOf(payload.kind);
    if (kind === "daily" && !user()) return fail("Log in to play the Daily Challenge");
    const key = sessionKey(kind, socket);
    const session = await redis.hgetall(key);
    if (!session.problemId) return fail("Open a problem first");
    if (session.solved) return fail("You already solved this one");
    const problem = await getProblemById(session.problemId);
    const available = Math.min(MAX_HINTS, problem?.hints.length ?? 0);
    const n = await redis.hincrby(key, "hints", 1);
    if (!problem || n > available) {
      await redis.hincrby(key, "hints", -1);
      return fail(available === 0 ? "This problem has no hints" : "No hints left for this problem");
    }
    socket.emit("solo:hint", { kind, number: n, text: problem.hints[n - 1] });
  });

  socket.on("solo:run", async (payload: { kind?: string; language?: string; code?: string; answer?: string; input?: string } = {}) => {
    const kind = kindOf(payload.kind);
    const input = typeof payload.input === "string" ? payload.input.slice(0, 10_000) : "";
    if (kind === "daily" && !user()) return fail("Log in to play the Daily Challenge");
    const session = await redis.hgetall(sessionKey(kind, socket));
    const problem = session.problemId ? await getProblemById(session.problemId) : undefined;
    if (!problem) return fail("Open a problem first");
    const program = prepareRun(problem, payload);
    if (!program) return fail("There is nothing to run for this question");
    const { count } = await hit(`run:${me}`, 60_000);
    if (count > 30) return fail("Too many runs — wait a moment");
    const lockKey = `solo-running:${me}`;
    if (!(await redis.set(lockKey, "1", "EX", 20, "NX"))) return fail("Your previous run is still going");
    try {
      const job = await submissionQueue.add("run", {
        mode: "run", language: program.language, code: program.code, input, tests: [], playerId: me,
      });
      socket.emit("solo:run_result", { kind, ...(await job.waitUntilFinished(submissionEvents, 60_000)) });
    } catch (err) {
      console.error("solo:run failed:", err);
      fail("Run failed, please try again");
    } finally {
      await redis.del(lockKey);
    }
  });

  socket.on("solo:submit", async (payload: { kind?: string; language?: string; code?: string; answer?: string | number } = {}) => {
    const kind = kindOf(payload.kind);
    const u = user();
    if (kind === "daily" && !u) return fail("Log in to play the Daily Challenge");
    const { count } = await hit(`solo-submit:${me}`, 60_000);
    if (count > 20) return fail("Too many submissions — wait a moment");

    const key = sessionKey(kind, socket);
    const session = await redis.hgetall(key);
    if (!session.problemId) return fail("Open a problem first");
    const problem = await getProblemById(session.problemId);
    if (!problem) return fail("Problem not found");
    const prepared = prepareSubmission(problem, payload);
    if (prepared.type === "error") return fail(prepared.message);

    // Output and choice questions get one answer, then the right answer is shown
    const instant = isInstantKind(problem.kind);
    if (instant && !(await redis.hsetnx(key, "answered", "1"))) {
      return fail("You already answered this one — start the next question");
    }

    const submittedAt = Date.now();
    const lockKey = `solo-submitting:${me}`;
    if (!(await redis.set(lockKey, "1", "EX", 30, "NX"))) return fail("Wait for your previous submission to finish");
    try {
      socket.emit("solo:submission_queued", { kind });
      let result: JudgeResult;
      if (prepared.type === "instant") {
        result = prepared.result;
      } else {
        const job = await submissionQueue.add("submit", {
          language: prepared.language, code: prepared.code, tests: problem.tests, playerId: me,
        });
        result = (await job.waitUntilFinished(submissionEvents, 60_000)) as JudgeResult;
      }
      const solved = result.passed === result.total;
      const timeMs = Math.max(0, submittedAt - Number(session.startedAt));
      const correctAnswer = instant ? problem.content.answer : undefined;
      if (!solved) {
        socket.emit("solo:result", { kind, result, solved: false, correctAnswer });
        return;
      }
      await redis.hset(key, "solved", "1");

      if (kind === "practice" || !u) {
        socket.emit("solo:result", { kind, result, solved: true, timeMs, correctAnswer });
        return;
      }

      // Daily: only the first solve of the day counts for the leaderboard, streak and XP
      const day = today();
      const hintsUsed = Number(session.hints || 0);
      const inserted = await db
        .insert(dailyResults)
        .values({ day, userId: u.id, problemId: problem.id, timeMs, language: prepared.type === "sandbox" ? prepared.language : "none", hintsUsed })
        .onConflictDoNothing()
        .returning({ timeMs: dailyResults.timeMs });

      if (inserted.length === 0) {
        const [done] = await db
          .select()
          .from(dailyResults)
          .where(and(eq(dailyResults.day, day), eq(dailyResults.userId, u.id)));
        socket.emit("solo:result", {
          kind, result, solved: true, timeMs: done?.timeMs ?? timeMs,
          daily: { rank: await dailyRank(day, done?.timeMs ?? timeMs), firstSolve: false },
        });
        return;
      }

      const [account] = await db
        .update(users)
        .set({
          dailyStreak: sql`case when ${users.lastDailyDate} = ${yesterday()} then ${users.dailyStreak} + 1 else 1 end`,
          lastDailyDate: day,
          xp: sql`${users.xp} + ${DAILY_XP}`,
        })
        .where(eq(users.id, u.id))
        .returning({ dailyStreak: users.dailyStreak, xp: users.xp });

      let newAchievements: Achievement[] = [];
      try {
        const codes: string[] = [];
        if ((account?.dailyStreak ?? 0) >= 3) codes.push("daily-habit");
        if (levelInfo(account?.xp ?? 0).level >= 5) codes.push("rising-star");
        newAchievements = await grantAchievements(u.id, codes);
      } catch (err) {
        console.error("Failed to check achievements:", err);
      }

      socket.emit("solo:result", {
        kind,
        result,
        solved: true,
        timeMs,
        daily: {
          rank: await dailyRank(day, timeMs),
          firstSolve: true,
          xpGained: DAILY_XP,
          dailyStreak: account?.dailyStreak ?? 1,
          level: levelInfo(account?.xp ?? 0),
          leveledUp: levelInfo(account?.xp ?? 0).level > levelInfo((account?.xp ?? 0) - DAILY_XP).level,
          newAchievements,
        },
      });
      io.emit("daily:updated", { day });
    } catch (err) {
      console.error("solo:submit failed:", err);
      fail("Submission failed, please try again");
    } finally {
      await redis.del(lockKey);
    }
  });
}
