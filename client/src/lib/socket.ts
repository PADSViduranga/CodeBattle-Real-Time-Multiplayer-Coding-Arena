import { io, type Socket } from "socket.io-client";

// One shared connection for the whole app (browser only)
let socket: Socket | null = null;

export function getSocket(): Socket {
  if (!socket) {
    socket = io(process.env.NEXT_PUBLIC_SERVER_URL ?? "http://localhost:4000");
  }
  return socket;
}
