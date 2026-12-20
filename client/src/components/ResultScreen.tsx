"use client";

import Link from "next/link";
import type { BattleEnd } from "@/lib/types";

const REASON_TEXT: Record<BattleEnd["reason"], string> = {
  solved: "solved the problem first",
  time_up: "time ran out",
  forfeit: "opponent left the battle",
};

interface ResultScreenProps {
  end: BattleEnd;
  myId: string | null;
  loggedIn: boolean;
  onPlayAgain: () => void;
}

export function ResultScreen({ end, myId, loggedIn, onPlayAgain }: ResultScreenProps) {
  const won = end.winnerId === myId;
  const draw = end.winnerId === null;
  const change = myId ? end.ratingChanges?.[myId] : undefined;

  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-8 text-center shadow-2xl">
        <div className="text-6xl">{draw ? "🤝" : won ? "🏆" : "💀"}</div>
        <h1 className="mt-4 text-3xl font-bold">{draw ? "Draw" : won ? "You won!" : "You lost"}</h1>
        <p className="mt-2 text-slate-400">
          {draw ? "Time ran out" : won ? `You ${REASON_TEXT[end.reason]}` : `Your opponent ${REASON_TEXT[end.reason]}`}
        </p>

        {change !== undefined ? (
          <p className={`mt-4 font-mono text-3xl font-bold ${change >= 0 ? "text-emerald-400" : "text-red-400"}`}>
            {change >= 0 ? "+" : ""}
            {change} rating
          </p>
        ) : (
          <p className="mt-4 text-sm text-slate-500">
            Unrated match{loggedIn ? " (your opponent was a guest)" : " — log in to earn rating"}
          </p>
        )}

        <button
          onClick={onPlayAgain}
          className="mt-6 w-full rounded-lg bg-indigo-600 px-4 py-3 font-semibold hover:bg-indigo-500"
        >
          Play again
        </button>
        <div className="mt-4 flex justify-center gap-6 text-sm">
          <Link href="/leaderboard" className="text-slate-400 hover:text-white">🏅 Leaderboard</Link>
          {loggedIn && <Link href="/history" className="text-slate-400 hover:text-white">📜 History</Link>}
        </div>
      </div>
    </main>
  );
}
