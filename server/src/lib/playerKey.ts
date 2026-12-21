import type { Socket } from "socket.io";

// Stable id for a player across reconnects: "u:<account id>" for logged-in players,
// "g:<guest id>" for guests whose browser sent one, otherwise the connection id
export const playerKey = (socket: Socket): string => socket.data.playerKey as string;

// Socket.IO room holding every open connection (tab) of one player
export const playerSocketRoom = (key: string) => `pk:${key}`;

export function assignPlayerKey(socket: Socket) {
  const user = socket.data.user as { id: string } | undefined;
  const guestId = socket.handshake.auth?.guestId;
  if (user) socket.data.playerKey = `u:${user.id}`;
  else if (typeof guestId === "string" && /^[a-zA-Z0-9-]{8,64}$/.test(guestId)) socket.data.playerKey = `g:${guestId}`;
  else socket.data.playerKey = socket.id;
}
