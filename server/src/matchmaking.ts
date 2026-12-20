import { randomUUID } from "crypto";
import type { Server, Socket } from "socket.io";
import { redis } from "./lib/redis";

const QUEUE_KEY = "mm:queue";
const TTL_SECONDS = 60 * 60; // room and player data expire after 1 hour

// Runs atomically inside Redis: either take a waiting opponent or join the queue.
// No other command can run in the middle, so two players can never grab the same opponent.
const JOIN_QUEUE_SCRIPT = `
  local queue = KEYS[1]
  local me = ARGV[1]
  redis.call('LREM', queue, 0, me)
  local opponent = redis.call('LPOP', queue)
  if opponent then
    return opponent
  end
  redis.call('RPUSH', queue, me)
  return false
`;

export function registerMatchmaking(io: Server, socket: Socket) {
  socket.on("queue:join", async (payload: { name?: string } = {}) => {
    try {
      const name =
        (payload.name ?? "").trim().slice(0, 20) || `Player-${socket.id.slice(0, 4)}`;
      socket.data.name = name;

      await redis.hset(`player:${socket.id}`, { name });
      await redis.expire(`player:${socket.id}`, TTL_SECONDS);

      const opponentId = (await redis.eval(
        JOIN_QUEUE_SCRIPT, 1, QUEUE_KEY, socket.id
      )) as string | null;

      if (!opponentId) {
        socket.emit("queue:waiting", { message: "Looking for an opponent..." });
        console.log(`⏳ ${name} is waiting in the queue`);
        return;
      }

      const opponentName = (await redis.hget(`player:${opponentId}`, "name")) ?? "Opponent";
      const roomId = randomUUID();

      await redis.hset(`room:${roomId}`, {
        status: "ready",
        player1: opponentId,
        player2: socket.id,
        createdAt: Date.now().toString(),
      });
      await redis.expire(`room:${roomId}`, TTL_SECONDS);

      // Put both players' sockets into the same Socket.IO room
      io.in([socket.id, opponentId]).socketsJoin(roomId);

      io.to(roomId).emit("match:found", {
        roomId,
        players: [
          { id: opponentId, name: opponentName },
          { id: socket.id, name },
        ],
      });
      console.log(`⚔️  Match: ${opponentName} vs ${name} (room ${roomId.slice(0, 8)})`);
    } catch (err) {
      console.error("queue:join failed:", err);
      socket.emit("queue:error", { message: "Could not join the queue" });
    }
  });

  socket.on("queue:leave", async () => {
    await redis.lrem(QUEUE_KEY, 0, socket.id);
    socket.emit("queue:left");
  });

  socket.on("disconnect", async () => {
    await redis.lrem(QUEUE_KEY, 0, socket.id);
    await redis.del(`player:${socket.id}`);
  });
}
