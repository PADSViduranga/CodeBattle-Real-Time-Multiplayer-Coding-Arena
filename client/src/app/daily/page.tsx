"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import type { Socket } from "socket.io-client";
import { AppNav } from "@/components/AppNav";
import { SoloScreen } from "@/components/SoloScreen";
import { clearToken, fetchMe } from "@/lib/auth";
import { fetchDaily, formatDuration } from "@/lib/daily";
import { getSocket, reconnectSocket } from "@/lib/socket";
import { useMounted } from "@/lib/useMounted";
import { LANGUAGE_LABELS, getPreferredLanguage } from "@/lib/prefs";
import type { DailyBoard, User } from "@/lib/types";

export default function DailyPage() {
  const mounted = useMounted();
  const [socket] = useState<Socket | null>(() => (typeof window === "undefined" ? null : getSocket()));
  const [user, setUser] = useState<User | null | undefined>(undefined); // undefined = still loading
  const [board, setBoard] = useState<DailyBoard | null>(null);
  const [language] = useState(getPreferredLanguage);

  const loadBoard = useCallback(() => {
    fetchDaily().then(setBoard).catch(() => setBoard(null));
  }, []);

  useEffect(() => {
    void fetchMe().then(setUser);
    loadBoard();
  }, [loadBoard]);

  const logout = () => {
    clearToken();
    setUser(null);
    reconnectSocket();
  };

  if (!mounted) return <div className="min-h-screen bg-ground" />;

  return (
    <div className="min-h-screen bg-ground">
      <AppNav active="daily" user={user ?? null} onLogout={logout} />
      <main className="mx-auto max-w-[1400px] px-6 pb-14 pt-8">
        <div className="mb-6">
          <h1 className="font-display text-[44px] font-bold leading-none">Daily Challenge 📅</h1>
          <p className="mt-2 text-lg text-muted">
            One Intermediate problem a day, the same for everyone. Your clock starts when you open it. +25 XP and a daily streak.
          </p>
        </div>

        <div className="flex flex-wrap items-start gap-6">
          <div className="min-w-0 flex-[999_1_720px]">
            {user === undefined ? (
              <p className="cb-pulse font-extrabold text-muted">Loading…</p>
            ) : user === null ? (
              <div className="rounded-3xl border-[3px] border-ink bg-white p-8 shadow-chunky">
                <h2 className="font-display text-2xl font-semibold">Log in to play</h2>
                <p className="mt-2 font-bold text-muted">The Daily Challenge saves your time to today&apos;s leaderboard, so it needs an account.</p>
                <Link href="/play" className="mt-4 inline-block font-extrabold underline">Log in or sign up on the Play page</Link>
              </div>
            ) : (
              socket && <SoloScreen kind="daily" socket={socket} initialLanguage={language} onSolved={loadBoard} />
            )}
          </div>

          <aside className="min-w-0 flex-[1_1_300px] rounded-3xl border-[3px] border-ink bg-white p-6 shadow-chunky">
            <h2 className="font-display text-2xl font-semibold">Today&apos;s fastest</h2>
            <p className="mt-1 text-sm font-bold text-muted">
              {board ? `${board.day} · ${board.solvers} solved` : "Loading…"}
            </p>
            {board && board.leaderboard.length === 0 && <p className="mt-4 font-bold text-muted">Nobody yet. Be the first!</p>}
            <ol className="mt-4 flex flex-col gap-2">
              {board?.leaderboard.map((r) => {
                const me = r.username === user?.username;
                return (
                  <li key={r.username} className={`flex items-center gap-3 rounded-xl border-2 px-3 py-2 font-extrabold ${me ? "border-ink bg-green-tint" : "border-transparent"}`}>
                    <span className="w-7 font-display text-lg">{r.rank}</span>
                    <span className="min-w-0 flex-1 truncate">{r.username}{me ? " (you)" : ""}</span>
                    <span className="text-xs text-muted">{LANGUAGE_LABELS[r.language] ?? r.language}{r.hintsUsed ? ` · 💡${r.hintsUsed}` : ""}</span>
                    <span className="font-code">{formatDuration(r.timeMs)}</span>
                  </li>
                );
              })}
            </ol>
          </aside>
        </div>
      </main>
    </div>
  );
}
