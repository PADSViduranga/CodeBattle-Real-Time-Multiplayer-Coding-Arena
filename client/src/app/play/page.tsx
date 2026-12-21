"use client";

import { useCallback, useEffect, useState } from "react";
import type { Socket } from "socket.io-client";
import { getSocket, reconnectSocket } from "@/lib/socket";
import { clearToken, fetchMe } from "@/lib/auth";
import { getPreferredLanguage, getPreferredMode, setPreferredLanguage, setPreferredMode } from "@/lib/prefs";
import { sfx } from "@/lib/sound";
import type { BattleEnd, BattleMode, BattleStart, LanguageId, RoundEnd, RoundFailed, RoundInfo, RoundSolved, RoundStart, User } from "@/lib/types";
import { Splash } from "@/components/Splash";
import { Lobby } from "@/components/Lobby";
import { Searching } from "@/components/Searching";
import { VersusIntro } from "@/components/VersusIntro";
import { BattleScreen } from "@/components/BattleScreen";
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
  const [mode, setMode] = useState<BattleMode>("quick");
  const [guestName, setGuestName] = useState("");
  const [battle, setBattle] = useState<BattleStart | null>(null);
  const [round, setRound] = useState<RoundInfo | null>(null);
  const [scores, setScores] = useState<Record<string, number>>({});
  const [roundEnd, setRoundEnd] = useState<RoundEnd | null>(null);
  const [end, setEnd] = useState<BattleEnd | null>(null);

  useEffect(() => {
    void fetchMe().then(setUser);
    setLanguage(getPreferredLanguage());
    setMode(getPreferredMode());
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
      if (err.message === "Invalid or expired token" || err.message === "Account banned") {
        clearToken();
        setUser(null);
        s.connect();
      }
    };
    const onWaiting = () => setPhase("queued");
    const onStart = (b: BattleStart) => {
      setBattle(b);
      setRound(b.round);
      setScores({});
      setRoundEnd(null);
      setEnd(null);
      setPhase("versus");
    };
    const onRoundSolved = (r: RoundSolved) => setScores(r.scores);
    const onRoundFailed = (r: RoundFailed) => setScores(r.scores);
    const onRoundEnd = (e: RoundEnd) => {
      setRoundEnd(e);
      setScores(e.scores);
    };
    const onRoundStart = (r: RoundStart) => {
      setRound(r.round);
      setScores(r.scores);
      setRoundEnd(null);
      sfx("go");
    };
    const onEnd = (e: BattleEnd) => {
      setEnd(e);
      if (e.scores) setScores(e.scores);
      setPhase("ended");
      void fetchMe().then(setUser);
    };

    if (s.connected) onConnect();
    s.on("connect", onConnect);
    s.on("disconnect", onDisconnect);
    s.on("connect_error", onConnectError);
    s.on("queue:waiting", onWaiting);
    s.on("battle:start", onStart);
    s.on("battle:round_solved", onRoundSolved);
    s.on("battle:round_failed", onRoundFailed);
    s.on("battle:round_end", onRoundEnd);
    s.on("battle:round_start", onRoundStart);
    s.on("battle:end", onEnd);
    return () => {
      s.off("connect", onConnect);
      s.off("disconnect", onDisconnect);
      s.off("connect_error", onConnectError);
      s.off("queue:waiting", onWaiting);
      s.off("battle:start", onStart);
      s.off("battle:round_solved", onRoundSolved);
    s.off("battle:round_failed", onRoundFailed);
      s.off("battle:round_end", onRoundEnd);
      s.off("battle:round_start", onRoundStart);
      s.off("battle:end", onEnd);
    };
  }, []);

  const finishSplash = useCallback(() => setPhase("lobby"), []);
  const startBattle = useCallback(() => setPhase("battle"), []);

  const handleLoggedIn = (u: User) => {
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

  const chooseMode = (m: BattleMode) => {
    setMode(m);
    setPreferredMode(m);
  };

  const findMatch = () => {
    socket?.emit("queue:join", { name: guestName, mode });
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
    return <Searching user={user} guestName={guestName} language={language} mode={mode} onCancel={cancel} />;
  }

  if (phase === "versus" && battle && myId) {
    return <VersusIntro battle={battle} myId={myId} onDone={startBattle} />;
  }

  if (phase === "battle" && battle && round && socket && myId) {
    return (
      <BattleScreen
        key={battle.roomId}
        battle={battle}
        round={round}
        scores={scores}
        roundEnd={roundEnd}
        myId={myId}
        socket={socket}
        initialLanguage={language}
      />
    );
  }

  if (phase === "ended" && end) {
    const rivalId = battle?.players.find((p) => p.id !== myId)?.id;
    return (
      <ResultScreen
        end={end}
        myId={myId}
        loggedIn={user !== null}
        mode={battle?.mode ?? "quick"}
        problemTitle={round?.problem.title}
        rivalName={battle?.players.find((p) => p.id !== myId)?.name}
        myScore={myId ? scores[myId] ?? 0 : 0}
        rivalScore={rivalId ? scores[rivalId] ?? 0 : 0}
        onPlayAgain={() => {
          setBattle(null);
          setRound(null);
          setEnd(null);
          setRoundEnd(null);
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
      mode={mode}
      guestName={guestName}
      onGuestName={setGuestName}
      onLanguage={chooseLanguage}
      onMode={chooseMode}
      onFindMatch={findMatch}
      onLoggedIn={handleLoggedIn}
      onLogout={logout}
    />
  );
}
