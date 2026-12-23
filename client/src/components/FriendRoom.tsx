"use client";

import { useEffect, useState } from "react";
import { Mascot } from "@/components/ui/Mascot";
import { Button } from "@/components/ui/Button";
import { LEVEL_INFO, MODE_INFO } from "@/lib/prefs";
import type { BattleMode, Level } from "@/lib/types";

interface FriendRoomProps {
  code: string;
  expiresAt: number;
  mode: BattleMode;
  level: Level;
  onCancel: () => void;
}

// Shown to the host while waiting for their friend to join
export function FriendRoom({ code, expiresAt, mode, level, onCancel }: FriendRoomProps) {
  const [now, setNow] = useState(() => Date.now());
  const [copied, setCopied] = useState<"code" | "link" | null>(null);

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const link = typeof window === "undefined" ? "" : `${window.location.origin}/play?join=${code}`;
  const left = Math.max(0, expiresAt - now);
  const minutes = Math.floor(left / 60_000);
  const seconds = String(Math.floor((left % 60_000) / 1000)).padStart(2, "0");

  const copy = async (text: string, what: "code" | "link") => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(what);
    } catch {
      setCopied(null);
    }
  };

  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-8 bg-ground px-6 py-12 text-center">
      <Mascot mood="wink" size={130} className="cb-bob" />
      <div>
        <p className="font-extrabold uppercase tracking-widest text-muted">Private room · {MODE_INFO[mode].label} · {LEVEL_INFO[level].label}</p>
        <h1 className="mt-2 font-display text-[clamp(34px,5vw,52px)] font-bold">Send this code to your friend</h1>
      </div>
      <div aria-label={`Room code ${code.split("").join(" ")}`}
        className="cb-rise rounded-[28px] border-4 border-ink bg-sun px-10 py-6 font-code text-[clamp(44px,8vw,72px)] font-semibold tracking-[0.25em] shadow-chunky-lg">
        {code}
      </div>
      <div className="flex flex-wrap justify-center gap-3">
        <Button variant="white" onClick={() => void copy(code, "code")}>{copied === "code" ? "Copied ✓" : "Copy code"}</Button>
        <Button variant="white" onClick={() => void copy(link, "link")}>{copied === "link" ? "Copied ✓" : "Copy invite link"}</Button>
      </div>
      <p className="cb-pulse text-lg font-extrabold">Waiting for your friend to join…</p>
      <p className="font-bold text-muted">
        {left > 0 ? `Code expires in ${minutes}:${seconds}` : "This code has expired. Cancel and create a new one."}
      </p>
      <Button variant="white" onClick={onCancel}>Cancel</Button>
    </main>
  );
}
