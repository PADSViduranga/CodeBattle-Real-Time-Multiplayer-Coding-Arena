import { boolean, index, integer, jsonb, pgTable, primaryKey, text, timestamp, uuid, varchar } from "drizzle-orm/pg-core";
import type { TestCase } from "../sandbox/judge";
import type { LanguageId } from "../sandbox/languages";
import type { QuestionContent, QuestionKind } from "../battle/questionKinds";

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  username: varchar("username", { length: 20 }).notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  email: varchar("email", { length: 254 }).unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  verifyTokenHash: text("verify_token_hash"), // sha256 of the emailed token, never the token itself
  verifyExpiresAt: timestamp("verify_expires_at", { withTimezone: true }),
  resetTokenHash: text("reset_token_hash"), // sha256 of the emailed reset token
  resetExpiresAt: timestamp("reset_expires_at", { withTimezone: true }),
  rating: integer("rating").notNull().default(1200),
  xp: integer("xp").notNull().default(0),
  winStreak: integer("win_streak").notNull().default(0),
  bestStreak: integer("best_streak").notNull().default(0),
  dailyStreak: integer("daily_streak").notNull().default(0),
  lastDailyDate: varchar("last_daily_date", { length: 10 }), // UTC day of the last solved daily challenge
  role: varchar("role", { length: 16 }).$type<"player" | "admin">().notNull().default("player"),
  bannedAt: timestamp("banned_at", { withTimezone: true }), // null = not banned
  banReason: text("ban_reason"),
  usernameChangedAt: timestamp("username_changed_at", { withTimezone: true }),
  pendingEmail: varchar("pending_email", { length: 254 }), // new email waiting for confirmation
  emailChangeTokenHash: text("email_change_token_hash"),
  emailChangeExpiresAt: timestamp("email_change_expires_at", { withTimezone: true }),
  deletedAt: timestamp("deleted_at", { withTimezone: true }), // set = account deleted (anonymised)
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const problems = pgTable(
  "problems",
  {
    id: varchar("id", { length: 64 }).primaryKey(),
    kind: varchar("kind", { length: 10 }).$type<QuestionKind>().notNull().default("code"),
    title: varchar("title", { length: 120 }).notNull(),
    difficulty: varchar("difficulty", { length: 10 }).$type<"easy" | "medium" | "hard">().notNull(),
    description: text("description").notNull(),
    examples: jsonb("examples").$type<TestCase[]>().notNull(),
    tests: jsonb("tests").$type<TestCase[]>().notNull(),
    starterCode: jsonb("starter_code").$type<Record<LanguageId, string>>().notNull(),
    hints: jsonb("hints").$type<string[]>().notNull().default([]), // never sent with the problem, one at a time on request
    content: jsonb("content").$type<QuestionContent>().notNull().default({}), // extra data for the non-code kinds
    hidden: boolean("hidden").notNull().default(false), // hidden = never picked for battles
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("problems_kind_difficulty_idx").on(t.kind, t.difficulty)]
);

export const matches = pgTable("matches", {
  id: uuid("id").primaryKey(), // same as the battle room id
  problemId: varchar("problem_id", { length: 64 }).notNull().references(() => problems.id),
  player1Id: uuid("player1_id").references(() => users.id),
  player2Id: uuid("player2_id").references(() => users.id),
  player1Name: varchar("player1_name", { length: 20 }).notNull(),
  player2Name: varchar("player2_name", { length: 20 }).notNull(),
  winnerId: uuid("winner_id").references(() => users.id),
  winnerName: varchar("winner_name", { length: 20 }),
  endReason: varchar("end_reason", { length: 16 }).notNull(),
  mode: varchar("mode", { length: 16 }).notNull().default("quick"),
  level: varchar("level", { length: 16 }).notNull().default("beginner"),
  player1Language: varchar("player1_language", { length: 16 }),
  player2Language: varchar("player2_language", { length: 16 }),
  player1Score: integer("player1_score"),
  player2Score: integer("player2_score"),
  player1RatingChange: integer("player1_rating_change"), // null = unrated
  player2RatingChange: integer("player2_rating_change"),
  startedAt: timestamp("started_at", { withTimezone: true }).notNull(),
  endedAt: timestamp("ended_at", { withTimezone: true }).notNull().defaultNow(),
});

export const userAchievements = pgTable(
  "user_achievements",
  {
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    code: varchar("code", { length: 32 }).notNull(),
    earnedAt: timestamp("earned_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.code] })]
);

export const dailyResults = pgTable(
  "daily_results",
  {
    day: varchar("day", { length: 10 }).notNull(), // UTC day, for example 2026-12-23
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    problemId: varchar("problem_id", { length: 64 }).notNull().references(() => problems.id),
    timeMs: integer("time_ms").notNull(),
    language: varchar("language", { length: 16 }).notNull(),
    hintsUsed: integer("hints_used").notNull().default(0),
    solvedAt: timestamp("solved_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.day, t.userId] })]
);
