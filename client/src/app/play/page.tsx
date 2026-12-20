"use client";

import { useCallback, useEffect, useState } from "react";
import type { Socket } from "socket.io-client";
import { getSocket, reconnectSocket } from "@/lib/socket";
import { authenticate, clearToken, fetchMe } from "@/lib/auth";
import { getPreferredLanguage, setPreferredLanguage } from "@/lib/prefs";
import type { BattleEnd, BattleStart, LanguageId, User } from "@/lib/types";
import { Splash } from "@/components/Splash";
import { Lobby } from "@/components/Lobby";
import { Searching } from "@/components/Searching";
import { BattleScreen } from "@/components/BattleScreen";
import { VersusIntro } from "@/components/VersusIntro";
import { ResultScreen } from "@/components/ResultScreen";

type Phase = "splash" | "lobby" | "queued" | "versus" | "battle" | "ended";

export default function PlayPage() {
  const [socket, setSocket] = useState<Socket | null>(null);
  const [connected, setConnected] = useState(false);
  const [myId, setMyId] = useState<string | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [phase, setPhase] = useState<Phase>("splash");
  const [splashTimedOut, setSplashTimedOut] = useState(false);
  const [language, setLanguage] = useState<LanguageId>("python");
  const [guestName, setGuestName] = useState("");
  const [battle, setBattle] = useState<BattleStart | null>(null);
  const [end, setEnd] = useState<BattleEnd | null>(null);

  // Restore login and language preference
  useEffect(() => {
    void fetchMe().then(setUser);
    setLanguage(getPreferredLanguage());
    // Don't keep people on the splash forever if the server is down
    const t = setTimeout(() => setSplashTimedOut(true), 5000);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    const s = getSocket();
    setSocket(s);

    const onConnect = () => {
      setConnected(true);
      setMyId(s.id ?? null);
    };
    const onDisconnect = () => {
      setConnected(false);
      setBattle(null);
      setPhase((p) => (p === "splash" ? p : "lobby"));
    };
    const onConnectError = (err: Error) => {
      if (err.message === "Invalid or expired token") {
        clearToken();
        setUser(null);
        s.connect();
      }
    };
    const onWaiting = () => setPhase("queued");
    const onStart = (b: BattleStart) => {
      setBattle(b);
      setEnd(null);
      setPhase("versus");
    };
    const onEnd = (e: BattleEnd) => {
      setEnd(e);
      setPhase("ended");
      void fetchMe().then(setUser);
    };

    if (s.connected) onConnect();
    s.on("connect", onConnect);
    s.on("disconnect", onDisconnect);
    s.on("connect_error", onConnectError);
    s.on("queue:waiting", onWaiting);
    s.on("battle:start", onStart);
    s.on("battle:end", onEnd);
    return () => {
      s.off("connect", onConnect);
      s.off("disconnect", onDisconnect);
      s.off("connect_error", onConnectError);
      s.off("queue:waiting", onWaiting);
      s.off("battle:start", onStart);
      s.off("battle:end", onEnd);
    };
  }, []);

  const finishSplash = useCallback(() => setPhase("lobby"), []);
  const startBattle = useCallback(() => setPhase("battle"), []);

  const handleAuth = async (mode: "login" | "register", username: string, password: string) => {
    const u = await authenticate(mode, username, password);
    setUser(u);
    reconnectSocket();
  };

  const logout = () => {
    clearToken();
    setUser(null);
    reconnectSocket();
  };

  const chooseLanguage = (l: LanguageId) => {
    setLanguage(l);
    setPreferredLanguage(l);
  };

  const findMatch = () => {
    socket?.emit("queue:join", { name: guestName });
    setPhase("queued");
  };

  const cancel = () => {
    socket?.emit("queue:leave");
    setPhase("lobby");
  };

  if (phase === "splash") {
    return <Splash ready={connected || splashTimedOut} onDone={finishSplash} />;
  }

  if (phase === "queued") {
    return <Searching user={user} guestName={guestName} language={language} onCancel={cancel} />;
  }

  if (phase === "versus" && battle && myId) {
    return <VersusIntro battle={battle} myId={myId} onDone={startBattle} />;
  }

  if (phase === "battle" && battle && socket && myId) {
    return <BattleScreen key={battle.roomId} battle={battle} myId={myId} socket={socket} initialLanguage={language} />;
  }

  if (phase === "ended" && end) {
    return (
      <ResultScreen
        end={end}
        myId={myId}
        loggedIn={user !== null}
        problemTitle={battle?.problem.title}
        rivalName={battle?.players.find((p) => p.id !== myId)?.name}
        onPlayAgain={() => {
          setBattle(null);
          setEnd(null);
          setPhase("lobby");
        }}
      />
    );
  }

  return (
    <Lobby
      connected={connected}
      user={user}
      language={language}
      guestName={guestName}
      onGuestName={setGuestName}
      onLanguage={chooseLanguage}
      onFindMatch={findMatch}
      onAuth={handleAuth}
      onLogout={logout}
    />
  );
}
