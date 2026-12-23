"use client";

import { useEffect, useState } from "react";
import type { BattleStart } from "@/lib/types";
import { sfx } from "@/lib/sound";
import { DIFFICULTY_LABEL } from "@/lib/prefs";

interface VersusIntroProps {
  battle: BattleStart;
  myId: string;
  onDone: () => void;
}

export function VersusIntro({ battle, myId, onDone }: VersusIntroProps) {
  const [count, setCount] = useState(3);
  const me = battle.players.find((p) => p.id === myId);
  const rival = battle.players.find((p) => p.id !== myId);

  useEffect(() => {
    sfx(count === 3 ? "matchFound" : count === 0 ? "go" : "tick");
    if (count === 0) {
      const t = setTimeout(onDone, 400);
      return () => clearTimeout(t);
    }
    const t = setTimeout(() => setCount((c) => c - 1), 900);
    return () => clearTimeout(t);
  }, [count, onDone]);

  return (
    <main className="relative flex min-h-screen flex-col items-center justify-center gap-10 overflow-hidden bg-ground px-6 py-12">
      <div aria-hidden="true" className="absolute inset-0 bg-green [clip-path:polygon(0_0,55%_0,45%_100%,0_100%)]" />
      <div aria-hidden="true" className="absolute inset-0 bg-rival [clip-path:polygon(55.4%_0,100%_0,100%_100%,45.4%_100%)]" />

      <div className="cb-wiggle relative flex items-center gap-2.5 rounded-full border-[3px] border-ink bg-white px-6 py-2.5 font-display text-[22px] font-semibold shadow-chunky-sm">
        <span className="h-3.5 w-3.5 rounded-full border-2 border-ink bg-sun" />
        Match found! Uh oh…
      </div>

      <div className="relative flex w-full max-w-[1180px] flex-wrap items-center justify-between gap-8">
        {[
          { p: me, label: "You", bg: "bg-sun", delay: "" },
          null,
          { p: rival, label: "Rival", bg: "bg-white", delay: "cb-d4" },
        ].map((side, i) =>
          side === null ? (
            <div key="vs" className="relative flex h-[240px] w-[240px] flex-none items-center justify-center">
              <svg className="cb-spin absolute inset-0" width="240" height="240" viewBox="0 0 240 240" aria-hidden="true">
                <polygon points="120,6 146,62 206,42 186,100 236,130 180,150 196,212 138,186 108,236 92,178 30,196 56,140 4,108 62,92 46,32 102,58"
                  fill="#FFD23F" stroke="#1B2A1F" strokeWidth="5" strokeLinejoin="round" />
              </svg>
              <span className="relative -rotate-6 font-display text-[84px] font-bold">VS</span>
            </div>
          ) : (
            <div key={i} className="flex flex-[1_1_300px] flex-col items-center gap-4">
              <span className={`cb-bob ${side.delay} flex h-[180px] w-[180px] items-center justify-center rounded-full border-[5px] border-ink font-display text-[88px] font-bold uppercase shadow-chunky-lg ${side.bg}`}>
                {side.p?.name[0] ?? "?"}
              </span>
              <div className="font-display text-[clamp(36px,4vw,56px)] font-bold leading-none">{side.p?.name}</div>
              <span className="rounded-full border-[3px] border-ink bg-ink px-4 py-1.5 text-[17px] font-extrabold text-white">{side.label}</span>
            </div>
          )
        )}
      </div>

      <div className="relative flex flex-wrap items-center justify-center gap-6">
        <div className="flex items-center gap-4 rounded-[22px] border-[3px] border-ink bg-white px-6 py-4 shadow-chunky">
          <div>
            <div className="text-sm font-extrabold text-muted">{battle.totalRounds > 1 ? `Marathon · Round 1 of ${battle.totalRounds}` : "Today’s problem"}</div>
            <div className="font-display text-[26px] font-semibold">{battle.round.problem.title}</div>
          </div>
          <span className="rounded-full border-2 border-ink bg-green px-3 py-1 text-sm font-extrabold">{DIFFICULTY_LABEL[battle.round.problem.difficulty]}</span>
        </div>
        <div className="flex items-center gap-3.5 rounded-[22px] border-[3px] border-ink bg-white py-3 pl-3 pr-6 shadow-chunky">
          <span key={count} className="cb-rise flex h-[72px] w-[72px] items-center justify-center rounded-full border-[3px] border-ink bg-sun font-display text-[42px] font-bold">
            {count === 0 ? "GO" : count}
          </span>
          <span className="font-display text-2xl font-semibold">{count === 0 ? "Fight!" : "Get ready…"}</span>
        </div>
      </div>
    </main>
  );
}
