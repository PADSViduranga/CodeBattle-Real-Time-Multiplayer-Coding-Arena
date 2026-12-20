import express from "express";
import cors from "cors";
import { createServer } from "http";
import { Server } from "socket.io";
import { config } from "./config";
import { redis } from "./lib/redis";
import { registerMatchmaking } from "./matchmaking";
import { registerBattle } from "./battle/battle";
import { startSubmissionWorker } from "./queue/worker";

// HTTP API (Express)
const app = express();
app.use(cors({ origin: config.clientUrl }));
app.use(express.json());

app.get("/health", async (_req, res) => {
  const redisStatus = await redis.ping().catch(() => "down");
  res.json({ status: "ok", redis: redisStatus, uptime: process.uptime() });
});

// WebSocket server (Socket.IO)
const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: { origin: config.clientUrl },
});

io.on("connection", (socket) => {
  console.log(`🔌 Player connected: ${socket.id}`);

  socket.emit("welcome", {
    message: "Connected to Code Battle server",
    id: socket.id,
  });

  registerMatchmaking(io, socket);
  registerBattle(io, socket);

  socket.on("disconnect", (reason) => {
    console.log(`❌ Player disconnected: ${socket.id} (${reason})`);
  });
});

// Code-execution worker (max SANDBOX_CONCURRENCY containers at once)
startSubmissionWorker();

httpServer.listen(config.port, () => {
  console.log(`🚀 Code Battle server running on http://localhost:${config.port}`);
});
