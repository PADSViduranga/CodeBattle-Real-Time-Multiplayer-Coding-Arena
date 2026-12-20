"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { fetchMe } from "@/lib/auth";
import { fetchLeaderboard } from "@/lib/stats";
import type { LeaderboardEntry } from "@/lib/types";

const MEDALS: Record<number, string> = { 1: "🥇", 2: "🥈", 3: "🥉" };

export default function LeaderboardPage() {
  const [rows, setRows] = useState<LeaderboardEntry[] | null>(null);
  const [me, setMe] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchLeaderboard().then(setRows).catch((e: Error) => setError(e.message));
    void fetchMe().then((u) => setMe(u?.username ?? null));
  }, []);

  return (
    <main className="mx-auto max-w-3xl p-6">
      <Link href="/play" className="text-sm text-slate-400 hover:text-white">
        ← Back to lobby
      </Link>
      <h1 className="mt-4 text-3xl font-bold">🏅 Leaderboard</h1>
      <p className="mt-1 text-slate-400">Top 20 players by ELO rating</p>

      {error && <p className="mt-6 rounded-lg bg-red-500/10 p-4 text-red-300">{error}</p>}
      {!rows && !error && <p className="mt-6 animate-pulse text-slate-400">Loading...</p>}
      {rows && rows.length === 0 && (
        <p className="mt-6 text-slate-400">No ranked players yet. Be the first!</p>
      )}

      {rows && rows.length > 0 && (
        <div className="mt-6 overflow-hidden rounded-xl border border-slate-800">
          <table className="w-full text-left">
            <thead className="bg-slate-900 text-sm text-slate-400">
              <tr>
                <th className="px-4 py-3">Rank</th>
                <th className="px-4 py-3">Player</th>
                <th className="px-4 py-3 text-right">Rating</th>
                <th className="px-4 py-3 text-right">Wins</th>
                <th className="px-4 py-3 text-right">Games</th>
                <th className="px-4 py-3 text-right">Win rate</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr
                  key={r.username}
                  className={`border-t border-slate-800 ${r.username === me ? "bg-indigo-500/10" : ""}`}
                >
                  <td className="px-4 py-3 font-mono">{MEDALS[r.rank] ?? `#${r.rank}`}</td>
                  <td className="px-4 py-3 font-semibold">
                    {r.username}
                    {r.username === me && <span className="ml-2 text-xs text-indigo-300">(you)</span>}
                  </td>
                  <td className="px-4 py-3 text-right font-mono font-bold">{r.rating}</td>
                  <td className="px-4 py-3 text-right">{r.wins}</td>
                  <td className="px-4 py-3 text-right">{r.gamesPlayed}</td>
                  <td className="px-4 py-3 text-right text-slate-400">
                    {r.gamesPlayed ? `${Math.round((r.wins / r.gamesPlayed) * 100)}%` : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </main>
  );
}
