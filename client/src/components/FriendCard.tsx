"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { LEVEL_INFO, MODE_INFO } from "@/lib/prefs";
import type { BattleMode, Level } from "@/lib/types";

interface FriendCardProps {
  connected: boolean;
  mode: BattleMode;
  level: Level;
  onCreate: () => void;
  onJoin: (code: string) => void;
  error: string | null;
}

export function FriendCard({ connected, mode, level, onCreate, onJoin, error }: FriendCardProps) {
  const [code, setCode] = useState("");
  const clean = code.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);

  return (
    <Card className="cb-rise cb-d1 p-7">
      <h2 className="font-display text-[26px] font-semibold">Play a friend</h2>
      <p className="mt-1 font-bold text-muted">
        A private room with your settings ({MODE_INFO[mode].label} · {LEVEL_INFO[level].label}). Friendly matches don&apos;t change your rating.
      </p>
      <div className="mt-4 flex flex-wrap items-start gap-4">
        <Button variant="green" onClick={onCreate} disabled={!connected}>Create private room</Button>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (clean.length === 6) onJoin(clean);
          }}
          className="flex min-w-0 flex-[1_1_260px] gap-2"
        >
          <label htmlFor="join-code" className="sr-only">Room code</label>
          <input id="join-code" value={clean} onChange={(e) => setCode(e.target.value)} placeholder="Enter code"
            autoComplete="off"
            className="min-w-0 flex-1 rounded-xl border-[3px] border-ink bg-white px-3.5 py-2.5 font-code text-lg font-semibold uppercase tracking-[0.2em] outline-none focus:bg-green-tint" />
          <Button type="submit" variant="white" disabled={!connected || clean.length !== 6}>Join</Button>
        </form>
      </div>
      {error && (
        <p role="alert" className="mt-3 rounded-xl border-[3px] border-ink bg-rival-tint px-3 py-2 text-sm font-extrabold">{error}</p>
      )}
    </Card>
  );
}
