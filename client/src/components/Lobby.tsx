"use client";

import Link from "next/link";
import { useState } from "react";
import type { User } from "@/lib/types";
import { AuthForm } from "./AuthForm";

interface LobbyProps {
  connected: boolean;
  queued: boolean;
  user: User | null;
  onFindMatch: (guestName: string) => void;
  onCancel: () => void;
  onAuth: (mode: "login" | "register", username: string, password: string) => Promise<void>;
  onLogout: () => void;
}

export function Lobby({ connected, queued, user, onFindMatch, onCancel, onAuth, onLogout }: LobbyProps) {
  const [guestName, setGuestName] = useState("");

  const findButton = (label: string) => (
    <button
      onClick={() => onFindMatch(guestName)}
      disabled={!connected}
      className="w-full rounded-lg bg-indigo-600 px-4 py-3 font-semibold hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-40"
    >
      {label}
    </button>
  );

  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-8 shadow-2xl">
        <h1 className="text-3xl font-bold tracking-tight">⚔️ Code Battle</h1>
        <p className="mt-2 text-slate-400">
          Real-time 1v1 coding duels. First to pass every test wins.
        </p>

        <div className="mt-4 flex items-center gap-2 text-sm text-slate-300">
          <span className={`h-2.5 w-2.5 rounded-full ${connected ? "bg-emerald-400" : "bg-red-500"}`} />
          {connected ? "Connected to server" : "Connecting to server..."}
        </div>

        {queued ? (
          <div className="mt-6 space-y-3">
            <div className="animate-pulse rounded-lg bg-indigo-500/10 px-4 py-3 text-center text-indigo-300">
              🔍 Looking for an opponent...
            </div>
            <button
              onClick={onCancel}
              className="w-full rounded-lg border border-slate-700 px-4 py-2 text-slate-300 hover:bg-slate-800"
            >
              Cancel
            </button>
          </div>
        ) : user ? (
          <div className="mt-6 space-y-4">
            <div className="flex items-center justify-between rounded-lg bg-slate-950 px-4 py-3">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-indigo-600 font-bold uppercase">
                  {user.username[0]}
                </div>
                <div>
                  <div className="font-semibold">{user.username}</div>
                  <div className="text-sm text-slate-400">⭐ Rating {user.rating}</div>
                </div>
              </div>
              <button onClick={onLogout} className="text-sm text-slate-400 hover:text-slate-200">
                Log out
              </button>
            </div>
            {findButton("Find match")}
          </div>
        ) : (
          <div className="mt-6 space-y-5">
            <AuthForm onAuth={onAuth} />

            <div className="flex items-center gap-3 text-xs uppercase text-slate-500">
              <div className="h-px flex-1 bg-slate-800" />
              or play as a guest
              <div className="h-px flex-1 bg-slate-800" />
            </div>

            <div className="space-y-3">
              <input
                value={guestName}
                onChange={(e) => setGuestName(e.target.value)}
                maxLength={20}
                placeholder="Guest name (optional)"
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 outline-none focus:border-indigo-500"
              />
              {findButton("Play as guest")}
            </div>
          </div>
        )}

        <div className="mt-6 flex justify-center gap-6 border-t border-slate-800 pt-4 text-sm">
          <Link href="/leaderboard" className="text-slate-400 hover:text-white">
            🏅 Leaderboard
          </Link>
          {user && (
            <Link href="/history" className="text-slate-400 hover:text-white">
              📜 Match history
            </Link>
          )}
        </div>
      </div>
    </main>
  );
}
