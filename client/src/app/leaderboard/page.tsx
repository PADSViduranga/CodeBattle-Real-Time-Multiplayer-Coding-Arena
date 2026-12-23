"use client";

import Link from "next/link";

import { useEffect, useState } from "react";
import { AppNav } from "@/components/AppNav";
import { clearToken, fetchMe } from "@/lib/auth";
import { fetchLeaderboard } from "@/lib/stats";
import { TIER_STYLE } from "@/lib/prefs";
import type { LeaderboardEntry, User } from "@/lib/types";

const PODIUM = [
  { place: 2, height: "h-[120px]", block: "bg-[#E3E8DF]", avatar: "bg-green", size: "h-[84px] w-[84px] text-[40px]", delay: "cb-d3", text: "text-[56px]" },
  { place: 1, height: "h-[170px]", block: "bg-sun", avatar: "bg-sun", size: "h-[100px] w-[100px] text-[48px]", delay: "cb-d1", text: "text-[72px]" },
  { place: 3, height: "h-[90px]", block: "bg-rival", avatar: "bg-rival", size: "h-[84px] w-[84px] text-[40px]", delay: "cb-d5", text: "text-[48px]" },
];

const winRate = (r: LeaderboardEntry) => (r.gamesPlayed ? `${Math.round((r.wins / r.gamesPlayed) * 100)}%` : "—");

export default function LeaderboardPage() {
  const [rows, setRows] = useState<LeaderboardEntry[] | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchLeaderboard().then(setRows).catch((e: Error) => setError(e.message));
    void fetchMe().then(setUser);
  }, []);

  const logout = () => {
    clearToken();
    setUser(null);
  };

  const top3 = rows?.slice(0, 3) ?? [];
  const rest = rows?.slice(3) ?? [];

  return (
    <div className="min-h-screen bg-ground">
      <AppNav active="leaderboard" user={user} onLogout={logout} />

      <main className="mx-auto max-w-[1000px] px-8 pb-16 pt-11">
        <h1 className="text-center font-display text-[54px] font-bold">Leaderboard</h1>
        <p className="mt-2 text-center text-lg text-muted">Top players by rating. Win rated matches to climb.</p>

        {error && <p className="mt-8 rounded-2xl border-[3px] border-ink bg-rival-tint p-4 font-extrabold">{error}</p>}
        {!rows && !error && <p className="cb-pulse mt-8 text-center font-extrabold text-muted">Loading…</p>}
        {rows && rows.length === 0 && (
          <p className="mt-8 text-center font-extrabold text-muted">No ranked players yet. Be the first!</p>
        )}

        {top3.length > 0 && (
          <div className="mt-10 flex items-end justify-center gap-4">
            {PODIUM.map((slot) => {
              const p = top3[slot.place - 1];
              if (!p) return <div key={slot.place} className="flex-[0_1_220px]" />;
              const me = p.username === user?.username;
              return (
                <div key={slot.place} className="flex flex-[0_1_220px] flex-col items-center">
                  {slot.place === 1 && (
                    <svg className="cb-bob" width="44" height="30" viewBox="0 0 44 30" fill="#FFD23F" stroke="#1B2A1F" strokeWidth="3" strokeLinejoin="round" aria-hidden="true">
                      <path d="M3 27L6 6l10 9 6-12 6 12 10-9 3 21z" />
                    </svg>
                  )}
                  <span className={`${me ? "cb-wiggle" : slot.place === 1 ? "cb-pulse" : ""} mt-1 flex items-center justify-center rounded-full border-4 border-ink font-display font-bold uppercase ${slot.size} ${slot.avatar}`}>
                    {p.username[0]}
                  </span>
                  <div className="mt-2 text-lg font-extrabold">
                    <Link href={`/u/${encodeURIComponent(p.username)}`} className="hover:underline">{p.username}</Link> {me && <span className="text-[13px] text-green-dark">(you)</span>}
                  </div>
                  <div className="font-code font-semibold text-muted">{p.rating}</div>
                  {p.tier && <span className={`mt-1 rounded-full border-2 border-ink px-2 text-xs font-extrabold ${TIER_STYLE[p.tier] ?? "bg-white"}`}>{p.tier}</span>}
                  <div className={`cb-up ${slot.delay} mt-2.5 flex w-full items-center justify-center rounded-t-[20px] border-[3px] border-ink font-display font-bold ${slot.height} ${slot.block} ${slot.text}`}>
                    {slot.place}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {rest.length > 0 && (
          <div className="cb-rise cb-d4 overflow-x-auto rounded-3xl border-[3px] border-ink bg-white shadow-chunky">
            <table className="w-full min-w-[620px] border-separate border-spacing-0">
              <thead>
                <tr className="text-left text-sm font-extrabold text-muted">
                  <th scope="col" className="w-[12%] border-b-[3px] border-ink px-5 py-3.5">Rank</th>
                  <th scope="col" className="w-[36%] border-b-[3px] border-ink px-5 py-3.5">Player</th>
                  <th scope="col" className="w-[14%] border-b-[3px] border-ink px-5 py-3.5 text-right">Rating</th>
                  <th scope="col" className="w-[12%] border-b-[3px] border-ink px-5 py-3.5 text-right">Wins</th>
                  <th scope="col" className="w-[12%] border-b-[3px] border-ink px-5 py-3.5 text-right">Games</th>
                  <th scope="col" className="w-[14%] border-b-[3px] border-ink px-5 py-3.5 text-right">Win rate</th>
                </tr>
              </thead>
              <tbody>
                {rest.map((r) => {
                  const me = r.username === user?.username;
                  const cell = `border-b-2 border-[#E3E8DF] px-5 py-3.5 ${me ? "bg-green-tint" : ""}`;
                  return (
                    <tr key={r.username}>
                      <td className={`${cell} font-display text-xl font-semibold`}>{r.rank}</td>
                      <th scope="row" className={`${cell} text-left font-extrabold`}><Link href={`/u/${encodeURIComponent(r.username)}`} className="hover:underline">{r.username}</Link>{me ? " (you)" : ""}
                        {r.tier && <span className={`ml-2 rounded-full border-2 border-ink px-2 text-xs ${TIER_STYLE[r.tier] ?? "bg-white"}`}>{r.tier}</span>}</th>
                      <td className={`${cell} text-right font-code font-semibold`}>{r.rating}</td>
                      <td className={`${cell} text-right font-bold`}>{r.wins}</td>
                      <td className={`${cell} text-right font-bold`}>{r.gamesPlayed}</td>
                      <td className={`${cell} text-right font-bold text-muted`}>{winRate(r)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </main>
    </div>
  );
}
