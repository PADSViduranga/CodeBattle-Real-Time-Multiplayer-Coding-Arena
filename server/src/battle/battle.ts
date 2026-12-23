import type { Server, Socket } from "socket.io";
import { asc, eq, inArray, sql } from "drizzle-orm";
import { redis } from "../lib/redis";
import { hit } from "../lib/rateLimit";
import { playerKey, playerSocketRoom } from "../lib/playerKey";
import { db } from "../db";
import { matches, users } from "../db/schema";
import { getProblemById, getRandomProblems } from "../db/problemsRepo";
import { submissionQueue, submissionEvents } from "../queue/submissionQueue";
import type { JudgeResult } from "../sandbox/judge";
import { ratingChange } from "../rating/elo";
import { toPublicProblem } from "./problems";
import { isInstantKind, prepareRun, prepareSubmission } from "./questionKinds";
import { LEVELS, levelOf, roundMsFor, type Level } from "./levels";
import { achievementsForMatch, battleFacts, levelInfo, tierOf, xpFor, type Achievement, type MatchResult } from "../progress/progress";

export type BattleMode = "quick" | "marathon";

export const MODES: Record<BattleMode, { rounds: number; roundMs: number }> = {
  quick: { rounds: 1, roundMs: 10 * 60_000 },     // 1 question, 10 minutes
  marathon: { rounds: 10, roundMs: 2 * 60_000 },  // 10 rounds x 2 minutes = 20 minutes
};

export const isBattleMode = (v: unknown): v is BattleMode => v === "quick" || v === "marathon";

const BREAK_MS = 3_500; // pause between rounds so players can see the round result
const TTL_SECONDS = 2 * 60 * 60;

// Correct solve: 100 points if instant, down to 10 at the buzzer,
// minus 5 per wrong submit in that round (never below 10)
const MAX_POINTS = 100;
const MIN_POINTS = 10;
const WRONG_PENALTY = 5;
const WRONG_ANSWER_PENALTY = 20; // marathon: one answer per question, a wrong one costs points
export const HINT_PENALTY = 15; // each hint lowers the points the player can win for that question
const MAX_HINTS = 2;
const COMBO_BONUS = 10; // marathon: extra points for winning rounds back to back
const COMBO_MAX_BONUS = 30;
export const REACTIONS = ["👏", "🔥", "😮", "😅", "🤔", "GG"];
const REACTION_GAP_MS = 1500;

const roomKey = (roomId: string) => `room:${roomId}`;
const playerRoomKey = (socketId: string) => `player-room:${socketId}`;
const timers = new Map<string, NodeJS.Timeout>();

// A player who drops out gets this long to come back before it counts as a forfeit
const GRACE_MS = 20_000;
const graceTimers = new Map<string, NodeJS.Timeout>();

function clearGrace(key: string | undefined) {
  if (!key) return;
  clearTimeout(graceTimers.get(key));
  graceTimers.delete(key);
}

export interface BattlePlayer {
  id: string;
  name: string;
}

type EndReason = "solved" | "time_up" | "forfeit" | "rounds" | "admin";
type RoundEndReason = "solved" | "both_solved" | "both_failed" | "time_up";

export function pointsFor(remainingMs: number, roundMs: number, wrongSubmits: number) {
  const share = Math.max(0, Math.min(1, remainingMs / roundMs));
  const base = Math.round(MIN_POINTS + (MAX_POINTS - MIN_POINTS) * share);
  return Math.max(MIN_POINTS, base - WRONG_PENALTY * wrongSubmits);
}

// Runs atomically in Redis: give points only if the round is still open,
// it is the current round, and this player hasn't scored in it yet.
const AWARD_SCRIPT = `
  local key, round, player, points, field = KEYS[1], ARGV[1], ARGV[2], ARGV[3], ARGV[4]
  if redis.call("HEXISTS", key, "round" .. round .. "Done") == 1 then return -1 end
  if redis.call("HGET", key, "round") ~= round then return -1 end
  if redis.call("HSETNX", key, "r" .. round .. ":solved:" .. player, points) == 0 then return -1 end
  redis.call("HINCRBY", key, field, points)
  return tonumber(points)
`;

// Runs atomically in Redis: take points off for a wrong answer, only while
// the round is open and current, and only once per player per round.
const PENALTY_SCRIPT = `
  local key, round, player, penalty, field = KEYS[1], ARGV[1], ARGV[2], ARGV[3], ARGV[4]
  if redis.call("HEXISTS", key, "round" .. round .. "Done") == 1 then return -1 end
  if redis.call("HGET", key, "round") ~= round then return -1 end
  if redis.call("HSETNX", key, "r" .. round .. ":failed:" .. player, penalty) == 0 then return -1 end
  redis.call("HINCRBY", key, field, -tonumber(penalty))
  return tonumber(penalty)
`;

// Runs atomically in Redis: give the next hint only while the round is open and
// current, the player hasn't solved it, and they still have hints left.
// Returns the hint number, -1 when none are left, -2 when the round is over, -3 when already solved.
const HINT_SCRIPT = `
  local key, round, player, max = KEYS[1], ARGV[1], ARGV[2], tonumber(ARGV[3])
  if redis.call("HEXISTS", key, "round" .. round .. "Done") == 1 then return -2 end
  if redis.call("HGET", key, "round") ~= round then return -2 end
  if redis.call("HEXISTS", key, "r" .. round .. ":solved:" .. player) == 1 then return -3 end
  local n = redis.call("HINCRBY", key, "r" .. round .. ":hints:" .. player, 1)
  if n > max then
    redis.call("HINCRBY", key, "r" .. round .. ":hints:" .. player, -1)
    return -1
  end
  redis.call("HINCRBY", key, "hintsTotal:" .. player, 1)
  return n
`;

function setTimer(roomId: string, fn: () => void, ms: number) {
  clearTimeout(timers.get(roomId));
  timers.set(roomId, setTimeout(fn, ms));
}

function clearTimer(roomId: string) {
  clearTimeout(timers.get(roomId));
  timers.delete(roomId);
}

function scoresOf(room: Record<string, string>): Record<string, number> {
  return {
    [room.player1]: Number(room.score1 || 0),
    [room.player2]: Number(room.score2 || 0),
  };
}

function roundPointsOf(room: Record<string, string>, index: number): Record<string, number> {
  return {
    [room.player1]: Number(room[`r${index}:solved:${room.player1}`] || 0) - Number(room[`r${index}:failed:${room.player1}`] || 0),
    [room.player2]: Number(room[`r${index}:solved:${room.player2}`] || 0) - Number(room[`r${index}:failed:${room.player2}`] || 0),
  };
}

// Load round `index`, start its timer, and return what the players see
async function beginRound(io: Server, roomId: string, index: number) {
  const room = await redis.hgetall(roomKey(roomId));
  if (room.status !== "in_progress") return null;

  const ids = (room.problemIds || "").split(",");
  const problem = await getProblemById(ids[index]);
  if (!problem) throw new Error(`Problem ${ids[index]} not found`);

  const mode: BattleMode = isBattleMode(room.mode) ? room.mode : "quick";
  // Base time plus whatever was left over from earlier questions
  const bonusMs = Number(room.bankMs || 0);
  const durationMs = roundMsFor(mode, levelOf(room.level)) + bonusMs;
  const endsAt = Date.now() + durationMs;

  await redis.hset(roomKey(roomId), {
    round: String(index),
    problemId: problem.id,
    roundEndsAt: String(endsAt),
    roundDurationMs: String(durationMs),
    bankMs: "0",
  });
  setTimer(roomId, () => void finishRound(io, roomId, index, "time_up"), durationMs);

  return { index, problem: toPublicProblem(problem), endsAt, durationMs, bonusMs };
}

export async function startBattle(
  io: Server,
  roomId: string,
  players: BattlePlayer[],
  mode: BattleMode,
  level: Level = "beginner"
) {
  const cfg = MODES[mode];
  const problems = await getRandomProblems(cfg.rounds, LEVELS[level].difficulty);
  if (problems.length < cfg.rounds) {
    io.to(roomId).emit("battle:error", { message: "Not enough problems for this level. Run npm run db:seed." });
    io.in(roomId).socketsLeave(roomId);
    return;
  }

  await redis.hset(roomKey(roomId), {
    status: "in_progress",
    mode,
    level,
    totalRounds: String(cfg.rounds),
    problemIds: problems.map((p) => p.id).join(","),
    score1: "0",
    score2: "0",
    startedAt: String(Date.now()),
  });
  await redis.expire(roomKey(roomId), TTL_SECONDS);
  for (const p of players) {
    await redis.set(playerRoomKey(p.id), roomId, "EX", TTL_SECONDS);
  }

  const round = await beginRound(io, roomId, 0);
  if (!round) return;

  const isPrivate = (await redis.hget(roomKey(roomId), "private")) === "1";
  io.to(roomId).emit("battle:start", {
    roomId,
    players,
    mode,
    level,
    private: isPrivate,
    totalRounds: cfg.rounds,
    roundMs: roundMsFor(mode, level),
    round,
  });
  console.log(`🏁 ${level} ${mode} battle started in room ${roomId.slice(0, 8)} (${cfg.rounds} round${cfg.rounds > 1 ? "s" : ""})`);
}

async function awardSolve(io: Server, roomId: string, index: number, playerId: string, submittedAt: number) {
  const room = await redis.hgetall(roomKey(roomId));
  if (room.status !== "in_progress") return;

  const mode: BattleMode = isBattleMode(room.mode) ? room.mode : "quick";
  const remaining = Number(room.roundEndsAt) - submittedAt;
  const wrong = Number(room[`r${index}:wrong:${playerId}`] || 0);
  const hintsUsed = Number(room[`r${index}:hints:${playerId}`] || 0);
  let points = Math.max(
    MIN_POINTS,
    pointsFor(remaining, Number(room.roundDurationMs) || roundMsFor(mode, levelOf(room.level)), wrong) - HINT_PENALTY * hintsUsed
  );

  // Marathon combo: winning the previous round too adds a bonus that grows each time
  let combo = 0;
  let comboBonus = 0;
  if (mode === "marathon") {
    combo = room.comboPlayer === playerId ? Number(room.combo || 0) + 1 : 1;
    comboBonus = Math.min(COMBO_MAX_BONUS, COMBO_BONUS * (combo - 1));
    points += comboBonus;
  }
  const field = playerId === room.player1 ? "score1" : "score2";

  const awarded = Number(
    await redis.eval(AWARD_SCRIPT, 1, roomKey(roomId), String(index), playerId, String(points), field)
  );
  if (awarded < 0) return;
  if (mode === "marathon") await redis.hset(roomKey(roomId), { comboPlayer: playerId, combo: String(combo) });

  // Remembered for achievements: how fast this solve was and the best combo so far
  const roundStart = Number(room.roundEndsAt) - (Number(room.roundDurationMs) || roundMsFor(mode, levelOf(room.level)));
  await redis.hset(roomKey(roomId), `r${index}:solveMs:${playerId}`, String(Math.max(0, submittedAt - roundStart)));
  if (combo > Number(room[`maxCombo:${playerId}`] || 0)) await redis.hset(roomKey(roomId), `maxCombo:${playerId}`, String(combo));

  const after = await redis.hgetall(roomKey(roomId));
  io.to(roomId).emit("battle:round_solved", {
    roomId, index, playerId, points: awarded, scores: scoresOf(after), hintsUsed, combo, comboBonus,
  });

  // First correct answer wins the round straight away
  await finishRound(io, roomId, index, "solved");
}

async function penalizeWrong(io: Server, roomId: string, index: number, playerId: string) {
  const room = await redis.hgetall(roomKey(roomId));
  if (room.status !== "in_progress") return;

  const field = playerId === room.player1 ? "score1" : "score2";
  const taken = Number(
    await redis.eval(PENALTY_SCRIPT, 1, roomKey(roomId), String(index), playerId, String(WRONG_ANSWER_PENALTY), field)
  );
  if (taken < 0) return;

  const after = await redis.hgetall(roomKey(roomId));
  io.to(roomId).emit("battle:round_failed", { roomId, index, playerId, penalty: taken, scores: scoresOf(after) });

  // Both players used their answer and nobody got it → next question
  const bothFailed = Boolean(after[`r${index}:failed:${after.player1}`] && after[`r${index}:failed:${after.player2}`]);
  if (bothFailed) await finishRound(io, roomId, index, "both_failed");
}

async function finishRound(io: Server, roomId: string, index: number, reason: RoundEndReason) {
  // HSETNX: the round can only be closed once (last solve or the timer)
  const claimed = await redis.hsetnx(roomKey(roomId), `round${index}Done`, reason);
  if (!claimed) return;

  const room = await redis.hgetall(roomKey(roomId));
  if (room.status !== "in_progress") return;
  clearTimer(roomId);

  // Finished early? The leftover time is added to the next question
  const carriedMs = reason === "time_up" ? 0 : Math.max(0, Number(room.roundEndsAt) - Date.now());
  if (carriedMs > 0) await redis.hset(roomKey(roomId), "bankMs", String(carriedMs));
  // A round nobody won breaks the combo
  if (reason !== "solved") await redis.hset(roomKey(roomId), { comboPlayer: "", combo: "0" });

  const roundPoints = roundPointsOf(room, index);
  const p1 = roundPoints[room.player1];
  const p2 = roundPoints[room.player2];
  const winnerId = p1 > p2 ? room.player1 : p2 > p1 ? room.player2 : null;
  const scores = scoresOf(room);
  const total = Number(room.totalRounds || 1);
  const isLast = index + 1 >= total;

  io.to(roomId).emit("battle:round_end", { roomId, index, winnerId, reason, roundPoints, scores, isLast, carriedMs });

  if (isLast) {
    const s1 = scores[room.player1];
    const s2 = scores[room.player2];
    const overall = s1 > s2 ? room.player1 : s2 > s1 ? room.player2 : null;
    const endReason: EndReason = total === 1 ? (reason === "time_up" ? "time_up" : "solved") : "rounds";
    await endBattle(io, roomId, overall, endReason);
    return;
  }

  setTimer(roomId, () => {
    void beginRound(io, roomId, index + 1)
      .then((round) => {
        if (round) io.to(roomId).emit("battle:round_start", { roomId, round, scores });
      })
      .catch((err) => console.error("Failed to start next round:", err));
  }, BREAK_MS);
}

export interface MatchProgress extends ReturnType<typeof levelInfo> {
  xpGained: number;
  leveledUp: boolean;
  winStreak: number;
  tier: string;
  newAchievements: Achievement[];
}

// Saves the match and (if both players have accounts) updates ELO ratings,
// all in ONE transaction. Returns rating changes keyed by socket id.
async function recordMatch(
  roomId: string,
  room: Record<string, string>,
  winnerSocketId: string | null,
  reason: EndReason
): Promise<{ ratingChanges: Record<string, number>; progress: Record<string, MatchProgress> }> {
  const p1User = room.player1UserId || null;
  const p2User = room.player2UserId || null;
  const p1Won = winnerSocketId !== null && winnerSocketId === room.player1;
  const p2Won = winnerSocketId !== null && winnerSocketId === room.player2;
  const rated = reason !== "admin" && room.private !== "1" && p1User !== null && p2User !== null && p1User !== p2User;
  const changes: Record<string, number> = {};
  const progress: Record<string, MatchProgress> = {};
  const updated: { key: string; userId: string; result: MatchResult; xp: number; gained: number; winStreak: number; rating: number }[] = [];

  try {
    await db.transaction(async (tx) => {
      let p1Change: number | null = null;
      let p2Change: number | null = null;

      if (rated) {
        // Lock both rows (always in the same order to avoid deadlocks)
        const rows = await tx
          .select({ id: users.id, rating: users.rating })
          .from(users)
          .where(inArray(users.id, [p1User, p2User]))
          .orderBy(asc(users.id))
          .for("update");

        const r1 = rows.find((r) => r.id === p1User);
        const r2 = rows.find((r) => r.id === p2User);

        if (r1 && r2) {
          const p1Score = p1Won ? 1 : p2Won ? 0 : 0.5;
          p1Change = ratingChange(r1.rating, r2.rating, p1Score);
          p2Change = ratingChange(r2.rating, r1.rating, 1 - p1Score);
          await tx.update(users).set({ rating: sql`${users.rating} + ${p1Change}` }).where(eq(users.id, r1.id));
          await tx.update(users).set({ rating: sql`${users.rating} + ${p2Change}` }).where(eq(users.id, r2.id));
        }
      }

      await tx
        .insert(matches)
        .values({
          id: roomId,
          problemId: room.problemId,
          player1Id: p1User,
          player2Id: p2User,
          player1Name: room.player1Name || "Player 1",
          player2Name: room.player2Name || "Player 2",
          winnerId: p1Won ? p1User : p2Won ? p2User : null,
          winnerName: p1Won ? room.player1Name : p2Won ? room.player2Name : null,
          endReason: reason,
          mode: room.mode || "quick",
          level: levelOf(room.level),
          player1Score: Number(room.score1 || 0),
          player2Score: Number(room.score2 || 0),
          player1Language: room[`lang:${room.player1}`] || null,
          player2Language: room[`lang:${room.player2}`] || null,
          player1RatingChange: p1Change,
          player2RatingChange: p2Change,
          startedAt: new Date(Number(room.startedAt)),
        })
        .onConflictDoNothing();

      if (p1Change !== null) changes[room.player1] = p1Change;
      if (p2Change !== null) changes[room.player2] = p2Change;

      // XP and win streaks are saved in the same transaction, for rated matches only
      if (rated) {
        const sides = [
          { key: room.player1, userId: p1User as string, result: (p1Won ? "win" : p2Won ? "loss" : "draw") as MatchResult },
          { key: room.player2, userId: p2User as string, result: (p2Won ? "win" : p1Won ? "loss" : "draw") as MatchResult },
        ];
        for (const side of sides) {
          const gained = xpFor(side.result, battleFacts(room, side.key).solves, levelOf(room.level));
          const won = side.result === "win";
          const [row] = await tx
            .update(users)
            .set({
              xp: sql`${users.xp} + ${gained}`,
              winStreak: won ? sql`${users.winStreak} + 1` : 0,
              bestStreak: won ? sql`greatest(${users.bestStreak}, ${users.winStreak} + 1)` : sql`${users.bestStreak}`,
            })
            .where(eq(users.id, side.userId))
            .returning({ xp: users.xp, winStreak: users.winStreak, rating: users.rating });
          if (row) updated.push({ ...side, xp: row.xp, gained, winStreak: row.winStreak, rating: row.rating });
        }
      }
    });
  } catch (err) {
    console.error("Failed to record match:", err);
  }

  // Achievements are a bonus: a problem here never undoes the saved match
  for (const u of updated) {
    let newAchievements: Achievement[] = [];
    try {
      newAchievements = await achievementsForMatch({
        userId: u.userId,
        result: u.result,
        mode: room.mode || "quick",
        level: levelOf(room.level),
        winStreak: u.winStreak,
        xp: u.xp,
        facts: battleFacts(room, u.key),
      });
    } catch (err) {
      console.error("Failed to check achievements:", err);
    }
    progress[u.key] = {
      ...levelInfo(u.xp),
      xpGained: u.gained,
      leveledUp: levelInfo(u.xp).level > levelInfo(u.xp - u.gained).level,
      winStreak: u.winStreak,
      tier: tierOf(u.rating),
      newAchievements,
    };
  }

  return { ratingChanges: changes, progress };
}

async function endBattle(io: Server, roomId: string, winnerId: string | null, reason: EndReason) {
  // HSETNX: a battle can only end once, with one winner
  const claimed = await redis.hsetnx(roomKey(roomId), "winner", winnerId ?? "none");
  if (!claimed) return false;

  await redis.hset(roomKey(roomId), { status: "finished", endedReason: reason, endedAt: String(Date.now()) });
  clearTimer(roomId);

  const room = await redis.hgetall(roomKey(roomId));
  for (const id of [room.player1, room.player2]) {
    if (id) await redis.del(playerRoomKey(id));
    clearGrace(id);
  }

  const { ratingChanges, progress } = await recordMatch(roomId, room, winnerId, reason);

  io.to(roomId).emit("battle:end", { roomId, winnerId, reason, ratingChanges, progress, scores: scoresOf(room) });
  io.in(roomId).socketsLeave(roomId);
  console.log(`🏆 Battle ${roomId.slice(0, 8)} ended: ${reason}, winner ${winnerId ?? "none"} (${room.score1}-${room.score2} pts)`);
  return true;
}

// Admin "force end" for stuck battles: ends as a draw with no rating change
export async function adminEndBattle(io: Server, roomId: string) {
  const room = await redis.hgetall(roomKey(roomId));
  if (room.status !== "in_progress") return false;
  return endBattle(io, roomId, null, "admin");
}

export function registerBattle(io: Server, socket: Socket) {
  socket.on(
    "battle:submit",
    async (payload: { roomId?: string; language?: string; code?: string; answer?: string | number } = {}) => {
      const { roomId } = payload;

      if (!roomId) {
        socket.emit("battle:error", { message: "Invalid submission" });
        return;
      }

      const room = await redis.hgetall(roomKey(roomId));
      if (room.status !== "in_progress") {
        socket.emit("battle:error", { message: "This battle is not in progress" });
        return;
      }
      if (playerKey(socket) !== room.player1 && playerKey(socket) !== room.player2) {
        socket.emit("battle:error", { message: "You are not a player in this battle" });
        return;
      }

      const problem = await getProblemById(room.problemId);
      if (!problem) {
        socket.emit("battle:error", { message: "Problem not found" });
        return;
      }

      const roundIndex = room.round;
      const submittedAt = Date.now(); // points count from Submit, not from queue time
      // One answer per question in Marathon, and always for output and choice questions
      // (otherwise you could just try every option)
      const oneShot = room.mode === "marathon" || isInstantKind(problem.kind);
      const triedField = `r${roundIndex}:tried:${playerKey(socket)}`;
      if (oneShot && room[triedField]) {
        socket.emit("battle:error", { message: "You already used your answer for this question — wait for the next one" });
        return;
      }
      if (room[`round${roundIndex}Done`]) {
        socket.emit("battle:error", { message: "This round is over — next question coming up!" });
        return;
      }
      if (room[`r${roundIndex}:solved:${playerKey(socket)}`]) {
        socket.emit("battle:error", { message: "You already solved this one — waiting for your rival" });
        return;
      }

      const prepared = prepareSubmission(problem, payload);
      if (prepared.type === "error") {
        socket.emit("battle:error", { message: prepared.message });
        return;
      }

      // Only one submission at a time per player (lock auto-expires after 30s)
      const lockKey = `submitting:${roomId}:${playerKey(socket)}`;
      const gotLock = await redis.set(lockKey, "1", "EX", 30, "NX");
      if (!gotLock) {
        socket.emit("battle:error", { message: "Wait for your previous submission to finish" });
        return;
      }

      // One-answer questions: claim this player's answer atomically
      if (oneShot && !(await redis.hsetnx(roomKey(roomId), triedField, "1"))) {
        await redis.del(lockKey);
        socket.emit("battle:error", { message: "You already used your answer for this question — wait for the next one" });
        return;
      }

      if (prepared.type === "sandbox") {
        await redis.hset(roomKey(roomId), `lang:${playerKey(socket)}`, prepared.language); // for "favourite language" stats
      }

      try {
        socket.emit("battle:submission_queued");
        socket.to(roomId).emit("battle:opponent_submitted", { playerId: playerKey(socket) });

        let result: JudgeResult;
        if (prepared.type === "instant") {
          result = prepared.result;
        } else {
          const job = await submissionQueue.add("submit", {
            language: prepared.language,
            code: prepared.code,
            tests: problem.tests,
            roomId,
            playerId: playerKey(socket),
          });
          result = (await job.waitUntilFinished(submissionEvents, 60_000)) as JudgeResult;
        }

        socket.emit("battle:result", result);
        io.to(roomId).emit("battle:progress", {
          playerId: playerKey(socket),
          passed: result.passed,
          total: result.total,
          verdict: result.verdict,
          round: Number(roundIndex),
        });

        const index = Number(roundIndex);
        if (result.passed === result.total) {
          await awardSolve(io, roomId, index, playerKey(socket), submittedAt);
        } else if (oneShot) {
          await penalizeWrong(io, roomId, index, playerKey(socket));
        } else {
          await redis.hincrby(roomKey(roomId), `r${index}:wrong:${playerKey(socket)}`, 1);
        }
      } catch (err) {
        console.error("battle:submit failed:", err);
        if (oneShot) await redis.hdel(roomKey(roomId), triedField); // not the player's fault: give the answer back
        socket.emit("battle:error", { message: "Submission failed, please try again" });
      } finally {
        await redis.del(lockKey);
      }
    }
  );

  // Run code on custom input: not judged; the opponent only sees that you ran something
  socket.on(
    "battle:run",
    async (payload: { roomId?: string; language?: string; code?: string; answer?: string; input?: string } = {}) => {
      const { roomId } = payload;
      const input = typeof payload.input === "string" ? payload.input.slice(0, 10_000) : "";

      if (!roomId) {
        socket.emit("battle:error", { message: "Invalid run request" });
        return;
      }
      const room = await redis.hgetall(roomKey(roomId));
      if (room.status !== "in_progress" || (playerKey(socket) !== room.player1 && playerKey(socket) !== room.player2)) {
        socket.emit("battle:error", { message: "You can only run code during your battle" });
        return;
      }
      const problem = await getProblemById(room.problemId);
      const program = problem ? prepareRun(problem, payload) : null;
      if (!program) {
        socket.emit("battle:error", { message: "There is nothing to run for this question" });
        return;
      }

      const { count: runs } = await hit(`run:${playerKey(socket)}`, 60_000);
      if (runs > 30) {
        socket.emit("battle:error", { message: "Too many runs — wait a moment" });
        return;
      }

      const lockKey = `running:${roomId}:${playerKey(socket)}`;
      const gotLock = await redis.set(lockKey, "1", "EX", 20, "NX");
      if (!gotLock) {
        socket.emit("battle:error", { message: "Your previous run is still going" });
        return;
      }

      try {
        socket.to(roomId).emit("battle:opponent_ran", { playerId: playerKey(socket) });
        const job = await submissionQueue.add("run", {
          mode: "run", language: program.language, code: program.code, input, tests: [], roomId, playerId: playerKey(socket),
        });
        const result = await job.waitUntilFinished(submissionEvents, 60_000);
        socket.emit("battle:run_result", result);
      } catch (err) {
        console.error("battle:run failed:", err);
        socket.emit("battle:error", { message: "Run failed, please try again" });
      } finally {
        await redis.del(lockKey);
      }
    }
  );

  // Hints: up to 2 per question; each one lowers the points this player can win for it.
  // Only the player who asks sees the text; the rival only learns that a hint was used.
  socket.on("battle:hint", async (payload: { roomId?: string } = {}) => {
    const roomId = payload.roomId;
    if (!roomId) return;
    const me = playerKey(socket);
    const room = await redis.hgetall(roomKey(roomId));
    if (room.status !== "in_progress" || (me !== room.player1 && me !== room.player2)) {
      socket.emit("battle:error", { message: "Hints are only available during your battle" });
      return;
    }
    if (room[`r${room.round}:tried:${me}`]) {
      socket.emit("battle:error", { message: "You already used your answer for this question" });
      return;
    }
    const problem = await getProblemById(room.problemId);
    const available = Math.min(MAX_HINTS, problem?.hints.length ?? 0);
    if (!problem || available === 0) {
      socket.emit("battle:error", { message: "This question has no hints" });
      return;
    }

    const n = Number(await redis.eval(HINT_SCRIPT, 1, roomKey(roomId), room.round, me, String(available)));
    if (n < 0) {
      const message = n === -1 ? "No hints left for this question" : n === -3 ? "You already solved this one" : "This round is over";
      socket.emit("battle:error", { message });
      return;
    }
    socket.emit("battle:hint", {
      index: Number(room.round),
      number: n,
      text: problem.hints[n - 1],
      penalty: HINT_PENALTY,
      left: available - n,
    });
    socket.to(roomId).emit("battle:opponent_hint", { playerId: me, number: n });
  });

  // Quick emoji reactions to the rival, at most one every 1.5 seconds per player
  socket.on("battle:react", async (payload: { roomId?: string; emoji?: string } = {}) => {
    const { roomId, emoji } = payload;
    if (!roomId || typeof emoji !== "string" || !REACTIONS.includes(emoji)) return;
    const me = playerKey(socket);
    const [p1, p2, status] = await redis.hmget(roomKey(roomId), "player1", "player2", "status");
    if (status !== "in_progress" || (me !== p1 && me !== p2)) return;
    if (!(await redis.set(`react:${me}`, "1", "PX", REACTION_GAP_MS, "NX"))) return;
    io.to(roomId).emit("battle:reaction", { playerId: me, emoji });
  });

  // Give up on purpose
  socket.on("battle:forfeit", async (payload: { roomId?: string } = {}) => {
    const roomId = payload.roomId;
    if (!roomId) return;
    const room = await redis.hgetall(roomKey(roomId));
    if (room.status !== "in_progress") return;
    if (playerKey(socket) !== room.player1 && playerKey(socket) !== room.player2) return;
    const opponentId = room.player1 === playerKey(socket) ? room.player2 : room.player1;
    await endBattle(io, roomId, opponentId ?? null, "forfeit");
  });

  // Leaving mid-battle: hold the seat for a short time in case it was a refresh or a network blip
  socket.on("disconnect", async () => {
    const me = playerKey(socket);
    // Another tab of the same player may still be connected
    if ((await io.in(playerSocketRoom(me)).fetchSockets()).length > 0) return;

    const roomId = await redis.get(playerRoomKey(me));
    if (!roomId) return;
    const room = await redis.hgetall(roomKey(roomId));
    if (room.status !== "in_progress") return;

    await redis.hset(roomKey(roomId), `dc:${me}`, String(Date.now()));
    io.to(roomId).emit("battle:opponent_disconnected", { playerId: me, graceMs: GRACE_MS });
    clearGrace(me);
    graceTimers.set(me, setTimeout(() => void forfeitIfGone(io, roomId, me), GRACE_MS));
  });
}

async function forfeitIfGone(io: Server, roomId: string, key: string) {
  graceTimers.delete(key);
  const room = await redis.hgetall(roomKey(roomId));
  if (room.status !== "in_progress" || !room[`dc:${key}`]) return;
  const opponent = room.player1 === key ? room.player2 : room.player1;
  // If both players are gone, nobody wins
  const winner = opponent && !room[`dc:${opponent}`] ? opponent : null;
  await endBattle(io, roomId, winner, "forfeit");
}

// Called on every new connection: a player who comes back (refresh, new tab,
// reconnect) is put straight back into their running battle
export async function resumeBattle(socket: Socket) {
  const me = playerKey(socket);
  const roomId = await redis.get(playerRoomKey(me));
  if (!roomId) return;
  const room = await redis.hgetall(roomKey(roomId));
  if (room.status !== "in_progress" || (room.player1 !== me && room.player2 !== me)) return;

  clearGrace(me);
  const wasAway = await redis.hdel(roomKey(roomId), `dc:${me}`);
  await socket.join(roomId);
  if (wasAway) socket.to(roomId).emit("battle:opponent_reconnected", { playerId: me });

  const problem = await getProblemById(room.problemId);
  if (!problem) return;
  const index = Number(room.round);
  const mode: BattleMode = isBattleMode(room.mode) ? room.mode : "quick";
  const level = levelOf(room.level);
  const baseMs = roundMsFor(mode, level);
  const durationMs = Number(room.roundDurationMs) || baseMs;
  const solved = room[`r${index}:solved:${me}`];
  const failed = room[`r${index}:failed:${me}`];

  socket.emit("battle:resume", {
    battle: {
      roomId,
      mode,
      level,
      private: room.private === "1",
      players: [
        { id: room.player1, name: room.player1Name },
        { id: room.player2, name: room.player2Name },
      ],
      totalRounds: Number(room.totalRounds || 1),
      roundMs: baseMs,
      round: {
        index,
        problem: toPublicProblem(problem),
        endsAt: Number(room.roundEndsAt),
        durationMs,
        bonusMs: Math.max(0, durationMs - baseMs),
      },
    },
    scores: scoresOf(room),
    me: {
      solvedPoints: solved ? Number(solved) : null,
      failedPenalty: failed ? Number(failed) : null,
      attempted: Boolean(room[`r${index}:tried:${me}`]),
      hints: problem.hints.slice(0, Number(room[`r${index}:hints:${me}`] || 0)),
    },
    roundOver: Boolean(room[`round${index}Done`]),
  });
}
