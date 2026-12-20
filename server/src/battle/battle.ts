import type { Server, Socket } from "socket.io";
import { redis } from "../lib/redis";
import { db } from "../db";
import { matches } from "../db/schema";
import { getProblemById, getRandomProblem } from "../db/problemsRepo";
import { submissionQueue, submissionEvents } from "../queue/submissionQueue";
import { isLanguageId } from "../sandbox/languages";
import { toPublicProblem } from "./problems";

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

async function saveMatch(
  roomId: string,
  room: Record<string, string>,
  winnerSocketId: string | null,
  reason: EndReason
) {
  const p1Won = winnerSocketId !== null && winnerSocketId === room.player1;
  const p2Won = winnerSocketId !== null && winnerSocketId === room.player2;

  try {
    await db
      .insert(matches)
      .values({
        id: roomId,
        problemId: room.problemId,
        player1Id: room.player1UserId || null,
        player2Id: room.player2UserId || null,
        player1Name: room.player1Name || "Player 1",
        player2Name: room.player2Name || "Player 2",
        winnerId: p1Won ? room.player1UserId || null : p2Won ? room.player2UserId || null : null,
        winnerName: p1Won ? room.player1Name : p2Won ? room.player2Name : null,
        endReason: reason,
        startedAt: new Date(Number(room.startedAt)),
      })
      .onConflictDoNothing();
  } catch (err) {
    // A database problem should never crash a live battle
    console.error("Failed to save match:", err);
  }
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

  io.to(roomId).emit("battle:end", { roomId, winnerId, reason });
  io.in(roomId).socketsLeave(roomId);
  console.log(`🏆 Battle ${roomId.slice(0, 8)} ended: ${reason}, winner ${winnerId ?? "none"}`);

  await saveMatch(roomId, room, winnerId, reason);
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
        const result = await job.waitUntilFinished(submissionEvents, 60_000);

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
