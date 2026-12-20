export type LanguageId = "python" | "javascript" | "java" | "cpp";

export interface LanguageConfig {
  label: string;
  image: string;
  fileName: string;
  runCommand: string;
  timeoutMs: number;
  memory: string;
  cpus: string;
  pids: string;
  compileErrorPattern?: RegExp; // how to recognise a compile failure in stderr
}

export const LANGUAGES: Record<LanguageId, LanguageConfig> = {
  python: {
    label: "Python 3.13",
    image: "python:3.13-alpine",
    fileName: "main.py",
    runCommand: "exec python3 /tmp/main.py",
    timeoutMs: 3000,
    memory: "128m",
    cpus: "0.5",
    pids: "64",
  },
  javascript: {
    label: "JavaScript (Node 22)",
    image: "node:22-alpine",
    fileName: "main.js",
    runCommand: "exec node /tmp/main.js",
    timeoutMs: 3000,
    memory: "128m",
    cpus: "0.5",
    pids: "64",
  },
  java: {
    label: "Java 21",
    image: "eclipse-temurin:21-jdk-alpine",
    fileName: "Main.java",
    // Single-file launch: compiles in memory and runs. Flags make the JVM start faster.
    runCommand: "exec java -XX:+UseSerialGC -XX:TieredStopAtLevel=1 -Xmx128m /tmp/Main.java",
    timeoutMs: 10000,
    memory: "384m",
    cpus: "1",
    pids: "128",
    compileErrorPattern: /error: compilation failed/,
  },
  cpp: {
    label: "C++20 (g++)",
    image: "codebattle-cpp:latest",
    fileName: "main.cpp",
    runCommand:
      '(g++ -O2 -std=c++20 -o /tmp/main /tmp/main.cpp || { echo "__COMPILE_ERROR__" >&2; exit 1; }) && exec /tmp/main',
    timeoutMs: 10000,
    memory: "512m",
    cpus: "1",
    pids: "64",
    compileErrorPattern: /__COMPILE_ERROR__/,
  },
};

export function isLanguageId(value: string): value is LanguageId {
  return Object.hasOwn(LANGUAGES, value);
}
