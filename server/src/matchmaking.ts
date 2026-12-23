import { randomUUID } from "crypto";
import type { Server, Socket } from "socket.io";
import { redis } from "./lib/redis";
import { hit } from "./lib/rateLimit";
import { playerKey, playerSocketRoom } from "./lib/playerKey";
import { isBattleMode, startBattle, type BattleMode } from "./battle/battle";
import type { AuthUser } from "./auth/jwt";
import { LEVEL_LIST, levelOf, type Level } from "./battle/levels";

// One queue per mode and level, so players only meet others who picked the same
const queueKey = (mode: BattleMode, level: Level) => `mm:queue:${mode}:${level}`;
export const ALL_QUEUES = (["quick", "marathon"] as BattleMode[]).flatMap((m) => LEVEL_LIST.map((l) => queueKey(m, l)));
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

export interface Seat {
  key: string;
  name: string;
  userId: string;
}

// Who this connection plays as: the account, or a guest with the chosen name
export function seatFor(socket: Socket, guestName?: string): Seat {
  const key = playerKey(socket);
  const user = socket.data.user as AuthUser | undefined;
  const name = user ? user.username : (guestName ?? "").trim().slice(0, 20) || `Guest-${key.slice(-4)}`;
  return { key, name, userId: user?.id ?? "" };
}

export async function leaveQueues(key: string) {
  for (const q of ALL_QUEUES) await redis.lrem(q, 0, key);
}

// Creates the battle room for two players (every tab of each player joins it) and starts the battle
export async function createMatch(io: Server, a: Seat, b: Seat, mode: BattleMode, level: Level, isPrivate = false) {
  const roomId = randomUUID();
  const players = [
    { id: a.key, name: a.name },
    { id: b.key, name: b.name },
  ];

  await redis.hset(`room:${roomId}`, {
    status: "ready",
    mode,
    level,
    private: isPrivate ? "1" : "0",
    player1: a.key,
    player2: b.key,
    player1Name: a.name,
    player2Name: b.name,
    player1UserId: a.userId,
    player2UserId: b.userId,
    createdAt: Date.now().toString(),
  });

  io.in([playerSocketRoom(a.key), playerSocketRoom(b.key)]).socketsJoin(roomId);
  io.to(roomId).emit("match:found", { roomId, players, mode, level, private: isPrivate });
  console.log(`⚔️  ${isPrivate ? "private " : ""}${level} ${mode} match: ${a.name} vs ${b.name} (room ${roomId.slice(0, 8)})`);

  await startBattle(io, roomId, players, mode, level);
}

export function registerMatchmaking(io: Server, socket: Socket) {
  const me = playerKey(socket);

  socket.on("queue:join", async (payload: { name?: string; mode?: string; level?: string } = {}) => {
    try {
      const { count } = await hit(`queue:${me}`, 60_000);
      if (count > 20) {
        socket.emit("queue:error", { message: "Slow down — too many queue requests. Try again in a minute." });
        return;
      }
      const mode: BattleMode = isBattleMode(payload.mode) ? payload.mode : "quick";
      const level = levelOf(payload.level);
      const seat = seatFor(socket, payload.name);

      await redis.hset(`player:${me}`, { name: seat.name, userId: seat.userId });
      await redis.expire(`player:${me}`, TTL_SECONDS);

      const others = ALL_QUEUES.filter((q) => q !== queueKey(mode, level));
      const opponentKey = (await redis.eval(
        JOIN_QUEUE_SCRIPT, 1 + others.length, queueKey(mode, level), ...others, me
      )) as string | null;

      if (!opponentKey) {
        socket.emit("queue:waiting", { message: "Looking for an opponent...", mode, level });
        console.log(`⏳ ${seat.name} is waiting in the ${level} ${mode} queue`);
        return;
      }

      const opponent = await redis.hgetall(`player:${opponentKey}`);
      await createMatch(io, { key: opponentKey, name: opponent.name || "Opponent", userId: opponent.userId ?? "" }, seat, mode, level);
    } catch (err) {
      console.error("queue:join failed:", err);
      socket.emit("queue:error", { message: "Could not join the queue" });
    }
  });

  socket.on("queue:leave", async () => {
    await leaveQueues(me);
    socket.emit("queue:left");
  });

  socket.on("disconnect", async () => {
    // Only clean up when the player has no other tab open
    if ((await io.in(playerSocketRoom(me)).fetchSockets()).length > 0) return;
    await leaveQueues(me);
    await redis.del(`player:${me}`);
  });
}
