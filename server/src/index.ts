import "dotenv/config";
import express from "express";
import cors from "cors";
import { createServer } from "http";
import { Server } from "socket.io";

const PORT = Number(process.env.PORT) || 4000;
const CLIENT_URL = process.env.CLIENT_URL || "http://localhost:3000";

// HTTP API (Express)
const app = express();
app.use(cors({ origin: CLIENT_URL }));
app.use(express.json());

app.get("/health", (_req, res) => {
  res.json({ status: "ok", uptime: process.uptime() });
});

// WebSocket server (Socket.IO) shares the same HTTP server
const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: { origin: CLIENT_URL },
});

io.on("connection", (socket) => {
  console.log(`🔌 Player connected: ${socket.id}`);

  socket.emit("welcome", {
    message: "Connected to Code Battle server",
    id: socket.id,
  });

  socket.on("ping:client", (data) => {
    socket.emit("pong:server", { received: data, at: Date.now() });
  });

  socket.on("disconnect", (reason) => {
    console.log(`❌ Player disconnected: ${socket.id} (${reason})`);
  });
});

httpServer.listen(PORT, () => {
  console.log(`🚀 Code Battle server running on http://localhost:${PORT}`);
});
