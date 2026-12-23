import { randomBytes } from "crypto";
import type { Server, Socket } from "socket.io";
import { redis } from "./lib/redis";
import { hit } from "./lib/rateLimit";
import { playerKey, playerSocketRoom } from "./lib/playerKey";
import { isBattleMode, type BattleMode } from "./battle/battle";
import { createMatch, leaveQueues, seatFor, type Seat } from "./matchmaking";
import { levelOf, type Level } from "./battle/levels";

// No 0/O or 1/I, so codes are easy to read out loud
const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const INVITE_TTL_SECONDS = 10 * 60;

const inviteKey = (code: string) => `invite:${code}`;
const hostingKey = (key: string) => `hosting:${key}`;

function newCode() {
  return Array.from(randomBytes(6), (b) => CODE_CHARS[b % CODE_CHARS.length]).join("");
}

type Invite = Seat & { mode: BattleMode; level: Level };

async function dropInvite(key: string) {
  const code = await redis.get(hostingKey(key));
  if (code) await redis.del(inviteKey(code));
  await redis.del(hostingKey(key));
}

export function registerFriends(io: Server, socket: Socket) {
  const me = playerKey(socket);

  // Host: make a private room and get a code to share
  socket.on("room:create", async (payload: { name?: string; mode?: string; level?: string } = {}) => {
    const { count } = await hit(`room:${me}`, 60_000);
    if (count > 10) {
      socket.emit("room:error", { message: "Slow down — try again in a minute." });
      return;
    }
    const mode: BattleMode = isBattleMode(payload.mode) ? payload.mode : "quick";
    const level = levelOf(payload.level);
    const invite: Invite = { ...seatFor(socket, payload.name), mode, level };

    await leaveQueues(me);
    await dropInvite(me);

    let code = "";
    for (let i = 0; i < 5 && !code; i++) {
      const candidate = newCode();
      const saved = await redis.set(inviteKey(candidate), JSON.stringify(invite), "EX", INVITE_TTL_SECONDS, "NX");
      if (saved) code = candidate;
    }
    if (!code) {
      socket.emit("room:error", { message: "Couldn't create a room, please try again" });
      return;
    }
    await redis.set(hostingKey(me), code, "EX", INVITE_TTL_SECONDS);
    socket.emit("room:created", { code, mode, level, expiresAt: Date.now() + INVITE_TTL_SECONDS * 1000 });
  });

  // Friend: join with the code. GETDEL makes each code usable exactly once.
  socket.on("room:join", async (payload: { code?: string; name?: string } = {}) => {
    const { count } = await hit(`room:${me}`, 60_000);
    if (count > 10) {
      socket.emit("room:error", { message: "Slow down — try again in a minute." });
      return;
    }
    const code = String(payload.code ?? "").trim().toUpperCase();
    if (!/^[A-Z0-9]{6}$/.test(code)) {
      socket.emit("room:error", { message: "Room codes are 6 letters and numbers" });
      return;
    }

    const raw = await redis.getdel(inviteKey(code));
    if (!raw) {
      socket.emit("room:error", { message: "That code doesn't exist or has expired" });
      return;
    }
    const host = JSON.parse(raw) as Invite;

    if (host.key === me) {
      await redis.set(inviteKey(code), raw, "EX", INVITE_TTL_SECONDS);
      socket.emit("room:error", { message: "That's your own room — send the code to a friend" });
      return;
    }
    const hostOnline = (await io.in(playerSocketRoom(host.key)).fetchSockets()).length > 0;
    if (!hostOnline) {
      socket.emit("room:error", { message: "Your friend has left. Ask them for a new code." });
      return;
    }

    await redis.del(hostingKey(host.key));
    await leaveQueues(me);
    await createMatch(io, host, seatFor(socket, payload.name), host.mode, levelOf(host.level), true);
  });

  socket.on("room:cancel", async () => {
    await dropInvite(me);
    socket.emit("room:cancelled");
  });

  socket.on("disconnect", async () => {
    // A host who leaves (with no other tab open) closes their room
    if ((await io.in(playerSocketRoom(me)).fetchSockets()).length > 0) return;
    await dropInvite(me);
  });
}
