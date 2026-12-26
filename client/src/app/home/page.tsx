"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { AppNav } from "@/components/AppNav";
import { XpBar } from "@/components/XpBar";
import { Mascot } from "@/components/ui/Mascot";
import { LinkButton } from "@/components/ui/Button";
import { clearToken, fetchMe } from "@/lib/auth";
import { fetchMyProfile } from "@/lib/account";
import { fetchDaily, formatDuration } from "@/lib/daily";
import { getGuestName, isGuest } from "@/lib/guest";
import { LEVEL_INFO, MODE_INFO, TIER_STYLE, getPreferredLevel, setPreferredMode } from "@/lib/prefs";
import { useMounted } from "@/lib/useMounted";
import type { BattleMode, DailyBoard, Profile, User } from "@/lib/types";

const RESULT_STYLE = { win: "bg-green", loss: "bg-rival", draw: "bg-sun" };
const RESULT_LABEL = { win: "Win", loss: "Loss", draw: "Draw" };

export default function HomePage() {
  const mounted = useMounted();
  const router = useRouter();
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [daily, setDaily] = useState<DailyBoard | null>(null);

  useEffect(() => {
    void fetchMe().then((u) => {
      // Only logged-in users and active guests can see this page
      if (!u && !isGuest()) {
        router.replace("/");
        return;
      }
      setUser(u);
      if (u) fetchMyProfile().then(setProfile).catch(() => setProfile(null));
    });
    fetchDaily().then(setDaily).catch(() => setDaily(null));
  }, [router]);

  const logout = () => {
    clearToken();
    setUser(null);
    setProfile(null);
  };

  // Saves the chosen mode, then opens the lobby
  const play = (mode: BattleMode) => {
    setPreferredMode(mode);
    router.push("/play");
  };

  if (!mounted || user === undefined) {
    return (
      <div className="min-h-screen bg-ground">
        <p className="cb-pulse px-8 pt-16 text-center font-extrabold text-muted">Loading…</p>
      </div>
    );
  }

  const name = user?.username ?? (getGuestName() || "Guest");
  const level = getPreferredLevel();
  const progress = profile?.progress;
  const earned = (profile?.achievements ?? [])
    .filter((a) => a.earnedAt)
    .sort((a, b) => String(b.earnedAt).localeCompare(String(a.earnedAt)));
  const solvedToday = Boolean(user && daily?.leaderboard.some((r) => r.username === user.username));

  return (
    <div className="min-h-screen bg-ground">
      <AppNav active="home" user={user} onLogout={logout} />

      <main className="mx-auto flex max-w-[1100px] flex-col gap-7 px-8 pb-16 pt-9">
        {/* Welcome and progress */}
        <section className="cb-rise flex flex-wrap items-center gap-7 rounded-3xl border-[3px] border-ink bg-white p-7 shadow-chunky">
          <Mascot mood="happy" size={104} className="cb-bob" />
          <div className="min-w-0 flex-[1_1_380px]">
            <h1 className="font-display text-4xl font-bold">Hi, {name}!</h1>
            {user ? (
              <>
                <div className="mt-2 flex flex-wrap gap-2 text-sm font-extrabold">
                  <span className="rounded-full border-2 border-ink bg-sun px-3 py-0.5">Rating {user.rating}</span>
                  {progress && (
                    <span className={`rounded-full border-2 border-ink px-3 py-0.5 ${TIER_STYLE[progress.tier] ?? "bg-white"}`}>{progress.tier}</span>
                  )}
                  {progress && progress.winStreak > 0 && (
                    <span className="rounded-full border-2 border-ink bg-rival-tint px-3 py-0.5">🔥 {progress.winStreak} win streak</span>
                  )}
                  {progress && <span className="rounded-full border-2 border-ink bg-white px-3 py-0.5">Best streak {progress.bestStreak}</span>}
                </div>
                {progress && (
                  <div className="mt-4 max-w-[560px]">
                    <XpBar info={progress} />
                  </div>
                )}
              </>
            ) : (
              <>
                <p className="mt-2 font-bold text-muted">
                  You are playing as a guest. Create a free account to earn XP, keep your rating and unlock achievements.
                </p>
                <LinkButton href="/play" size="sm" className="mt-4">Sign up or log in</LinkButton>
              </>
            )}
          </div>
        </section>

        {/* Quick play */}
        <section aria-labelledby="quick-play">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="quick-play" className="font-display text-2xl font-semibold">Quick play</h2>
            <p className="font-bold text-muted">
              Level: {LEVEL_INFO[level].label} · <Link href="/play" className="underline">change in Play</Link>
            </p>
          </div>
          <div className="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            <button type="button" onClick={() => play("quick")}
              className="cb-press rounded-3xl border-[3px] border-ink bg-sun p-5 text-left shadow-chunky">
              <div className="text-3xl" aria-hidden="true">⚡</div>
              <div className="mt-2 font-display text-xl font-semibold">{MODE_INFO.quick.label}</div>
              <div className="mt-1 text-sm font-bold">{MODE_INFO.quick.detail}</div>
            </button>
            <button type="button" onClick={() => play("marathon")}
              className="cb-press rounded-3xl border-[3px] border-ink bg-green p-5 text-left shadow-chunky">
              <div className="text-3xl" aria-hidden="true">🏃</div>
              <div className="mt-2 font-display text-xl font-semibold">{MODE_INFO.marathon.label}</div>
              <div className="mt-1 text-sm font-bold">{MODE_INFO.marathon.detail}</div>
            </button>
            <Link href="/practice" className="cb-press rounded-3xl border-[3px] border-ink bg-white p-5 no-underline shadow-chunky">
              <div className="text-3xl" aria-hidden="true">🧠</div>
              <div className="mt-2 font-display text-xl font-semibold">Practice</div>
              <div className="mt-1 text-sm font-bold text-muted">Solo · free hints · no rating</div>
            </Link>
            <Link href="/daily" className="cb-press rounded-3xl border-[3px] border-ink bg-rival-tint p-5 no-underline shadow-chunky">
              <div className="text-3xl" aria-hidden="true">📅</div>
              <div className="mt-2 font-display text-xl font-semibold">Daily Challenge</div>
              <div className="mt-1 text-sm font-bold text-muted">{user ? "One problem a day for everyone" : "Log in to take part"}</div>
            </Link>
          </div>
        </section>

        <div className="grid gap-7 lg:grid-cols-2">
          {/* Daily Challenge */}
          <section aria-labelledby="daily" className="rounded-3xl border-[3px] border-ink bg-sun-tint p-6 shadow-chunky">
            <h2 id="daily" className="font-display text-2xl font-semibold">Today&apos;s Daily Challenge</h2>
            {daily ? (
              <>
                <p className="mt-2 text-lg font-extrabold">{daily.problemTitle ?? "Not chosen yet"}</p>
                <p className="mt-1 font-bold text-muted">
                  {daily.solvers} {daily.solvers === 1 ? "player has" : "players have"} solved it today
                  {solvedToday ? " · you're on the board ✓" : ""}
                </p>
                {daily.leaderboard.length > 0 && (
                  <ol className="mt-4 flex flex-col gap-2">
                    {daily.leaderboard.slice(0, 3).map((r) => (
                      <li key={r.username} className="flex items-center justify-between rounded-xl border-2 border-ink bg-white px-3 py-2 font-extrabold">
                        <span>#{r.rank} {r.username}</span>
                        <span className="font-code text-sm">{formatDuration(r.timeMs)}</span>
                      </li>
                    ))}
                  </ol>
                )}
                <LinkButton href="/daily" size="sm" className="mt-5">{solvedToday ? "See the board" : "Play today's challenge"}</LinkButton>
              </>
            ) : (
              <p className="mt-2 font-bold text-muted">The Daily Challenge is not available right now.</p>
            )}
          </section>

          {/* Recent matches */}
          <section aria-labelledby="recent" className="rounded-3xl border-[3px] border-ink bg-white p-6 shadow-chunky">
            <div className="flex items-baseline justify-between gap-2">
              <h2 id="recent" className="font-display text-2xl font-semibold">Recent matches</h2>
              {user && <Link href="/history" className="font-extrabold underline">All matches</Link>}
            </div>
            {!user && <p className="mt-2 font-bold text-muted">Log in to keep a history of your battles.</p>}
            {user && profile && profile.recent.length === 0 && (
              <p className="mt-2 font-bold text-muted">No matches yet. Start a Quick duel to play your first battle.</p>
            )}
            {user && profile && profile.recent.length > 0 && (
              <ul className="mt-4 flex flex-col gap-2">
                {profile.recent.slice(0, 4).map((m) => (
                  <li key={m.id} className="flex items-center gap-3 rounded-xl border-2 border-ink px-3 py-2">
                    <span className={`rounded-full border-2 border-ink px-2.5 py-0.5 text-sm font-extrabold ${RESULT_STYLE[m.result]}`}>
                      {RESULT_LABEL[m.result]}
                    </span>
                    <span className="min-w-0 flex-1 truncate font-extrabold">vs {m.opponent} · {m.problem}</span>
                    {m.ratingChange !== null && (
                      <span className="font-extrabold">{m.ratingChange > 0 ? `+${m.ratingChange}` : m.ratingChange}</span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        {/* Achievements */}
        {user && profile?.achievements && (
          <section aria-labelledby="badges" className="rounded-3xl border-[3px] border-ink bg-white p-6 shadow-chunky">
            <div className="flex items-baseline justify-between gap-2">
              <h2 id="badges" className="font-display text-2xl font-semibold">
                Achievements {earned.length}/{profile.achievements.length}
              </h2>
              <Link href="/profile" className="font-extrabold underline">See all</Link>
            </div>
            {earned.length === 0 ? (
              <p className="mt-2 font-bold text-muted">Win battles, keep streaks and solve Daily Challenges to earn your first badge.</p>
            ) : (
              <ul className="mt-4 flex flex-wrap gap-3">
                {earned.slice(0, 4).map((a) => (
                  <li key={a.code} className="flex items-center gap-2 rounded-2xl border-[3px] border-ink bg-sun-tint px-4 py-2 font-extrabold">
                    <span className="text-2xl" aria-hidden="true">{a.emoji}</span>
                    {a.title}
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
      </main>
    </div>
  );
}
