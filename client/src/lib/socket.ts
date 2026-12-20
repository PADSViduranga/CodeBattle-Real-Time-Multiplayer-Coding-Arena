import { io, type Socket } from "socket.io-client";
import { getToken } from "./auth";

const URL = process.env.NEXT_PUBLIC_SERVER_URL ?? "http://localhost:4000";

// One shared connection for the whole app (browser only)
let socket: Socket | null = null;

export function getSocket(): Socket {
  if (!socket) {
    socket = io(URL, {
      // Called on every (re)connect, so it always sends the latest token
      auth: (cb) => cb({ token: getToken() ?? "" }),
    });
  }
  return socket;
}

// Reconnect after login/logout so the server sees the new identity
export function reconnectSocket() {
  const s = getSocket();
  s.disconnect();
  s.connect();
}
