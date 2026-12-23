import Link from "next/link";
import { RatingChart } from "@/components/RatingChart";
import { XpBar } from "@/components/XpBar";
import { LANGUAGE_LABELS, TIER_STYLE } from "@/lib/prefs";
import type { Profile } from "@/lib/types";

const RESULT_STYLE = {
  win: { row: "bg-green-tint", badge: "bg-green" },
  loss: { row: "bg-rival-tint", badge: "bg-rival" },
  draw: { row: "bg-sun-tint", badge: "bg-sun" },
};
const REASON = { solved: "solved", time_up: "time up", forfeit: "forfeit", rounds: "all rounds played", admin: "ended by admin" };

export function ProfileView({ profile, isMe }: { profile: Profile; isMe: boolean }) {
  const s = profile.stats;
  const pct = (n: number) => (s.games ? `${(n / s.games) * 100}%` : "0%");
  const tiles = [
    { label: "Rating", value: profile.rating, bg: "bg-sun" },
    ...(profile.progress
      ? [
          { label: "Tier", value: profile.progress.tier, bg: TIER_STYLE[profile.progress.tier] ?? "bg-white" },
          { label: "Level", value: `${profile.progress.level} · ${profile.progress.name}`, bg: "bg-white" },
        ]
      : []),
    { label: "Rank", value: profile.rank ? `#${profile.rank}` : "—", bg: "bg-white" },
    { label: "Win rate", value: s.games ? `${s.winRate}%` : "—", bg: "bg-green-tint" },
    { label: "Games", value: s.games, bg: "bg-white" },
    { label: "Best win streak", value: s.bestStreak, bg: "bg-rival-tint" },
    { label: "Favourite language", value: s.favouriteLanguage ? LANGUAGE_LABELS[s.favouriteLanguage] : "—", bg: "bg-white" },
  ];

  return (
    <div className="flex flex-col gap-6">
      <section className="cb-rise flex flex-wrap items-center gap-6 rounded-3xl border-[3px] border-ink bg-white p-7 shadow-chunky">
        <span className="flex h-20 w-20 flex-none items-center justify-center rounded-full border-[3px] border-ink bg-green font-display text-4xl font-bold uppercase">
          {profile.username[0]}
        </span>
        <div className="min-w-0 flex-[1_1_240px]">
          <h1 className="truncate font-display text-[44px] font-bold leading-none">{profile.username}</h1>
          <p className="mt-2 font-bold text-muted">
            Member since {new Date(profile.memberSince).toLocaleDateString(undefined, { year: "numeric", month: "long" })}
            {profile.role === "admin" && " · Admin"}
            {s.currentStreak >= 2 && ` · 🔥 ${s.currentStreak} wins in a row`}
          </p>
        </div>
        {isMe && (
          <Link href="/settings" className="cb-press rounded-[14px] border-[3px] border-ink bg-sun px-4 py-2.5 font-display text-lg font-semibold shadow-chunky-sm">
            Settings
          </Link>
        )}
      </section>

      {profile.progress && (
        <section className="rounded-3xl border-[3px] border-ink bg-white p-6 shadow-chunky">
          <XpBar info={profile.progress} />
        </section>
      )}

      <section aria-label="Stats" className="grid grid-cols-2 gap-4 sm:grid-cols-3">
        {tiles.map((t, i) => (
          <div key={t.label} className={`cb-rise cb-d${i + 1} rounded-2xl border-[3px] border-ink p-4 shadow-chunky-sm ${t.bg}`}>
            <div className="text-sm font-extrabold text-muted">{t.label}</div>
            <div className="mt-1 truncate font-display text-3xl font-bold">{t.value}</div>
          </div>
        ))}
      </section>

      <section className="rounded-3xl border-[3px] border-ink bg-white p-6 shadow-chunky">
        <h2 className="font-display text-2xl font-semibold">Results</h2>
        <p className="mt-1 font-bold text-muted">
          {s.wins} wins · {s.draws} draws · {s.losses} losses · {s.quickGames} quick duels · {s.marathonGames} marathons
        </p>
        {s.games > 0 && (
          <div className="mt-3 flex h-5 overflow-hidden rounded-full border-2 border-ink" role="img"
            aria-label={`${s.wins} wins, ${s.draws} draws, ${s.losses} losses`}>
            <div className="bg-green" style={{ width: pct(s.wins) }} />
            <div className="bg-sun" style={{ width: pct(s.draws) }} />
            <div className="bg-rival" style={{ width: pct(s.losses) }} />
          </div>
        )}
      </section>

      {profile.achievements && (
        <section className="rounded-3xl border-[3px] border-ink bg-white p-6 shadow-chunky">
          <h2 className="font-display text-2xl font-semibold">
            Achievements {profile.achievements.filter((a) => a.earnedAt).length}/{profile.achievements.length}
          </h2>
          <ul className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {profile.achievements.map((a) => (
              <li key={a.code} className={`flex items-center gap-3 rounded-2xl border-[3px] px-4 py-3 ${a.earnedAt ? "border-ink bg-sun-tint" : "border-[#C9D3C5] bg-ground text-muted"}`}>
                <span className={`text-3xl ${a.earnedAt ? "" : "opacity-40 grayscale"}`} aria-hidden="true">{a.emoji}</span>
                <div>
                  <div className="font-extrabold">{a.title}{a.earnedAt ? "" : " · locked"}</div>
                  <div className="text-sm font-bold text-muted">{a.description}</div>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="rounded-3xl border-[3px] border-ink bg-white p-6 shadow-chunky">
        <h2 className="font-display text-2xl font-semibold">Rating over time</h2>
        <div className="mt-4"><RatingChart points={profile.ratingHistory} /></div>
      </section>

      <section className="rounded-3xl border-[3px] border-ink bg-white p-6 shadow-chunky">
        <h2 className="font-display text-2xl font-semibold">Recent matches</h2>
        {profile.recent.length === 0 ? (
          <p className="mt-2 font-bold text-muted">No battles yet.</p>
        ) : (
          <ul className="mt-4 flex flex-col gap-3">
            {profile.recent.map((m) => {
              const style = RESULT_STYLE[m.result];
              return (
                <li key={m.id} className={`flex flex-wrap items-center justify-between gap-3 rounded-[18px] border-[3px] border-ink px-5 py-3.5 ${style.row}`}>
                  <div className="flex items-center gap-4">
                    <span className={`rounded-lg border-2 border-ink px-2.5 py-0.5 text-[13px] font-extrabold uppercase ${style.badge}`}>{m.result}</span>
                    <div>
                      <div className="text-[17px] font-extrabold">
                        vs{" "}
                        {m.opponentIsUser ? (
                          <Link href={`/u/${encodeURIComponent(m.opponent)}`} className="underline">{m.opponent}</Link>
                        ) : (
                          m.opponent
                        )}
                        <span className="ml-2 text-[15px] font-bold text-muted">
                          · {m.mode === "marathon" ? `Marathon ${m.myScore ?? 0}–${m.rivalScore ?? 0} pts` : m.problem}
                        </span>
                      </div>
                      <div className="text-[13px] font-semibold text-muted">
                        {new Date(m.endedAt).toLocaleString()} · {REASON[m.endReason]}
                      </div>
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
      </section>
    </div>
  );
}
