"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Socket } from "socket.io-client";
import { getPlayerId, getSocket, reconnectSocket } from "@/lib/socket";
import { clearToken, fetchMe } from "@/lib/auth";
import { getGuestName, saveGuestName, startGuest } from "@/lib/guest";
import { useRouter } from "next/navigation";
import {
  getPreferredLanguage, getPreferredLevel, getPreferredMode, setPreferredLanguage, setPreferredLevel, setPreferredMode,
} from "@/lib/prefs";
import { sfx } from "@/lib/sound";
import type {
  BattleEnd, BattleMode, BattleResume, Level, BattleStart, LanguageId, ResumeState,
  RoundEnd, RoundFailed, RoundInfo, RoundSolved, RoundStart, User,
} from "@/lib/types";
import { Splash } from "@/components/Splash";
import { Lobby } from "@/components/Lobby";
import { Searching } from "@/components/Searching";
import { FriendRoom } from "@/components/FriendRoom";
import { VersusIntro } from "@/components/VersusIntro";
import { BattleScreen } from "@/components/BattleScreen";
import { ResultScreen } from "@/components/ResultScreen";

type Phase = "splash" | "lobby" | "queued" | "hosting" | "versus" | "battle" | "ended";

export default function PlayPage() {
  // One shared connection, created in the browser only (the first screen is the splash,
  // so nothing below depends on it during server rendering)
  const [socket] = useState<Socket | null>(() => (typeof window === "undefined" ? null : getSocket()));
  const [connected, setConnected] = useState(() => socket?.connected ?? false);
  const [myId, setMyId] = useState<string | null>(() => (socket?.connected ? getPlayerId() : null));
  const [user, setUser] = useState<User | null>(null);
  const [phase, setPhase] = useState<Phase>("splash");
  const [splashTimedOut, setSplashTimedOut] = useState(false);
  const [language, setLanguage] = useState<LanguageId>(getPreferredLanguage);
  const [mode, setMode] = useState<BattleMode>(getPreferredMode);
  const [level, setLevel] = useState<Level>(getPreferredLevel);
  const [guestName, setGuestName] = useState(getGuestName);
  const router = useRouter();
  const [battle, setBattle] = useState<BattleStart | null>(null);
  const [round, setRound] = useState<RoundInfo | null>(null);
  const [scores, setScores] = useState<Record<string, number>>({});
  const [roundEnd, setRoundEnd] = useState<RoundEnd | null>(null);
  const [end, setEnd] = useState<BattleEnd | null>(null);
  const [resume, setResume] = useState<ResumeState | null>(null);
  const [hostCode, setHostCode] = useState<string | null>(null);
  const [hostExpiresAt, setHostExpiresAt] = useState(0);
  const [roomError, setRoomError] = useState<string | null>(null);
  const pendingJoin = useRef<string | null>(null);

  useEffect(() => {
    void fetchMe().then(setUser);
    // Don't keep people on the splash forever if the server is down
    const t = setTimeout(() => setSplashTimedOut(true), 5000);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    if (!socket) return;
    const s = socket;

    // An invite link looks like /play?join=K7QX2M: join as soon as we're connected
    pendingJoin.current = new URLSearchParams(window.location.search).get("join")?.toUpperCase() ?? null;
    const joinPending = () => {
      const code = pendingJoin.current;
      if (!code) return;
      pendingJoin.current = null;
      s.emit("room:join", { code });
      window.history.replaceState(null, "", "/play");
    };

    const onConnect = () => setConnected(true);
    // The server tells us our player id, which stays the same after a refresh
    const onWelcome = (w: { id: string }) => {
      setMyId(w.id);
      joinPending();
    };
    const onDisconnect = () => {
      setConnected(false);
      // In a battle the server keeps our seat for 20 seconds, so stay on the battle screen
      setPhase((p) => (p === "battle" || p === "versus" || p === "splash" || p === "ended" ? p : "lobby"));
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
      setResume(null);
      setHostCode(null);
      setPhase("versus");
    };
    const onResume = (r: BattleResume) => {
      setBattle(r.battle);
      setRound(r.battle.round);
      setScores(r.scores);
      setRoundEnd(null);
      setEnd(null);
      setResume({ index: r.battle.round.index, ...r.me });
      setPhase("battle");
    };
    const onRoomCreated = (r: { code: string; expiresAt: number }) => {
      setHostCode(r.code);
      setHostExpiresAt(r.expiresAt);
      setRoomError(null);
      setPhase("hosting");
    };
    const onRoomError = (e: { message: string }) => {
      setRoomError(e.message);
      setPhase((p) => (p === "hosting" ? "lobby" : p));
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

    s.on("connect", onConnect);
    s.on("welcome", onWelcome);
    s.on("disconnect", onDisconnect);
    s.on("connect_error", onConnectError);
    s.on("queue:waiting", onWaiting);
    s.on("room:created", onRoomCreated);
    s.on("room:error", onRoomError);
    s.on("battle:start", onStart);
    s.on("battle:resume", onResume);
    s.on("battle:round_solved", onRoundSolved);
    s.on("battle:round_failed", onRoundFailed);
    s.on("battle:round_end", onRoundEnd);
    s.on("battle:round_start", onRoundStart);
    s.on("battle:end", onEnd);
    if (s.connected) joinPending();
    return () => {
      s.off("connect", onConnect);
      s.off("welcome", onWelcome);
      s.off("disconnect", onDisconnect);
      s.off("connect_error", onConnectError);
      s.off("queue:waiting", onWaiting);
      s.off("room:created", onRoomCreated);
      s.off("room:error", onRoomError);
      s.off("battle:start", onStart);
      s.off("battle:resume", onResume);
      s.off("battle:round_solved", onRoundSolved);
      s.off("battle:round_failed", onRoundFailed);
      s.off("battle:round_end", onRoundEnd);
      s.off("battle:round_start", onRoundStart);
      s.off("battle:end", onEnd);
    };
  }, [socket]);

  const finishSplash = useCallback(() => setPhase("lobby"), []);
  const startBattle = useCallback(() => setPhase("battle"), []);

  const handleLoggedIn = (u: User) => {
    setUser(u);
    reconnectSocket();
    router.push("/home");
  };

  // Saves the guest name so it is remembered next time
  const changeGuestName = (name: string) => {
    setGuestName(name);
    saveGuestName(name);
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

  const chooseLevel = (l: Level) => {
    setLevel(l);
    setPreferredLevel(l);
  };

  const findMatch = () => {
    setRoomError(null);
    // Playing without an account starts a guest session
    if (!user) startGuest();
    socket?.emit("queue:join", { name: guestName, mode, level });
    setPhase("queued");
  };

  const cancel = () => {
    socket?.emit("queue:leave");
    setPhase("lobby");
  };

  const createRoom = () => {
    setRoomError(null);
    socket?.emit("room:create", { name: guestName, mode, level });
  };

  const joinRoom = (code: string) => {
    setRoomError(null);
    socket?.emit("room:join", { code, name: guestName });
  };

  const cancelRoom = () => {
    socket?.emit("room:cancel");
    setHostCode(null);
    setPhase("lobby");
  };

  if (phase === "splash") {
    return <Splash ready={connected || splashTimedOut} onDone={finishSplash} />;
  }

  if (phase === "queued") {
    return <Searching user={user} guestName={guestName} language={language} mode={mode} level={level} onCancel={cancel} />;
  }

  if (phase === "hosting" && hostCode) {
    return <FriendRoom code={hostCode} expiresAt={hostExpiresAt} mode={mode} level={level} onCancel={cancelRoom} />;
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
        resume={resume}
        connected={connected}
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
        friendly={battle?.private ?? false}
        progress={myId ? end.progress?.[myId] : undefined}
        onPlayAgain={() => {
          setBattle(null);
          setRound(null);
          setEnd(null);
          setRoundEnd(null);
          setResume(null);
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
      level={level}
      onLevel={chooseLevel}
      guestName={guestName}
      onGuestName={changeGuestName}
      onLanguage={chooseLanguage}
      onMode={chooseMode}
      onFindMatch={findMatch}
      onCreateRoom={createRoom}
      onJoinRoom={joinRoom}
      roomError={roomError}
      onLoggedIn={handleLoggedIn}
      onLogout={logout}
    />
  );
}
