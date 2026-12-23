import { Router } from "express";
import { and, asc, desc, eq, isNull, or, sql } from "drizzle-orm";
import { db } from "../db";
import { matches, problems, users } from "../db/schema";
import { requireAuth } from "../auth/routes";
import type { AuthUser } from "../auth/jwt";
import { levelInfo, tierOf } from "../progress/progress";

export const statsRouter = Router();

// Top 20 players by rating
statsRouter.get("/leaderboard", async (_req, res) => {
  // Table names are written out so "users.id" always means the outer player row
  const gamesPlayed = sql<number>`(
    select count(*) from matches m
    where m.player1_id = users.id or m.player2_id = users.id
  )`.mapWith(Number);
  const wins = sql<number>`(
    select count(*) from matches m where m.winner_id = users.id
  )`.mapWith(Number);

  const rows = await db
    .select({ username: users.username, rating: users.rating, xp: users.xp, gamesPlayed, wins })
    .from(users)
    .where(and(eq(users.emailVerified, true), isNull(users.deletedAt), sql`${gamesPlayed} > 0`))
    .orderBy(desc(users.rating), asc(users.createdAt))
    .limit(20);

  res.json({
    leaderboard: rows.map((row, i) => ({ rank: i + 1, ...row, tier: tierOf(row.rating), level: levelInfo(row.xp).level })),
  });
});

// The logged-in user's last 20 matches
statsRouter.get("/matches/me", requireAuth, async (_req, res) => {
  const me = res.locals.user as AuthUser;

  const rows = await db
    .select({
      id: matches.id,
      problemTitle: problems.title,
      player1Id: matches.player1Id,
      player1Name: matches.player1Name,
      player2Name: matches.player2Name,
      player1RatingChange: matches.player1RatingChange,
      player2RatingChange: matches.player2RatingChange,
      winnerId: matches.winnerId,
      winnerName: matches.winnerName,
      endReason: matches.endReason,
      mode: matches.mode,
      level: matches.level,
      player1Score: matches.player1Score,
      player2Score: matches.player2Score,
      endedAt: matches.endedAt,
    })
    .from(matches)
    .innerJoin(problems, eq(matches.problemId, problems.id))
    .where(or(eq(matches.player1Id, me.id), eq(matches.player2Id, me.id)))
    .orderBy(desc(matches.endedAt))
    .limit(20);

  const history = rows.map((m) => {
    const iAmPlayer1 = m.player1Id === me.id;
    const result =
      m.winnerId === me.id ? "win" : m.winnerName === null ? "draw" : "loss";
    return {
      id: m.id,
      problem: m.problemTitle,
      opponent: iAmPlayer1 ? m.player2Name : m.player1Name,
      result,
      ratingChange: iAmPlayer1 ? m.player1RatingChange : m.player2RatingChange,
      endReason: m.endReason,
      mode: m.mode,
      level: m.level,
      myScore: iAmPlayer1 ? m.player1Score : m.player2Score,
      rivalScore: iAmPlayer1 ? m.player2Score : m.player1Score,
      endedAt: m.endedAt,
    };
  });

  res.json({ matches: history });
});
