import { randomUUID } from "crypto";
import type { Server, Socket } from "socket.io";
import { redis } from "./lib/redis";
import { hit } from "./lib/rateLimit";
import { isBattleMode, startBattle, type BattleMode } from "./battle/battle";
import type { AuthUser } from "./auth/jwt";

const queueKey = (mode: BattleMode) => `mm:queue:${mode}`;
const ALL_QUEUES = [queueKey("quick"), queueKey("marathon")];
const TTL_SECONDS = 60 * 60;

// Runs atomically inside Redis: leave every queue, then either take a waiting
// opponent from this mode's queue or wait in it. KEYS[1] = this mode's queue.
const JOIN_QUEUE_SCRIPT = `
  local me = ARGV[1]
  for i = 1, #KEYS do
    redis.call('LREM', KEYS[i], 0, me)
  end
  local opponent = redis.call('LPOP', KEYS[1])
  if opponent then
    return opponent
  end
  redis.call('RPUSH', KEYS[1], me)
  return false
`;

export function registerMatchmaking(io: Server, socket: Socket) {
  socket.on("queue:join", async (payload: { name?: string; mode?: string } = {}) => {
    try {
      const { count } = await hit(`queue:${socket.id}`, 60_000);
      if (count > 20) {
        socket.emit("queue:error", { message: "Slow down — too many queue requests. Try again in a minute." });
        return;
      }
      const mode: BattleMode = isBattleMode(payload.mode) ? payload.mode : "quick";
      const user = socket.data.user as AuthUser | undefined;
      const guestName = (payload.name ?? "").trim().slice(0, 20) || `Guest-${socket.id.slice(0, 4)}`;
      const name = user ? user.username : guestName;

      await redis.hset(`player:${socket.id}`, { name, userId: user?.id ?? "" });
      await redis.expire(`player:${socket.id}`, TTL_SECONDS);

      const others = ALL_QUEUES.filter((q) => q !== queueKey(mode));
      const opponentId = (await redis.eval(
        JOIN_QUEUE_SCRIPT, 1 + others.length, queueKey(mode), ...others, socket.id
      )) as string | null;

      if (!opponentId) {
        socket.emit("queue:waiting", { message: "Looking for an opponent...", mode });
        console.log(`⏳ ${name} is waiting in the ${mode} queue`);
        return;
      }

      const opponent = await redis.hgetall(`player:${opponentId}`);
      const opponentName = opponent.name || "Opponent";
      const roomId = randomUUID();
      const players = [
        { id: opponentId, name: opponentName },
        { id: socket.id, name },
      ];

      await redis.hset(`room:${roomId}`, {
        status: "ready",
        mode,
        player1: opponentId,
        player2: socket.id,
        player1Name: opponentName,
        player2Name: name,
        player1UserId: opponent.userId ?? "",
        player2UserId: user?.id ?? "",
        createdAt: Date.now().toString(),
      });

      io.in([socket.id, opponentId]).socketsJoin(roomId);
      io.to(roomId).emit("match:found", { roomId, players, mode });
      console.log(`⚔️  ${mode} match: ${opponentName} vs ${name} (room ${roomId.slice(0, 8)})`);

      await startBattle(io, roomId, players, mode);
    } catch (err) {
      console.error("queue:join failed:", err);
      socket.emit("queue:error", { message: "Could not join the queue" });
    }
  });

  socket.on("queue:leave", async () => {
    for (const q of ALL_QUEUES) await redis.lrem(q, 0, socket.id);
    socket.emit("queue:left");
  });

  socket.on("disconnect", async () => {
    for (const q of ALL_QUEUES) await redis.lrem(q, 0, socket.id);
    await redis.del(`player:${socket.id}`);
  });
}
