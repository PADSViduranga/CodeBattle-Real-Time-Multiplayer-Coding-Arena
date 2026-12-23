import type { LevelInfo } from "@/lib/types";

// Progress towards the next player level
export function XpBar({ info }: { info: LevelInfo }) {
  const span = info.nextLevelXp === null ? 1 : info.nextLevelXp - info.levelXp;
  const pct = info.nextLevelXp === null ? 100 : Math.min(100, ((info.xp - info.levelXp) / span) * 100);
  return (
    <div>
      <div className="flex justify-between text-sm font-extrabold">
        <span>Level {info.level} · {info.name}</span>
        <span className="text-muted">{info.nextLevelXp === null ? `${info.xp} XP · max level` : `${info.xp} / ${info.nextLevelXp} XP`}</span>
      </div>
      <div className="mt-1.5 h-4 overflow-hidden rounded-full border-2 border-ink bg-ground" role="progressbar"
        aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct)} aria-label="Progress to the next level">
        <div className="h-full bg-green transition-[width] duration-700" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}
