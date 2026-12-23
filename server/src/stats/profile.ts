import { Router } from "express";
import { and, asc, eq, inArray, isNull, or, sql } from "drizzle-orm";
import { db } from "../db";
import { matches, problems, users } from "../db/schema";
import { requireAuth } from "../auth/routes";
import type { AuthUser } from "../auth/jwt";
import { achievementsOf, levelInfo, tierOf } from "../progress/progress";

// Same order as the leaderboard: rating, then who joined first
async function rankOf(rating: number, createdAt: Date) {
  const result = await db.execute(sql`
    select count(*)::int as n from users u
    where u.email_verified and u.deleted_at is null
      and exists (select 1 from matches m where m.player1_id = u.id or m.player2_id = u.id)
      and (u.rating > ${rating} or (u.rating = ${rating} and u.created_at < ${createdAt}))
  `);
  return Number((result.rows[0] as { n: number }).n) + 1;
}

async function buildProfile(userId: string) {
  const [user] = await db
    .select({ id: users.id, username: users.username, rating: users.rating, createdAt: users.createdAt,
      role: users.role, emailVerified: users.emailVerified, deletedAt: users.deletedAt,
      xp: users.xp, winStreak: users.winStreak, bestStreak: users.bestStreak })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  if (!user || user.deletedAt) return null;

  const rows = await db
    .select({ m: matches, problemTitle: problems.title })
    .from(matches)
    .leftJoin(problems, eq(matches.problemId, problems.id))
    .where(or(eq(matches.player1Id, userId), eq(matches.player2Id, userId)))
    .orderBy(asc(matches.endedAt))
    .limit(1000);

  // Which opponents still have a public profile (to link their names)
  const opponentIds = [...new Set(rows
    .map(({ m }) => (m.player1Id === userId ? m.player2Id : m.player1Id))
    .filter((id): id is string => Boolean(id)))];
  const live = opponentIds.length
    ? await db.select({ id: users.id }).from(users)
        .where(and(inArray(users.id, opponentIds), isNull(users.deletedAt), eq(users.emailVerified, true)))
    : [];
  const liveIds = new Set(live.map((r) => r.id));

  let wins = 0, losses = 0, draws = 0, quickGames = 0, marathonGames = 0;
  let streak = 0, bestStreak = 0, changeSum = 0;
  const languages: Record<string, number> = {};
  const rated: { at: Date; change: number }[] = [];

  const items = rows.map(({ m, problemTitle }) => {
    const iAmPlayer1 = m.player1Id === userId;
    const result = m.winnerId === userId ? "win" : m.winnerName === null ? "draw" : "loss";
    if (result === "win") {
      wins++;
      streak++;
      bestStreak = Math.max(bestStreak, streak);
    } else {
      streak = 0;
      if (result === "draw") draws++;
      else losses++;
    }
    if (m.mode === "marathon") marathonGames++;
    else quickGames++;

    const language = iAmPlayer1 ? m.player1Language : m.player2Language;
    if (language) languages[language] = (languages[language] ?? 0) + 1;

    const change = iAmPlayer1 ? m.player1RatingChange : m.player2RatingChange;
    const endedAt = m.endedAt ?? m.startedAt;
    if (change !== null) {
      rated.push({ at: endedAt, change });
      changeSum += change;
    }

    const opponentId = iAmPlayer1 ? m.player2Id : m.player1Id;
    return {
      id: m.id,
      problem: problemTitle ?? m.problemId,
      opponent: iAmPlayer1 ? m.player2Name : m.player1Name,
      opponentIsUser: Boolean(opponentId && liveIds.has(opponentId)),
      result,
      ratingChange: change,
      endReason: m.endReason,
      mode: m.mode,
      myScore: iAmPlayer1 ? m.player1Score : m.player2Score,
      rivalScore: iAmPlayer1 ? m.player2Score : m.player1Score,
      endedAt,
    };
  });

  // Rebuild the rating over time by walking the changes forward from the start
  let running = user.rating - changeSum;
  const ratingHistory = [
    { at: user.createdAt, rating: running },
    ...rated.map((r) => ({ at: r.at, rating: (running += r.change) })),
  ].slice(-100);

  const favouriteLanguage = Object.entries(languages).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
  const games = rows.length;

  return {
    username: user.username,
    rating: user.rating,
    rank: user.emailVerified && games > 0 ? await rankOf(user.rating, user.createdAt) : null,
    memberSince: user.createdAt,
    role: user.role,
    stats: {
      games, wins, losses, draws,
      winRate: games ? Math.round((wins * 100) / games) : 0,
      quickGames, marathonGames,
      bestStreak: Math.max(bestStreak, user.bestStreak),
      currentStreak: streak,
      favouriteLanguage,
    },
    ratingHistory,
    recent: items.slice(-10).reverse(),
    progress: { ...levelInfo(user.xp), tier: tierOf(user.rating), winStreak: user.winStreak, bestStreak: user.bestStreak },
    achievements: await achievementsOf(user.id),
  };
}

export const profileRouter = Router();

profileRouter.get("/profile/me", requireAuth, async (_req, res) => {
  const me = res.locals.user as AuthUser;
  const profile = await buildProfile(me.id);
  if (!profile) {
    res.status(404).json({ error: "Profile not found" });
    return;
  }
  res.json({ profile });
});

// Public profile: confirmed, not-deleted players only, and never the email
profileRouter.get("/users/:username", async (req, res) => {
  const [user] = await db
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.username, String(req.params.username)), eq(users.emailVerified, true), isNull(users.deletedAt)))
    .limit(1);
  const profile = user ? await buildProfile(user.id) : null;
  if (!profile) {
    res.status(404).json({ error: "No player with that name" });
    return;
  }
  res.json({ profile });
});
