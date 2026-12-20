"use client";

import { useEffect, useState } from "react";
import type { Socket } from "socket.io-client";
import { getSocket } from "@/lib/socket";
import type { BattleEnd, BattleStart } from "@/lib/types";
import { Lobby } from "@/components/Lobby";
import { BattleScreen } from "@/components/BattleScreen";

type Phase = "lobby" | "queued" | "battle" | "ended";

const REASON_TEXT: Record<BattleEnd["reason"], string> = {
  solved: "solved the problem first",
  time_up: "time ran out",
  forfeit: "opponent left the battle",
};

export default function Home() {
  const [socket, setSocket] = useState<Socket | null>(null);
  const [connected, setConnected] = useState(false);
  const [myId, setMyId] = useState<string | null>(null);
  const [phase, setPhase] = useState<Phase>("lobby");
  const [battle, setBattle] = useState<BattleStart | null>(null);
  const [end, setEnd] = useState<BattleEnd | null>(null);

  useEffect(() => {
    const s = getSocket();
    setSocket(s);

    const onConnect = () => {
      setConnected(true);
      setMyId(s.id ?? null);
    };
    const onDisconnect = () => {
      setConnected(false);
      setPhase("lobby");
      setBattle(null);
    };
    const onWaiting = () => setPhase("queued");
    const onStart = (b: BattleStart) => {
      setBattle(b);
      setEnd(null);
      setPhase("battle");
    };
    const onEnd = (e: BattleEnd) => {
      setEnd(e);
      setPhase("ended");
    };

    if (s.connected) onConnect();
    s.on("connect", onConnect);
    s.on("disconnect", onDisconnect);
    s.on("queue:waiting", onWaiting);
    s.on("battle:start", onStart);
    s.on("battle:end", onEnd);
    return () => {
      s.off("connect", onConnect);
      s.off("disconnect", onDisconnect);
      s.off("queue:waiting", onWaiting);
      s.off("battle:start", onStart);
      s.off("battle:end", onEnd);
    };
  }, []);

  const findMatch = (name: string) => {
    socket?.emit("queue:join", { name });
    setPhase("queued");
  };

  const cancel = () => {
    socket?.emit("queue:leave");
    setPhase("lobby");
  };

  if (phase === "battle" && battle && socket && myId) {
    return <BattleScreen key={battle.roomId} battle={battle} myId={myId} socket={socket} />;
  }

  if (phase === "ended" && end) {
    const won = end.winnerId === myId;
    const draw = end.winnerId === null;
    return (
      <main className="flex min-h-screen items-center justify-center p-6">
        <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-8 text-center shadow-2xl">
          <div className="text-6xl">{draw ? "🤝" : won ? "🏆" : "💀"}</div>
          <h1 className="mt-4 text-3xl font-bold">{draw ? "Draw" : won ? "You won!" : "You lost"}</h1>
          <p className="mt-2 text-slate-400">{draw ? "Time ran out" : won ? `You ${REASON_TEXT[end.reason]}` : `Your opponent ${REASON_TEXT[end.reason]}`}</p>
          <button
            onClick={() => {
              setBattle(null);
              setEnd(null);
              setPhase("lobby");
            }}
            className="mt-6 w-full rounded-lg bg-indigo-600 px-4 py-3 font-semibold hover:bg-indigo-500"
          >
            Play again
          </button>
        </div>
      </main>
    );
  }

  return (
    <Lobby
      connected={connected}
      queued={phase === "queued"}
      onFindMatch={findMatch}
      onCancel={cancel}
    />
  );
}
