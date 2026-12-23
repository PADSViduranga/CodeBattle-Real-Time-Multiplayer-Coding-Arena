"use client";

import { LEVEL_INFO } from "@/lib/prefs";
import Link from "next/link";
import { useEffect, useState } from "react";
import { AppNav } from "@/components/AppNav";
import { Mascot } from "@/components/ui/Mascot";
import { LinkButton } from "@/components/ui/Button";
import { clearToken, fetchMe } from "@/lib/auth";
import { fetchMyMatches } from "@/lib/stats";
import type { MatchHistoryItem, User } from "@/lib/types";

const RESULT_STYLE = {
  win: { row: "bg-green-tint", badge: "bg-green" },
  loss: { row: "bg-rival-tint", badge: "bg-rival" },
  draw: { row: "bg-sun-tint", badge: "bg-sun" },
};

const REASON = { solved: "solved", time_up: "time up", forfeit: "forfeit", rounds: "all rounds played", admin: "ended by admin" };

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

  const logout = () => {
    clearToken();
    setUser(null);
    setRows(null);
  };

  const wins = rows?.filter((m) => m.result === "win").length ?? 0;

  return (
    <div className="min-h-screen bg-ground">
      <AppNav active="history" user={user ?? null} onLogout={logout} />

      <main className="mx-auto max-w-[860px] px-8 pb-16 pt-11">
        <h1 className="font-display text-[54px] font-bold">Match history</h1>

        {user === undefined && <p className="cb-pulse mt-6 font-extrabold text-muted">Loading…</p>}

        {user === null && (
          <div className="cb-rise mt-8 flex flex-wrap items-center gap-8 rounded-3xl border-[3px] border-ink bg-white p-8 shadow-chunky">
            <Mascot mood="search" size={110} className="cb-bob" />
            <div className="flex-[1_1_300px]">
              <p className="font-display text-2xl font-semibold">Who goes there?</p>
              <p className="mt-1 font-bold text-muted">Log in to see your battles and rating changes.</p>
              <LinkButton href="/play" className="mt-4">Log in to play</LinkButton>
            </div>
          </div>
        )}

        {user && (
          <p className="mt-2 text-lg font-bold text-muted">
            {user.username} · rating {user.rating}
            {rows && rows.length > 0 && ` · ${wins} wins in your last ${rows.length} games`}
          </p>
        )}

        {error && <p className="mt-6 rounded-2xl border-[3px] border-ink bg-rival-tint p-4 font-extrabold">{error}</p>}

        {user && rows && rows.length === 0 && (
          <div className="cb-rise mt-8 rounded-3xl border-[3px] border-ink bg-white p-8 text-center shadow-chunky">
            <p className="font-display text-2xl font-semibold">No battles yet!</p>
            <p className="mt-1 font-bold text-muted">Your first victory is one click away.</p>
            <LinkButton href="/play" className="mt-4">Find a match</LinkButton>
          </div>
        )}

        {rows && rows.length > 0 && (
          <ul className="mt-8 flex flex-col gap-3">
            {rows.map((m, i) => {
              const style = RESULT_STYLE[m.result];
              return (
                <li key={m.id} className={`cb-rise cb-d${Math.min(i + 1, 6)} cb-lift flex flex-wrap items-center justify-between gap-3 rounded-[18px] border-[3px] border-ink px-5 py-4 shadow-chunky-sm ${style.row}`}>
                  <div className="flex items-center gap-4">
                    <span className={`rounded-lg border-2 border-ink px-2.5 py-0.5 text-[13px] font-extrabold uppercase ${style.badge}`}>{m.result}</span>
                    <div>
                      <div className="text-[17px] font-extrabold">vs {m.opponent}<span className="ml-2 text-[15px] font-bold text-muted">· {m.level ? `${LEVEL_INFO[m.level].label} · ` : ""}{m.mode === "marathon" ? `Marathon ${m.myScore ?? 0}–${m.rivalScore ?? 0} pts` : m.problem}</span></div>
                      <div className="text-[13px] font-semibold text-muted">{new Date(m.endedAt).toLocaleString()} · {REASON[m.endReason]}</div>
                    </div>
                  </div>
                  <span className={`font-code text-xl font-semibold ${m.ratingChange === null ? "text-muted" : m.ratingChange >= 0 ? "text-green-dark" : "text-[#B3261E]"}`}>
                    {m.ratingChange === null ? "—" : `${m.ratingChange >= 0 ? "+" : "−"}${Math.abs(m.ratingChange)}`}
                  </span>
                </li>
              );
            })}
          </ul>
        )}

        <Link href="/play" className="mt-8 inline-block font-extrabold underline">Back to the lobby</Link>
      </main>
    </div>
  );
}
