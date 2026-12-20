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
