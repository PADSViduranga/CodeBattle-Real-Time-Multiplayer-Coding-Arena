// Beginner / Intermediate / Advanced: which problems are used and how long the clock runs
export type Level = "beginner" | "intermediate" | "advanced";

export const LEVELS: Record<Level, { difficulty: "easy" | "medium" | "hard"; quickRoundMs: number; marathonRoundMs: number }> = {
  beginner: { difficulty: "easy", quickRoundMs: 10 * 60_000, marathonRoundMs: 2 * 60_000 },
  intermediate: { difficulty: "medium", quickRoundMs: 12 * 60_000, marathonRoundMs: 3 * 60_000 },
  advanced: { difficulty: "hard", quickRoundMs: 15 * 60_000, marathonRoundMs: 4 * 60_000 },
};

export const LEVEL_LIST = Object.keys(LEVELS) as Level[];

export const isLevel = (v: unknown): v is Level => typeof v === "string" && v in LEVELS;

// Anything unknown (old clients, old rooms) counts as Beginner
export const levelOf = (v: unknown): Level => (isLevel(v) ? v : "beginner");

export function roundMsFor(mode: string, level: Level) {
  return mode === "marathon" ? LEVELS[level].marathonRoundMs : LEVELS[level].quickRoundMs;
}
