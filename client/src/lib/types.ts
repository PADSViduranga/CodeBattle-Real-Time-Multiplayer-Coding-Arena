export type LanguageId = "python" | "javascript" | "java" | "cpp";

export interface Player {
  id: string;
  name: string;
}

export interface TestCase {
  input: string;
  expectedOutput: string;
}

export interface PublicProblem {
  id: string;
  title: string;
  difficulty: "easy" | "medium" | "hard";
  description: string;
  examples: TestCase[];
  starterCode: Record<LanguageId, string>;
}

export interface BattleStart {
  roomId: string;
  players: Player[];
  problem: PublicProblem;
  endsAt: number;
}

export type Verdict =
  | "passed"
  | "wrong_answer"
  | "compile_error"
  | "runtime_error"
  | "time_limit_exceeded"
  | "output_limit_exceeded";

export interface Progress {
  playerId: string;
  passed: number;
  total: number;
  verdict: Verdict;
}

export interface TestResult {
  index: number;
  verdict: Verdict;
  durationMs: number;
  stderr?: string;
}

export interface JudgeResult {
  passed: number;
  total: number;
  verdict: Verdict;
  results: TestResult[];
}

export interface BattleEnd {
  roomId: string;
  winnerId: string | null;
  reason: "solved" | "time_up" | "forfeit";
  ratingChanges?: Record<string, number>;
}

export interface User {
  id: string;
  username: string;
  rating: number;
}

export interface LeaderboardEntry {
  rank: number;
  username: string;
  rating: number;
  gamesPlayed: number;
  wins: number;
}

export interface MatchHistoryItem {
  id: string;
  problem: string;
  opponent: string;
  result: "win" | "loss" | "draw";
  ratingChange: number | null;
  endReason: "solved" | "time_up" | "forfeit";
  endedAt: string;
}

export interface RunOutput {
  stdout: string;
  stderr: string;
  exitCode: number | null;
  timedOut: boolean;
  outputLimitExceeded: boolean;
  compileError: boolean;
  durationMs: number;
}
