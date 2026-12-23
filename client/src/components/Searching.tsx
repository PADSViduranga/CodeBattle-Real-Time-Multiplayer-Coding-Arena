"use client";

import { useEffect, useState } from "react";
import { Mascot } from "@/components/ui/Mascot";
import { Button } from "@/components/ui/Button";
import type { BattleMode, LanguageId, User, Level } from "@/lib/types";
import { LANGUAGE_LABELS, MODE_INFO, LEVEL_INFO } from "@/lib/prefs";

interface SearchingProps {
  user: User | null;
  guestName: string;
  language: LanguageId;
  mode: BattleMode;
  level: Level;
  onCancel: () => void;
}

export function Searching({ user, guestName, language, mode, level, onCancel }: SearchingProps) {
  const [seconds, setSeconds] = useState(0);

  useEffect(() => {
    const id = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, []);

  const name = user?.username ?? (guestName.trim() || "Guest");
  const mm = String(Math.floor(seconds / 60)).padStart(2, "0");
  const ss = String(seconds % 60).padStart(2, "0");

  return (
    <main className="relative flex min-h-screen flex-col items-center justify-center gap-9 overflow-hidden bg-ground px-6 py-12">
      <div className="cb-rise flex items-center gap-2.5 rounded-full border-[3px] border-ink bg-white px-5 py-2 font-extrabold shadow-chunky-sm">
        <span className="rounded-full border-2 border-ink bg-green px-2.5 text-[13px]">{user ? "RANKED" : "GUEST"}</span>
        {LEVEL_INFO[level].label} · {MODE_INFO[mode].label} · {LANGUAGE_LABELS[language]}
      </div>

      <div className="flex w-full max-w-[1060px] flex-wrap items-center justify-center gap-10">
        <div className="cb-rise cb-d1 flex flex-col items-center gap-3">
          <span className="flex h-[120px] w-[120px] items-center justify-center rounded-full border-4 border-ink bg-green font-display text-[58px] font-bold uppercase shadow-chunky">
            {name[0]}
          </span>
          <div className="font-display text-[30px] font-bold">{name}</div>
          {user && (
            <span className="rounded-full border-[3px] border-ink bg-white px-3.5 py-1 font-extrabold">{user.rating}</span>
          )}
        </div>

        <div className="relative flex h-[420px] w-[420px] flex-none items-center justify-center">
          <span aria-hidden="true" className="cb-ring absolute inset-0 rounded-full border-4 border-green" />
          <span aria-hidden="true" className="cb-ring absolute inset-0 rounded-full border-4 border-sun [animation-delay:.8s]" />
          <span aria-hidden="true" className="cb-ring absolute inset-0 rounded-full border-4 border-rival [animation-delay:1.6s]" />
          <span aria-hidden="true" className="absolute h-[250px] w-[250px] rounded-full border-[3px] border-ink bg-sun" />
          <div className="cb-bob relative">
            <Mascot mood="search" size={150} />
            <svg className="cb-wiggle absolute -right-12 bottom-1.5" width="76" height="76" viewBox="0 0 24 24"
              fill="#FFFFFF" stroke="#1B2A1F" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
              <circle cx="10" cy="10" r="6" />
              <path d="M14.5 14.5L20 20" />
            </svg>
          </div>
        </div>

        <div className="cb-rise cb-d2 flex flex-col items-center gap-3">
          <span className="relative flex h-[120px] w-[120px] items-center justify-center rounded-full border-4 border-dashed border-ink bg-white font-display text-[58px] font-bold">
            <span className="cb-pulse inline-block">?</span>
            <span aria-hidden="true" className="cb-spin-fast absolute -inset-3 rounded-full border-4 border-transparent border-t-rival" />
          </span>
          <div className="font-display text-[30px] font-bold">???</div>
          <span className="rounded-full border-[3px] border-ink bg-rival-tint px-3.5 py-1 font-extrabold">Hunting…</span>
        </div>
      </div>

      <div className="cb-rise cb-d3 flex flex-col items-center gap-4 text-center">
        <h1 className="font-display text-[clamp(36px,5vw,56px)] font-bold leading-none">Finding you a worthy rival…</h1>
        <p className="text-[19px] font-bold text-muted">Stretching fingers. Warming up the compiler. Hiding the semicolons.</p>
        <div className="mt-1.5 flex flex-wrap items-center justify-center gap-4">
          <span role="timer" aria-label={`Searching for ${seconds} seconds`} className="rounded-[14px] border-[3px] border-ink bg-white px-4 py-2 font-code text-[26px] font-semibold shadow-chunky-sm">
            {mm}:{ss}
          </span>
          <Button variant="white" onClick={onCancel}>Cancel</Button>
        </div>
      </div>
    </main>
  );
}
