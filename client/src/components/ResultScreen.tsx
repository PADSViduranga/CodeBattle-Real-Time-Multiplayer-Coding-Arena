"use client";

import Link from "next/link";
import { useEffect } from "react";
import { Mascot } from "@/components/ui/Mascot";
import { Button } from "@/components/ui/Button";
import { sfx } from "@/lib/sound";
import { XpBar } from "@/components/XpBar";
import type { BattleEnd, BattleMode, MatchProgress } from "@/lib/types";

const CONFETTI = [
  "left-[6%] top-[8%] bg-green", "left-[14%] top-[30%] bg-rival rounded-full", "left-[9%] top-[62%] bg-white",
  "left-[20%] top-[84%] bg-green", "left-[24%] top-[14%] bg-white rounded-full", "left-[3%] top-[42%] bg-rival",
  "right-[6%] top-[10%] bg-rival", "right-[15%] top-[28%] bg-green rounded-full", "right-[8%] top-[58%] bg-white",
  "right-[22%] top-[80%] bg-green", "right-[25%] top-[6%] bg-white rounded-full", "right-[3%] top-[40%] bg-green",
  "left-[32%] top-[90%] bg-rival", "right-[33%] top-[91%] bg-white rounded-full",
];

interface ResultScreenProps {
  end: BattleEnd;
  myId: string | null;
  loggedIn: boolean;
  mode: BattleMode;
  problemTitle?: string;
  rivalName?: string;
  myScore: number;
  rivalScore: number;
  onPlayAgain: () => void;
  friendly?: boolean;
  progress?: MatchProgress;
}

export function ResultScreen({ end, myId, loggedIn, mode, problemTitle, rivalName = "your rival", myScore, rivalScore, onPlayAgain, friendly = false, progress }: ResultScreenProps) {
  const won = end.winnerId !== null && end.winnerId === myId;
  const draw = end.winnerId === null;
  const change = myId ? end.ratingChanges?.[myId] : undefined;
  const marathon = mode === "marathon";

  useEffect(() => {
    sfx(won ? "win" : draw ? "pass" : "lose");
  }, [won, draw]);

  const theme = won
    ? { bg: "bg-sun", title: "You won!", mood: "excited" as const }
    : draw
      ? { bg: "bg-sun-tint", title: "It's a draw!", mood: "happy" as const }
      : { bg: "bg-rival", title: "So close!", mood: "search" as const };

  let subtitle: string;
  if (end.reason === "admin") {
    subtitle = "An admin ended this battle. No rating change.";
  } else if (end.reason === "forfeit") {
    subtitle = won ? `${rivalName} ran away. Victory by forfeit!` : "You gave up this one. The robot believes in you next time.";
  } else if (marathon) {
    subtitle = won
      ? `You beat ${rivalName} ${myScore}–${rivalScore} points over 10 rounds!`
      : draw
        ? `${myScore}–${rivalScore} points. Perfectly balanced. Rematch?`
        : `${rivalName} won ${rivalScore}–${myScore} points. Rematch?`;
  } else {
    subtitle = won
      ? `You solved ${problemTitle ?? "the problem"} before ${rivalName}.`
      : draw
        ? "Time ran out and nobody cracked it. Rematch?"
        : `${rivalName} solved it first. Rematch?`;
  }

  return (
    <main className={`relative flex min-h-screen items-center justify-center overflow-hidden px-6 py-16 ${theme.bg}`}>
      {won && (
        <div aria-hidden="true">
          {CONFETTI.map((c, i) => (
            <span key={i} className={`cb-drift cb-d${(i % 6) + 1} absolute h-3.5 w-6 border-2 border-ink ${c}`} />
          ))}
        </div>
      )}

      <section className="cb-rise relative w-full max-w-[620px] rounded-[36px] border-4 border-ink bg-white px-11 pb-9 pt-11 text-center shadow-[10px_10px_0_#1B2A1F]">
        <div className="-mt-28 flex justify-center">
          {won ? (
            <svg className="cb-bob" width="150" height="140" viewBox="0 0 150 140" fill="none" aria-hidden="true">
              <path d="M45 12h60v40a30 30 0 0 1-60 0z" fill="#FFD23F" stroke="#1B2A1F" strokeWidth="5" strokeLinejoin="round" />
              <path d="M45 22H24a20 20 0 0 0 24 28M105 22h21a20 20 0 0 1-24 28" stroke="#1B2A1F" strokeWidth="5" strokeLinecap="round" />
              <path d="M75 82v18" stroke="#1B2A1F" strokeWidth="6" />
              <rect x="50" y="100" width="50" height="22" rx="7" fill="#3CCB5A" stroke="#1B2A1F" strokeWidth="5" />
              <path d="M66 34l6 6 12-14" stroke="#1B2A1F" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          ) : (
            <Mascot mood={theme.mood} size={130} className="cb-bob" />
          )}
        </div>

        <h1 className="mt-4 font-display text-[clamp(52px,7vw,72px)] font-bold leading-none">{theme.title}</h1>
        <p className="mt-3 text-[19px] leading-normal text-muted">{subtitle}</p>

        {(marathon || myScore + rivalScore > 0) && (
          <p className="mt-4 font-display text-5xl font-bold">
            {myScore} <span className="text-muted">–</span> {rivalScore} <span className="text-2xl">pts</span>
          </p>
        )}

        {change !== undefined ? (
          <div className={`mx-auto mt-6 inline-flex items-center gap-4 rounded-[22px] border-[3px] border-ink px-6 py-3.5 ${change >= 0 ? "bg-green-tint" : "bg-rival-tint"}`}>
            <span className={`cb-pulse font-display text-[52px] font-bold leading-none ${change >= 0 ? "text-green-dark" : "text-[#B3261E]"}`}>
              {change >= 0 ? "+" : "−"}{Math.abs(change)}
            </span>
            <span className="text-left text-sm font-extrabold text-muted">rating<br />points</span>
          </div>
        ) : (
          <p className="mx-auto mt-6 inline-block rounded-full border-[3px] border-ink bg-ground px-4 py-2 font-extrabold">
            {friendly ? "Friendly match · no rating change" : <>Unrated match{loggedIn ? " (your rival was a guest)" : " · log in to earn rating"}</>}
          </p>
        )}

        {progress && (
          <div className="mt-6 rounded-[22px] border-[3px] border-ink bg-ground p-4 text-left">
            <div className="flex flex-wrap items-center justify-between gap-2 font-extrabold">
              <span className="font-display text-2xl">+{progress.xpGained} XP</span>
              <span className="flex flex-wrap gap-2">
                {progress.winStreak >= 2 && (
                  <span className="rounded-full border-2 border-ink bg-sun px-2.5 py-0.5">🔥 {progress.winStreak} wins in a row</span>
                )}
                <span className="rounded-full border-2 border-ink bg-white px-2.5 py-0.5">{progress.tier}</span>
              </span>
            </div>
            {progress.leveledUp && (
              <p className="cb-wiggle mt-2 font-display text-2xl font-bold">🎉 Level up! You are now a {progress.name}</p>
            )}
            <div className="mt-3"><XpBar info={progress} /></div>
            {progress.newAchievements.length > 0 && (
              <div className="mt-4">
                <div className="text-sm font-extrabold text-muted">New achievement{progress.newAchievements.length > 1 ? "s" : ""}!</div>
                <ul className="mt-2 flex flex-wrap gap-2">
                  {progress.newAchievements.map((a) => (
                    <li key={a.code} className="cb-rise rounded-2xl border-[3px] border-ink bg-sun px-3 py-1.5 font-extrabold" title={a.description}>
                      {a.emoji} {a.title}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}

        <div className="mt-7 flex flex-wrap gap-3">
          <Button size="lg" className="flex-[1_1_220px]" onClick={onPlayAgain}>Play again</Button>
          <Link href="/leaderboard" className="cb-press inline-flex flex-[1_1_160px] items-center justify-center rounded-[18px] border-[3px] border-ink bg-white px-5 py-4 font-display text-xl font-semibold shadow-chunky">
            Leaderboard
          </Link>
        </div>
        {loggedIn && (
          <Link href="/history" className="mt-5 inline-block font-extrabold underline">Match history</Link>
        )}
      </section>
    </main>
  );
}
