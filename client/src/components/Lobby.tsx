"use client";

import { useState } from "react";

interface LobbyProps {
  connected: boolean;
  queued: boolean;
  onFindMatch: (name: string) => void;
  onCancel: () => void;
}

export function Lobby({ connected, queued, onFindMatch, onCancel }: LobbyProps) {
  const [name, setName] = useState("");

  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-8 shadow-2xl">
        <h1 className="text-3xl font-bold tracking-tight">⚔️ Code Battle</h1>
        <p className="mt-2 text-slate-400">
          Real-time 1v1 coding duels. First to pass every test wins.
        </p>

        <div className="mt-6 flex items-center gap-2 text-sm text-slate-300">
          <span className={`h-2.5 w-2.5 rounded-full ${connected ? "bg-emerald-400" : "bg-red-500"}`} />
          {connected ? "Connected to server" : "Connecting to server..."}
        </div>

        <label className="mt-6 block text-sm text-slate-400" htmlFor="name">
          Your name
        </label>
        <input
          id="name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={20}
          disabled={queued}
          placeholder="e.g. Sachi"
          className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 outline-none focus:border-indigo-500 disabled:opacity-50"
        />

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
        ) : (
          <button
            onClick={() => onFindMatch(name)}
            disabled={!connected}
            className="mt-6 w-full rounded-lg bg-indigo-600 px-4 py-3 font-semibold hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-40"
          >
            Find match
          </button>
        )}
      </div>
    </main>
  );
}
