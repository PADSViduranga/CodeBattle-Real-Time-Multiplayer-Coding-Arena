import { passwordResetRouter } from "./auth/passwordReset";
import express, { type ErrorRequestHandler } from "express";
import cors from "cors";
import { createServer } from "http";
import { Server } from "socket.io";
import { config } from "./config";
import { redis } from "./lib/redis";
import { registerMatchmaking } from "./matchmaking";
import { registerBattle } from "./battle/battle";
import { startSubmissionWorker } from "./queue/worker";
import { authRouter } from "./auth/routes";
import { verifyToken } from "./auth/jwt";
import { statsRouter } from "./stats/routes";

// HTTP API (Express)
const app = express();
app.use(cors({ origin: config.clientUrl }));
app.use(express.json({ limit: "100kb" }));

app.get("/health", async (_req, res) => {
  const redisStatus = await redis.ping().catch(() => "down");
  res.json({ status: "ok", redis: redisStatus, uptime: process.uptime() });
});

app.use("/api/auth", authRouter);
app.use("/api/auth", passwordResetRouter);
app.use("/api", statsRouter);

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

io.on("connection", (socket) => {
  const who = socket.data.user ? `user ${socket.data.user.username}` : "guest";
  console.log(`🔌 Connected: ${socket.id} (${who})`);

  socket.emit("welcome", {
    message: "Connected to Code Battle server",
    id: socket.id,
    user: socket.data.user ?? null,
  });

  registerMatchmaking(io, socket);
  registerBattle(io, socket);

  socket.on("disconnect", (reason) => {
    console.log(`❌ Disconnected: ${socket.id} (${reason})`);
  });
});

// Code-execution worker (max SANDBOX_CONCURRENCY containers at once)
startSubmissionWorker();

httpServer.listen(config.port, () => {
  console.log(`🚀 Code Battle server running on http://localhost:${config.port}`);
});
