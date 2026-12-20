"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { fetchMe } from "@/lib/auth";
import { fetchMyMatches } from "@/lib/stats";
import type { MatchHistoryItem, User } from "@/lib/types";

const RESULT_STYLE = {
  win: "bg-emerald-500/15 text-emerald-300",
  loss: "bg-red-500/15 text-red-300",
  draw: "bg-slate-500/15 text-slate-300",
};

const REASON = { solved: "solved", time_up: "time up", forfeit: "forfeit" };

export default function HistoryPage() {
  const [user, setUser] = useState<User | null | undefined>(undefined); // undefined = still loading
  const [rows, setRows] = useState<MatchHistoryItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void fetchMe().then((u) => {
      setUser(u);
      if (u) fetchMyMatches().then(setRows).catch((e: Error) => setError(e.message));
    });
  }, []);

  return (
    <main className="mx-auto max-w-3xl p-6">
      <Link href="/play" className="text-sm text-slate-400 hover:text-white">
        ← Back to lobby
      </Link>
      <h1 className="mt-4 text-3xl font-bold">📜 Match history</h1>
      {user && (
        <p className="mt-1 text-slate-400">
          {user.username} · ⭐ Rating {user.rating}
        </p>
      )}

      {user === undefined && <p className="mt-6 animate-pulse text-slate-400">Loading...</p>}
      {user === null && (
        <p className="mt-6 text-slate-400">
          <Link href="/play" className="text-indigo-300 underline">Log in</Link> to see your match history.
        </p>
      )}
      {error && <p className="mt-6 rounded-lg bg-red-500/10 p-4 text-red-300">{error}</p>}
      {user && rows && rows.length === 0 && (
        <p className="mt-6 text-slate-400">No matches yet. Go win one!</p>
      )}

      {rows && rows.length > 0 && (
        <ul className="mt-6 space-y-3">
          {rows.map((m) => (
            <li
              key={m.id}
              className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900 px-4 py-3"
            >
              <div>
                <div className="font-semibold">
                  vs {m.opponent}
                  <span className="ml-2 text-sm font-normal text-slate-400">· {m.problem}</span>
                </div>
                <div className="text-xs text-slate-500">
                  {new Date(m.endedAt).toLocaleString()} · {REASON[m.endReason]}
                </div>
              </div>
              <div className="flex items-center gap-3">
                <span className={`rounded px-2 py-1 text-xs font-bold uppercase ${RESULT_STYLE[m.result]}`}>
                  {m.result}
                </span>
                <span
                  className={`w-14 text-right font-mono font-bold ${
                    m.ratingChange === null
                      ? "text-slate-500"
                      : m.ratingChange >= 0
                        ? "text-emerald-400"
                        : "text-red-400"
                  }`}
                >
                  {m.ratingChange === null ? "—" : `${m.ratingChange >= 0 ? "+" : ""}${m.ratingChange}`}
                </span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
