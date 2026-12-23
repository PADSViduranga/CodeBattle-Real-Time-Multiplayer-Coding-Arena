import type { LanguageId } from "./types";

const LANG_KEY = "codebattle_lang";

export const LANGUAGE_LABELS: Record<LanguageId, string> = {
  python: "Python",
  javascript: "JavaScript",
  java: "Java",
  cpp: "C++",
};

export const LANGUAGES = Object.keys(LANGUAGE_LABELS) as LanguageId[];

export function getPreferredLanguage(): LanguageId {
  try {
    const value = localStorage.getItem(LANG_KEY);
    if (value && value in LANGUAGE_LABELS) return value as LanguageId;
  } catch {
    // no storage (server render or strict privacy mode)
  }
  return "python";
}

export function setPreferredLanguage(language: LanguageId) {
  try {
    localStorage.setItem(LANG_KEY, language);
  } catch {
    // ignore
  }
}

import type { BattleMode } from "./types";

const MODE_KEY = "codebattle_mode";

export const MODE_INFO: Record<BattleMode, { label: string; detail: string }> = {
  quick: { label: "Quick duel", detail: "1 question · first to solve wins" },
  marathon: { label: "Marathon", detail: "10 rounds · 1 answer each" },
};

export const MODES_LIST = Object.keys(MODE_INFO) as BattleMode[];

export function getPreferredMode(): BattleMode {
  try {
    const value = localStorage.getItem(MODE_KEY);
    if (value === "quick" || value === "marathon") return value;
  } catch {
    // no storage
  }
  return "quick";
}

export function setPreferredMode(mode: BattleMode) {
  try {
    localStorage.setItem(MODE_KEY, mode);
  } catch {
    // ignore
  }
}

import type { Level, PublicProblem } from "./types";

const LEVEL_KEY = "codebattle_level";

export const LEVEL_INFO: Record<Level, { label: string; detail: string }> = {
  beginner: { label: "Beginner", detail: "Easy · 10 min duel · 2 min rounds" },
  intermediate: { label: "Intermediate", detail: "Medium · 12 min duel · 3 min rounds" },
  advanced: { label: "Advanced", detail: "Hard · 15 min duel · 4 min rounds" },
};

export const LEVELS_LIST = Object.keys(LEVEL_INFO) as Level[];

// What each problem difficulty is called in the game
export const DIFFICULTY_LABEL: Record<PublicProblem["difficulty"], string> = {
  easy: "Beginner",
  medium: "Intermediate",
  hard: "Advanced",
};

export function getPreferredLevel(): Level {
  try {
    const value = localStorage.getItem(LEVEL_KEY);
    if (value && value in LEVEL_INFO) return value as Level;
  } catch {
    // no storage
  }
  return "beginner";
}

export function setPreferredLevel(level: Level) {
  try {
    localStorage.setItem(LEVEL_KEY, level);
  } catch {
    // ignore
  }
}

// Ranked tier badge colours
export const TIER_STYLE: Record<string, string> = {
  Bronze: "bg-[#F1D3B3]",
  Silver: "bg-[#E3E8DF]",
  Gold: "bg-sun",
  Platinum: "bg-green-tint",
  Diamond: "bg-[#CDEFFF]",
};
