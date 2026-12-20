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
  quick: { label: "Quick duel", detail: "1 question · 10 min" },
  marathon: { label: "Marathon", detail: "10 rounds · points for speed" },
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
