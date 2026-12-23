import { and, eq, sql } from "drizzle-orm";
import { db } from "../db";
import { matches, userAchievements } from "../db/schema";

// Player levels and the total XP needed to reach each one
export const PLAYER_LEVELS = [
  { level: 1, name: "Rookie", xp: 0 },
  { level: 2, name: "Coder", xp: 100 },
  { level: 3, name: "Debugger", xp: 250 },
  { level: 4, name: "Hacker", xp: 450 },
  { level: 5, name: "Engineer", xp: 700 },
  { level: 6, name: "Architect", xp: 1000 },
  { level: 7, name: "Wizard", xp: 1400 },
  { level: 8, name: "Ninja", xp: 1900 },
  { level: 9, name: "Master", xp: 2500 },
  { level: 10, name: "Legend", xp: 3200 },
];

export function levelInfo(xp: number) {
  let i = 0;
  while (i + 1 < PLAYER_LEVELS.length && xp >= PLAYER_LEVELS[i + 1].xp) i++;
  const next = PLAYER_LEVELS[i + 1];
  return {
    xp,
    level: PLAYER_LEVELS[i].level,
    name: PLAYER_LEVELS[i].name,
    levelXp: PLAYER_LEVELS[i].xp,
    nextLevelXp: next ? next.xp : null,
  };
}

// Ranked tiers come straight from the rating
const TIERS = [
  { name: "Diamond", min: 1700 },
  { name: "Platinum", min: 1500 },
  { name: "Gold", min: 1300 },
  { name: "Silver", min: 1100 },
];
export const tierOf = (rating: number) => TIERS.find((t) => rating >= t.min)?.name ?? "Bronze";

// XP is only given for rated matches, so private rooms can't be used to farm it
const XP_FOR_RESULT = { win: 40, draw: 20, loss: 10 };
const XP_PER_SOLVE = 5;
const LEVEL_MULTIPLIER: Record<string, number> = { beginner: 1, intermediate: 1.25, advanced: 1.5 };

export type MatchResult = keyof typeof XP_FOR_RESULT;

export function xpFor(result: MatchResult, solves: number, level: string) {
  return Math.round((XP_FOR_RESULT[result] + XP_PER_SOLVE * solves) * (LEVEL_MULTIPLIER[level] ?? 1));
}

export const ACHIEVEMENTS = [
  { code: "first-win", emoji: "🏆", title: "First Victory", description: "Win a rated match" },
  { code: "streak-3", emoji: "🔥", title: "On Fire", description: "Win 3 rated matches in a row" },
  { code: "streak-5", emoji: "⚡", title: "Unstoppable", description: "Win 5 rated matches in a row" },
  { code: "speed-demon", emoji: "⏱️", title: "Speed Demon", description: "Solve a question in under 30 seconds" },
  { code: "pure-skill", emoji: "🧠", title: "Pure Skill", description: "Win an Advanced match without using a hint" },
  { code: "marathon-winner", emoji: "🏃", title: "Marathon Runner", description: "Win a rated Marathon" },
  { code: "combo-king", emoji: "👑", title: "Combo King", description: "Reach a x3 combo in a Marathon" },
  { code: "polyglot", emoji: "🌍", title: "Polyglot", description: "Win rated matches in all 4 languages" },
  { code: "rising-star", emoji: "⭐", title: "Rising Star", description: "Reach player level 5" },
  { code: "daily-habit", emoji: "📅", title: "Daily Habit", description: "Solve the Daily Challenge 3 days in a row" },
];
export type Achievement = (typeof ACHIEVEMENTS)[number];

// Saves achievements and returns only the ones this player didn't have yet
export async function grantAchievements(userId: string, codes: string[]): Promise<Achievement[]> {
  if (codes.length === 0) return [];
  const inserted = await db
    .insert(userAchievements)
    .values(codes.map((code) => ({ userId, code })))
    .onConflictDoNothing()
    .returning({ code: userAchievements.code });
  const fresh = new Set(inserted.map((r) => r.code));
  return ACHIEVEMENTS.filter((a) => fresh.has(a.code));
}

export async function achievementsOf(userId: string) {
  const rows = await db
    .select({ code: userAchievements.code, earnedAt: userAchievements.earnedAt })
    .from(userAchievements)
    .where(eq(userAchievements.userId, userId));
  const earned = new Map(rows.map((r) => [r.code, r.earnedAt]));
  return ACHIEVEMENTS.map((a) => ({ ...a, earnedAt: earned.get(a.code) ?? null }));
}

// What one player did in a battle, read from the battle's Redis hash
export function battleFacts(room: Record<string, string>, key: string) {
  const rounds = Number(room.totalRounds || 1);
  let solves = 0;
  let fastestMs: number | null = null;
  for (let i = 0; i < rounds; i++) {
    if (room[`r${i}:solved:${key}`]) solves++;
    const ms = room[`r${i}:solveMs:${key}`];
    if (ms !== undefined && (fastestMs === null || Number(ms) < fastestMs)) fastestMs = Number(ms);
  }
  return {
    solves,
    fastestMs,
    hints: Number(room[`hintsTotal:${key}`] || 0),
    maxCombo: Number(room[`maxCombo:${key}`] || 0),
  };
}

// Number of different languages this player has won rated matches with
async function winningLanguages(userId: string) {
  const result = await db
    .select({
      n: sql<number>`count(distinct case when ${matches.player1Id} = ${userId} then ${matches.player1Language} else ${matches.player2Language} end)::int`,
    })
    .from(matches)
    .where(and(eq(matches.winnerId, userId), sql`${matches.player1RatingChange} is not null`));
  return Number(result[0]?.n ?? 0);
}

// Decides which achievements a rated match unlocked
export async function achievementsForMatch(args: {
  userId: string;
  result: MatchResult;
  mode: string;
  level: string;
  winStreak: number;
  xp: number;
  facts: ReturnType<typeof battleFacts>;
}) {
  const { result, mode, level, winStreak, xp, facts } = args;
  const codes: string[] = [];
  if (result === "win") codes.push("first-win");
  if (winStreak >= 3) codes.push("streak-3");
  if (winStreak >= 5) codes.push("streak-5");
  if (facts.fastestMs !== null && facts.fastestMs < 30_000) codes.push("speed-demon");
  if (result === "win" && level === "advanced" && facts.hints === 0) codes.push("pure-skill");
  if (result === "win" && mode === "marathon") codes.push("marathon-winner");
  if (facts.maxCombo >= 3) codes.push("combo-king");
  if (levelInfo(xp).level >= 5) codes.push("rising-star");
  if (result === "win" && (await winningLanguages(args.userId)) >= 4) codes.push("polyglot");
  return grantAchievements(args.userId, codes);
}
