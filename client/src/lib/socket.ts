import { io, type Socket } from "socket.io-client";
import { getToken } from "./auth";

const URL = process.env.NEXT_PUBLIC_SERVER_URL ?? "http://localhost:4000";

// One shared connection for the whole app (browser only)
let socket: Socket | null = null;
let playerId: string | null = null;
const GUEST_KEY = "codebattle_guest_id";

// A random id kept in this browser, so a guest can rejoin a battle after a refresh
function getGuestId(): string {
  try {
    let id = localStorage.getItem(GUEST_KEY);
    if (!id) {
      id = crypto.randomUUID();
      localStorage.setItem(GUEST_KEY, id);
    }
    return id;
  } catch {
    return "";
  }
}

// Our player id as the server sees it (sent in the "welcome" event)
export function getPlayerId(): string | null {
  return playerId;
}

export function getSocket(): Socket {
  if (!socket) {
    socket = io(URL, {
      // Called on every (re)connect, so it always sends the latest token
      auth: (cb) => cb({ token: getToken() ?? "", guestId: getGuestId() }),
    });
    socket.on("welcome", (w: { id: string }) => {
      playerId = w.id;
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
