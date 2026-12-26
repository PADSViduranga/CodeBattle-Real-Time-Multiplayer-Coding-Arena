import { passwordResetRouter } from "./auth/passwordReset";
import express, { type ErrorRequestHandler, type Request } from "express";
import cors from "cors";
import { createServer } from "http";
import { Server } from "socket.io";
import { config } from "./config";
import { redis } from "./lib/redis";
import { registerMatchmaking } from "./matchmaking";
import { registerBattle, resumeBattle } from "./battle/battle";
import { registerFriends } from "./friends";
import { registerSolo, soloRouter } from "./solo";
import { assignPlayerKey, playerKey, playerSocketRoom } from "./lib/playerKey";
import { startSubmissionWorker } from "./queue/worker";
import { authRouter } from "./auth/routes";
import { verifyToken, type AuthUser } from "./auth/jwt";
import { blockBanned, loadAccount } from "./auth/guards";
import { rateLimit } from "./lib/rateLimit";
import { adminRouter } from "./admin/routes";
import { setIo } from "./lib/io";
import { accountRouter } from "./account/routes";
import { profileRouter } from "./stats/profile";
import { statsRouter } from "./stats/routes";

// HTTP API (Express)
const app = express();
app.use(cors({ origin: config.clientUrl }));
app.use(express.json({ limit: "100kb" }));

// Behind a reverse proxy in production, set TRUST_PROXY=1 so req.ip is the visitor's real IP
if (process.env.TRUST_PROXY) app.set("trust proxy", Number(process.env.TRUST_PROXY));

// ---------- Abuse protection: Redis rate limits ----------
const byIp = (req: Request) => req.ip ?? "unknown";
const byIpAndAccount = (req: Request) => {
  const body = (req.body ?? {}) as { identifier?: unknown; username?: unknown };
  const who = String(body.identifier ?? body.username ?? "").toLowerCase().slice(0, 254);
  return `${byIp(req)}:${who}`;
};
app.use("/api", rateLimit({ name: "api", max: 300, windowMs: 60_000, key: byIp }));
app.use("/api/auth/login", rateLimit({ name: "login", max: 10, windowMs: 15 * 60_000, key: byIpAndAccount }));
app.use("/api/auth/register", rateLimit({ name: "register", max: 5, windowMs: 60 * 60_000, key: byIp }));
app.use(["/api/auth/resend-verification", "/api/auth/forgot-password"],
  rateLimit({ name: "mail", max: 10, windowMs: 60 * 60_000, key: byIp }));

// Banned users' saved logins stop working on every API call
app.use("/api", blockBanned);

app.get("/health", async (_req, res) => {
  const redisStatus = await redis.ping().catch(() => "down");
  res.json({ status: "ok", redis: redisStatus, uptime: process.uptime(), battleKinds: config.battleKinds });
});

app.use("/api/auth", authRouter);
app.use("/api/auth", passwordResetRouter);
app.use("/api", statsRouter);
app.use("/api/admin", adminRouter);
app.use("/api/account", rateLimit({ name: "account", max: 30, windowMs: 15 * 60_000, key: byIp }), accountRouter);
app.use("/api", profileRouter);
app.use("/api", soloRouter);

const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  console.error("Unhandled error:", err);
  res.status(500).json({ error: "Something went wrong" });
};
app.use(errorHandler);

// WebSocket server (Socket.IO)
const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: { origin: config.clientUrl },
});
setIo(io);

// Optional login over WebSocket: valid token = logged-in user, no token = guest
io.use((socket, next) => {
  const token = socket.handshake.auth?.token;
  if (typeof token === "string" && token.length > 0) {
    const user = verifyToken(token);
    if (!user) return next(new Error("Invalid or expired token"));
    socket.data.user = user;
  }
  next();
});

// Banned accounts can't connect to battles
io.use(async (socket, next) => {
  const user = socket.data.user as AuthUser | undefined;
  if (!user) return next();
  const account = await loadAccount(user.id).catch(() => null);
  if (account?.deletedAt) return next(new Error("Invalid or expired token"));
  if (account?.bannedAt) return next(new Error("Account banned"));
  next();
});

// Every connection gets a stable player id (see lib/playerKey.ts)
io.use((socket, next) => {
  assignPlayerKey(socket);
  next();
});

io.on("connection", (socket) => {
  void socket.join(playerSocketRoom(playerKey(socket)));
  const who = socket.data.user ? `user ${socket.data.user.username}` : "guest";
  console.log(`🔌 Connected: ${socket.id} (${who})`);

  socket.emit("welcome", {
    message: "Connected to Code Battle server",
    id: playerKey(socket),
    user: socket.data.user ?? null,
  });

  registerMatchmaking(io, socket);
  registerBattle(io, socket);
  registerFriends(io, socket);
  registerSolo(io, socket);
  void resumeBattle(socket);

  socket.on("disconnect", (reason) => {
    console.log(`❌ Disconnected: ${socket.id} (${reason})`);
  });
});

// Code-execution worker (max SANDBOX_CONCURRENCY containers at once)
startSubmissionWorker();

httpServer.listen(config.port, () => {
  console.log(`🚀 Code Battle server running on http://localhost:${config.port}`);
});
