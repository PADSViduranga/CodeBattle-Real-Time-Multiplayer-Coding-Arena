import type { Server, Socket } from "socket.io";
import { asc, eq, inArray, sql } from "drizzle-orm";
import { redis } from "../lib/redis";
import { db } from "../db";
import { matches, users } from "../db/schema";
import { getProblemById, getRandomProblem } from "../db/problemsRepo";
import { submissionQueue, submissionEvents } from "../queue/submissionQueue";
import { isLanguageId } from "../sandbox/languages";
import { ratingChange } from "../rating/elo";
import { toPublicProblem } from "./problems";
import type { JudgeResult } from "../sandbox/judge";

const BATTLE_DURATION_MS = 10 * 60 * 1000; // 10 minutes
const TTL_SECONDS = 60 * 60;

const roomKey = (roomId: string) => `room:${roomId}`;
const playerRoomKey = (socketId: string) => `player-room:${socketId}`;
const timers = new Map<string, NodeJS.Timeout>();

export interface BattlePlayer {
  id: string;
  name: string;
}

type EndReason = "solved" | "time_up" | "forfeit";

export async function startBattle(io: Server, roomId: string, players: BattlePlayer[]) {
  const problem = await getRandomProblem();
  if (!problem) {
    io.to(roomId).emit("battle:error", { message: "No problems available. Run npm run db:seed." });
    io.in(roomId).socketsLeave(roomId);
    return;
  }

  const startedAt = Date.now();
  const endsAt = startedAt + BATTLE_DURATION_MS;

  await redis.hset(roomKey(roomId), {
    status: "in_progress",
    problemId: problem.id,
    startedAt: String(startedAt),
    endsAt: String(endsAt),
  });
  for (const p of players) {
    await redis.set(playerRoomKey(p.id), roomId, "EX", TTL_SECONDS);
  }

  io.to(roomId).emit("battle:start", {
    roomId,
    players,
    problem: toPublicProblem(problem),
    endsAt,
  });

  timers.set(
    roomId,
    setTimeout(() => void endBattle(io, roomId, null, "time_up"), BATTLE_DURATION_MS)
  );
  console.log(`🏁 Battle started in room ${roomId.slice(0, 8)}: "${problem.title}"`);
}

// Saves the match and (if both players have accounts) updates ELO ratings,
// all in ONE transaction. Returns rating changes keyed by socket id.
async function recordMatch(
  roomId: string,
  room: Record<string, string>,
  winnerSocketId: string | null,
  reason: EndReason
): Promise<Record<string, number>> {
  const p1User = room.player1UserId || null;
  const p2User = room.player2UserId || null;
  const p1Won = winnerSocketId !== null && winnerSocketId === room.player1;
  const p2Won = winnerSocketId !== null && winnerSocketId === room.player2;
  const rated = p1User !== null && p2User !== null && p1User !== p2User;
  const changes: Record<string, number> = {};

  try {
    await db.transaction(async (tx) => {
      let p1Change: number | null = null;
      let p2Change: number | null = null;

      if (rated) {
        // Lock both rows (always in the same order to avoid deadlocks), so two
        // battles finishing at once can't overwrite each other's rating updates.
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
          player1RatingChange: p1Change,
          player2RatingChange: p2Change,
          startedAt: new Date(Number(room.startedAt)),
        })
        .onConflictDoNothing();

      if (p1Change !== null) changes[room.player1] = p1Change;
      if (p2Change !== null) changes[room.player2] = p2Change;
    });
  } catch (err) {
    // A database problem should never crash a live battle
    console.error("Failed to record match:", err);
  }

  return changes;
}

async function endBattle(io: Server, roomId: string, winnerId: string | null, reason: EndReason) {
  // HSETNX is atomic: only the FIRST caller can set "winner",
  // so a battle can never have two winners or end twice.
  const claimed = await redis.hsetnx(roomKey(roomId), "winner", winnerId ?? "none");
  if (!claimed) return false;

  await redis.hset(roomKey(roomId), {
    status: "finished",
    endedReason: reason,
    endedAt: String(Date.now()),
  });

  clearTimeout(timers.get(roomId));
  timers.delete(roomId);

  const room = await redis.hgetall(roomKey(roomId));
  for (const id of [room.player1, room.player2]) {
    if (id) await redis.del(playerRoomKey(id));
  }

  const ratingChanges = await recordMatch(roomId, room, winnerId, reason);

  io.to(roomId).emit("battle:end", { roomId, winnerId, reason, ratingChanges });
  io.in(roomId).socketsLeave(roomId);
  console.log(`🏆 Battle ${roomId.slice(0, 8)} ended: ${reason}, winner ${winnerId ?? "none"}`);
  return true;
}

export function registerBattle(io: Server, socket: Socket) {
  socket.on(
    "battle:submit",
    async (payload: { roomId?: string; language?: string; code?: string } = {}) => {
      const { roomId, language, code } = payload;

      if (!roomId || !language || typeof code !== "string") {
        socket.emit("battle:error", { message: "Invalid submission" });
        return;
      }
      if (!isLanguageId(language)) {
        socket.emit("battle:error", { message: `Unsupported language: ${language}` });
        return;
      }

      const room = await redis.hgetall(roomKey(roomId));
      if (room.status !== "in_progress") {
        socket.emit("battle:error", { message: "This battle is not in progress" });
        return;
      }
      if (socket.id !== room.player1 && socket.id !== room.player2) {
        socket.emit("battle:error", { message: "You are not a player in this battle" });
        return;
      }

      const problem = await getProblemById(room.problemId);
      if (!problem) {
        socket.emit("battle:error", { message: "Problem not found" });
        return;
      }

      // Only one submission at a time per player (lock auto-expires after 30s)
      const lockKey = `submitting:${roomId}:${socket.id}`;
      const gotLock = await redis.set(lockKey, "1", "EX", 30, "NX");
      if (!gotLock) {
        socket.emit("battle:error", { message: "Wait for your previous submission to finish" });
        return;
      }

      try {
        socket.emit("battle:submission_queued");
        socket.to(roomId).emit("battle:opponent_submitted", { playerId: socket.id });

        const job = await submissionQueue.add("submit", {
          language,
          code,
          tests: problem.tests,
          roomId,
          playerId: socket.id,
        });
        const result = (await job.waitUntilFinished(submissionEvents, 60_000)) as JudgeResult;

        socket.emit("battle:result", result);
        io.to(roomId).emit("battle:progress", {
          playerId: socket.id,
          passed: result.passed,
          total: result.total,
          verdict: result.verdict,
        });

        if (result.passed === result.total) {
          await endBattle(io, roomId, socket.id, "solved");
        }
      } catch (err) {
        console.error("battle:submit failed:", err);
        socket.emit("battle:error", { message: "Submission failed, please try again" });
      } finally {
        await redis.del(lockKey);
      }
    }
  );

  // Run code on custom input: not judged; the opponent only sees that you ran something
  socket.on(
    "battle:run",
    async (payload: { roomId?: string; language?: string; code?: string; input?: string } = {}) => {
      const { roomId, language, code } = payload;
      const input = typeof payload.input === "string" ? payload.input.slice(0, 10_000) : "";

      if (!roomId || !language || typeof code !== "string" || !isLanguageId(language)) {
        socket.emit("battle:error", { message: "Invalid run request" });
        return;
      }
      const room = await redis.hgetall(roomKey(roomId));
      if (room.status !== "in_progress" || (socket.id !== room.player1 && socket.id !== room.player2)) {
        socket.emit("battle:error", { message: "You can only run code during your battle" });
        return;
      }

      const lockKey = `running:${roomId}:${socket.id}`;
      const gotLock = await redis.set(lockKey, "1", "EX", 20, "NX");
      if (!gotLock) {
        socket.emit("battle:error", { message: "Your previous run is still going" });
        return;
      }

      try {
        socket.to(roomId).emit("battle:opponent_ran", { playerId: socket.id });
        const job = await submissionQueue.add("run", {
          mode: "run", language, code, input, tests: [], roomId, playerId: socket.id,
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

  // Give up on purpose
  socket.on("battle:forfeit", async (payload: { roomId?: string } = {}) => {
    const roomId = payload.roomId;
    if (!roomId) return;
    const room = await redis.hgetall(roomKey(roomId));
    if (room.status !== "in_progress") return;
    if (socket.id !== room.player1 && socket.id !== room.player2) return;
    const opponentId = room.player1 === socket.id ? room.player2 : room.player1;
    await endBattle(io, roomId, opponentId ?? null, "forfeit");
  });

  // Leaving mid-battle = forfeit
  socket.on("disconnect", async () => {
    const roomId = await redis.get(playerRoomKey(socket.id));
    if (!roomId) return;

    const room = await redis.hgetall(roomKey(roomId));
    if (room.status !== "in_progress") return;

    const opponentId = room.player1 === socket.id ? room.player2 : room.player1;
    await endBattle(io, roomId, opponentId ?? null, "forfeit");
  });
}
