"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AppNav } from "@/components/AppNav";
import { AuthForm } from "@/components/AuthForm";
import { Mascot } from "@/components/ui/Mascot";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { FriendCard } from "@/components/FriendCard";
import { fetchLeaderboard, fetchMyMatches } from "@/lib/stats";
import { LANGUAGES, LANGUAGE_LABELS, LEVELS_LIST, LEVEL_INFO, MODES_LIST, MODE_INFO, TIER_STYLE } from "@/lib/prefs";
import type { BattleMode, LanguageId, LeaderboardEntry, Level, MatchHistoryItem, User } from "@/lib/types";

interface LobbyProps {
  connected: boolean;
  user: User | null;
  language: LanguageId;
  mode: BattleMode;
  onMode: (mode: BattleMode) => void;
  level: Level;
  onLevel: (level: Level) => void;
  guestName: string;
  onGuestName: (name: string) => void;
  onLanguage: (language: LanguageId) => void;
  onFindMatch: () => void;
  onCreateRoom: () => void;
  onJoinRoom: (code: string) => void;
  roomError: string | null;
  onLoggedIn: (user: User) => void;
  onLogout: () => void;
}

const RESULT_STYLE = {
  win: { row: "bg-green-tint", badge: "bg-green", label: "WIN" },
  loss: { row: "bg-rival-tint", badge: "bg-rival", label: "LOSS" },
  draw: { row: "bg-sun-tint", badge: "bg-sun", label: "DRAW" },
};

const SwordsIcon = () => (
  <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#1B2A1F" strokeWidth="2.4"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M14.5 17.5L3 6V3h3l11.5 11.5M13 19l6-6M16 16l4 4M19 21l2-2M9.5 17.5L21 6V3h-3L6.5 14.5M11 19l-6-6M8 16l-4 4M5 21l-2-2" />
  </svg>
);

export function Lobby(props: LobbyProps) {
  const { connected, user, language, mode, onMode, level, onLevel, guestName, onGuestName, onLanguage, onFindMatch, onCreateRoom, onJoinRoom, roomError, onLoggedIn, onLogout } = props;
  const [recent, setRecent] = useState<MatchHistoryItem[]>([]);
  const [top, setTop] = useState<LeaderboardEntry[]>([]);

  useEffect(() => {
    fetchLeaderboard().then((rows) => setTop(rows.slice(0, 3))).catch(() => setTop([]));
    if (user) fetchMyMatches().then(setRecent).catch(() => setRecent([]));
  }, [user]);

  const wins = recent.filter((m) => m.result === "win").length;
  const myRank = user ? top.find((t) => t.username === user.username)?.rank : undefined;

  return (
    <div className="min-h-screen bg-ground">
      <AppNav active="play" user={user} onLogout={onLogout} />

      <main className="mx-auto flex max-w-[1200px] flex-wrap items-start gap-7 px-8 pb-14 pt-10">
        <div className="flex min-w-0 flex-[999_1_620px] flex-col gap-7">
          {/* Find a match */}
          <Card shadow="lg" className="cb-rise flex flex-wrap items-center gap-9 rounded-[30px] p-10">
            <Mascot mood="happy" size={150} className="cb-bob flex-none" />
            <div className="min-w-0 flex-[1_1_340px]">
              <h1 className="font-display text-[clamp(36px,4vw,48px)] font-bold leading-[1.05]">
                Ready to battle{user ? `, ${user.username}` : ""}?
              </h1>
              <p className="mt-3 text-lg text-muted">Pick your weapon of choice. You can still switch inside the battle.</p>

              {!user && (
                <label className="mt-5 block">
                  <span className="text-[15px] font-extrabold">Guest name</span>
                  <input value={guestName} onChange={(e) => onGuestName(e.target.value)} maxLength={20}
                    placeholder="e.g. CodeNinja"
                    className="mt-1.5 w-full max-w-[320px] rounded-xl border-[3px] border-ink bg-white px-3.5 py-2.5 font-bold outline-none focus:bg-green-tint" />
                </label>
              )}

              <fieldset className="mt-5">
                <legend className="mb-2.5 text-[15px] font-extrabold">Level</legend>
                <div className="flex flex-wrap gap-2.5">
                  {LEVELS_LIST.map((l) => (
                    <button key={l} type="button" aria-pressed={level === l} onClick={() => onLevel(l)}
                      className={`cb-press rounded-2xl border-[3px] border-ink px-4 py-2.5 text-left ${level === l ? "bg-green shadow-chunky-sm" : "bg-white"}`}>
                      <div className="font-display text-lg font-semibold">{LEVEL_INFO[l].label}</div>
                      <div className="text-sm font-bold text-muted">{LEVEL_INFO[l].detail}</div>
                    </button>
                  ))}
                </div>
              </fieldset>

              <fieldset className="mt-5">
                <legend className="mb-2.5 text-[15px] font-extrabold">Battle mode</legend>
                <div className="flex flex-wrap gap-2.5">
                  {MODES_LIST.map((m) => (
                    <button key={m} type="button" aria-pressed={mode === m} onClick={() => onMode(m)}
                      className={`cb-press rounded-2xl border-[3px] border-ink px-4 py-2.5 text-left ${mode === m ? "bg-sun shadow-chunky-sm" : "bg-white"}`}>
                      <div className="font-display text-lg font-semibold">{MODE_INFO[m].label}</div>
                      <div className="text-sm font-bold text-muted">{MODE_INFO[m].detail}</div>
                    </button>
                  ))}
                </div>
              </fieldset>

              <fieldset className="mt-5">
                <legend className="mb-2.5 text-[15px] font-extrabold">Starting language</legend>
                <div className="flex flex-wrap gap-2.5">
                  {LANGUAGES.map((l) => (
                    <button key={l} type="button" aria-pressed={language === l} onClick={() => onLanguage(l)}
                      className={`cb-press rounded-[14px] border-[3px] border-ink px-4 py-2.5 font-extrabold ${
                        language === l ? "bg-green shadow-chunky-sm" : "bg-white"}`}>
                      {LANGUAGE_LABELS[l]}
                    </button>
                  ))}
                </div>
              </fieldset>

              <Button size="lg" onClick={onFindMatch} disabled={!connected} className="cb-pulse mt-7">
                <SwordsIcon />
                {connected ? "Find a match" : "Connecting…"}
              </Button>
            </div>
          </Card>

          <FriendCard connected={connected} mode={mode} level={level} onCreate={onCreateRoom} onJoin={onJoinRoom} error={roomError} />

          {/* Recent matches or login */}
          {user ? (
            <Card className="cb-rise cb-d2 p-7">
              <div className="flex items-center justify-between gap-3">
                <h2 className="font-display text-[26px] font-semibold">Recent matches</h2>
                <Link href="/history" className="font-extrabold underline">See all</Link>
              </div>
              {recent.length === 0 ? (
                <p className="mt-4 font-bold text-muted">No matches yet. Your first victory is waiting!</p>
              ) : (
                <ul className="mt-4 flex flex-col gap-3">
                  {recent.slice(0, 3).map((m, i) => {
                    const style = RESULT_STYLE[m.result];
                    return (
                      <li key={m.id} className={`cb-rise cb-d${i + 3} cb-lift flex items-center justify-between gap-3 rounded-[18px] border-[3px] border-ink px-4 py-3.5 ${style.row}`}>
                        <div className="flex items-center gap-3.5">
                          <span className={`rounded-lg border-2 border-ink px-2 py-0.5 text-[13px] font-extrabold ${style.badge}`}>{style.label}</span>
                          <div>
                            <div className="font-extrabold">vs {m.opponent}</div>
                            <div className="text-sm font-semibold text-muted">{m.problem}</div>
                          </div>
                        </div>
                        <span className={`font-code text-lg font-semibold ${
                          m.ratingChange === null ? "text-muted" : m.ratingChange >= 0 ? "text-green-dark" : "text-[#B3261E]"}`}>
                          {m.ratingChange === null ? "—" : `${m.ratingChange >= 0 ? "+" : "−"}${Math.abs(m.ratingChange)}`}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Card>
          ) : (
            <Card className="cb-rise cb-d2 p-7">
              <h2 className="font-display text-[26px] font-semibold">Want a rating?</h2>
              <p className="mt-1 mb-4 font-bold text-muted">Log in or sign up to play ranked matches and climb the leaderboard.</p>
              <div className="max-w-[420px]">
                <AuthForm onLoggedIn={onLoggedIn} />
              </div>
            </Card>
          )}
        </div>

        <aside className="flex min-w-0 flex-[1_1_320px] flex-col gap-7">
          {user && (
            <section aria-label="Your profile" className="cb-rise cb-d1 rounded-[26px] border-[3px] border-ink bg-green p-7 shadow-chunky">
              <div className="flex items-center gap-4">
                <span className="flex h-[72px] w-[72px] items-center justify-center rounded-full border-[3px] border-ink bg-sun font-display text-[34px] font-bold uppercase">
                  {user.username[0]}
                </span>
                <div>
                  <div className="font-display text-[28px] font-semibold">{user.username}</div>
                  <div className="font-extrabold">Rating {user.rating}{myRank ? ` · Rank #${myRank}` : ""}</div>
                  {user.level && (
                    <div className="mt-1 flex flex-wrap gap-1.5 text-sm font-extrabold">
                      <span className="rounded-full border-2 border-ink bg-white px-2">Lv {user.level.level} {user.level.name}</span>
                      {user.tier && <span className={`rounded-full border-2 border-ink px-2 ${TIER_STYLE[user.tier] ?? "bg-white"}`}>{user.tier}</span>}
                      {(user.winStreak ?? 0) >= 2 && <span className="rounded-full border-2 border-ink bg-sun px-2">🔥 {user.winStreak}</span>}
                    </div>
                  )}
                </div>
              </div>
              <div className="mt-5 flex gap-2.5">
                {[
                  { value: wins, label: "Recent wins" },
                  { value: recent.length, label: "Recent games" },
                  { value: recent.length ? `${Math.round((wins / recent.length) * 100)}%` : "—", label: "Win rate" },
                ].map((s) => (
                  <div key={s.label} className="flex-1 rounded-2xl border-[3px] border-ink bg-white p-3 text-center">
                    <div className="font-display text-[28px] font-bold">{s.value}</div>
                    <div className="text-[13px] font-extrabold text-muted">{s.label}</div>
                  </div>
                ))}
              </div>
            </section>
          )}

          <Card className="cb-rise cb-d3 p-7">
            <h2 className="font-display text-[26px] font-semibold">Top players</h2>
            {top.length === 0 ? (
              <p className="mt-3 font-bold text-muted">Nobody yet. Be the first!</p>
            ) : (
              <ol className="mt-4 flex flex-col gap-2.5">
                {top.map((p) => {
                  const me = p.username === user?.username;
                  const medal = p.rank === 1 ? "bg-sun" : p.rank === 2 ? "bg-[#E3E8DF]" : "bg-rival";
                  return (
                    <li key={p.username} className={`flex items-center gap-3 rounded-xl px-2 py-1 font-extrabold ${me ? "bg-green-tint" : ""}`}>
                      <span className={`flex h-[34px] w-[34px] items-center justify-center rounded-full border-[3px] border-ink font-display ${medal}`}>{p.rank}</span>
                      <span className="flex-1">{p.username}{me ? " (you)" : ""}</span>
                      <span className="font-code">{p.rating}</span>
                    </li>
                  );
                })}
              </ol>
            )}
            <Link href="/leaderboard" className="mt-4 inline-block font-extrabold underline">Full leaderboard</Link>
          </Card>
        </aside>
      </main>
    </div>
  );
}
