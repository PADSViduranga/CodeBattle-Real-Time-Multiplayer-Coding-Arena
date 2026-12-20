export type LanguageId = "python" | "javascript";

export interface LanguageConfig {
  image: string;
  fileName: string;
  runCommand: string;
}

export const LANGUAGES: Record<LanguageId, LanguageConfig> = {
  python: {
    image: "python:3.13-alpine",
    fileName: "main.py",
    runCommand: "python3 /tmp/main.py",
  },
  javascript: {
    image: "node:22-alpine",
    fileName: "main.js",
    runCommand: "node /tmp/main.js",
  },
};

export function isLanguageId(value: string): value is LanguageId {
  return Object.hasOwn(LANGUAGES, value);
}
