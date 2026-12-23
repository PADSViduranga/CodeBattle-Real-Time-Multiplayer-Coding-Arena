export type LanguageId = "python" | "javascript" | "java" | "cpp";
export type BattleMode = "quick" | "marathon";
export type Level = "beginner" | "intermediate" | "advanced";

export interface HintReveal {
  index: number;
  number: number;
  text: string;
  penalty: number;
  left: number;
}

export interface LevelInfo {
  xp: number;
  level: number;
  name: string;
  levelXp: number;
  nextLevelXp: number | null;
}

export interface Achievement {
  code: string;
  emoji: string;
  title: string;
  description: string;
  earnedAt?: string | null;
}

export interface MatchProgress extends LevelInfo {
  xpGained: number;
  leveledUp: boolean;
  winStreak: number;
  tier: string;
  newAchievements: Achievement[];
}

export interface Reaction {
  playerId: string;
  emoji: string;
}

export interface Player {
  id: string;
  name: string;
}

export interface TestCase {
  input: string;
  expectedOutput: string;
}

// code: write a program; fix: fix one buggy line; blank: type the missing line;
// output: type what the program prints; choice: pick one of four answers
export type QuestionKind = "code" | "fix" | "blank" | "output" | "choice";

export interface QuestionContent {
  language?: LanguageId;
  code?: string;      // fix: the buggy program; output: the program to read; choice: optional snippet
  template?: string;  // blank: the program with ____ where the missing line goes
  options?: string[]; // choice
}

export interface PublicProblem {
  id: string;
  kind?: QuestionKind;
  title: string;
  difficulty: "easy" | "medium" | "hard";
  description: string;
  examples: TestCase[];
  starterCode: Record<LanguageId, string>;
  content?: QuestionContent;
}

export interface RoundInfo {
  index: number; // 0-based
  problem: PublicProblem;
  endsAt: number;
  durationMs?: number; // base time + bonus
  bonusMs?: number;    // leftover time carried from earlier questions
}

export interface BattleStart {
  roomId: string;
  players: Player[];
  mode: BattleMode;
  level?: Level;
  private?: boolean;
  totalRounds: number;
  roundMs: number;
  round: RoundInfo;
}

export interface RoundStart {
  roomId: string;
  round: RoundInfo;
  scores: Record<string, number>;
}

export interface RoundSolved {
  roomId: string;
  index: number;
  playerId: string;
  points: number;
  scores: Record<string, number>;
  hintsUsed?: number;
  combo?: number;
  comboBonus?: number;
}

export interface RoundFailed {
  roomId: string;
  index: number;
  playerId: string;
  penalty: number;
  scores: Record<string, number>;
}

export interface RoundEnd {
  roomId: string;
  index: number;
  winnerId: string | null;
  reason: "solved" | "both_solved" | "both_failed" | "time_up";
  roundPoints: Record<string, number>;
  scores: Record<string, number>;
  isLast: boolean;
  carriedMs?: number; // leftover time going to the next question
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
  round?: number;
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

export interface RunOutput {
  stdout: string;
  stderr: string;
  exitCode: number | null;
  timedOut: boolean;
  outputLimitExceeded: boolean;
  compileError: boolean;
  durationMs: number;
}

export type EndReason = "solved" | "time_up" | "forfeit" | "rounds" | "admin";

export interface BattleEnd {
  roomId: string;
  winnerId: string | null;
  reason: EndReason;
  ratingChanges?: Record<string, number>;
  scores?: Record<string, number>;
  progress?: Record<string, MatchProgress>;
}

export interface User {
  id: string;
  username: string;
  rating: number;
  role?: "player" | "admin";
  email?: string | null;
  pendingEmail?: string | null;
  usernameChangedAt?: string | null;
  createdAt?: string;
  xp?: number;
  winStreak?: number;
  level?: LevelInfo;
  tier?: string;
}

export interface LeaderboardEntry {
  rank: number;
  username: string;
  rating: number;
  gamesPlayed: number;
  wins: number;
  tier?: string;
  level?: number;
}

export interface MatchHistoryItem {
  id: string;
  problem: string;
  opponent: string;
  result: "win" | "loss" | "draw";
  ratingChange: number | null;
  endReason: EndReason;
  endedAt: string;
  mode?: BattleMode;
  level?: Level;
  myScore?: number | null;
  rivalScore?: number | null;
}

export interface ProfileMatch {
  id: string;
  problem: string;
  opponent: string;
  opponentIsUser: boolean;
  result: "win" | "loss" | "draw";
  ratingChange: number | null;
  endReason: EndReason;
  mode: BattleMode;
  myScore: number | null;
  rivalScore: number | null;
  endedAt: string;
}

export interface Profile {
  username: string;
  rating: number;
  rank: number | null;
  memberSince: string;
  role?: "player" | "admin";
  stats: {
    games: number;
    wins: number;
    losses: number;
    draws: number;
    winRate: number;
    quickGames: number;
    marathonGames: number;
    bestStreak: number;
    currentStreak: number;
    favouriteLanguage: LanguageId | null;
  };
  ratingHistory: { at: string; rating: number }[];
  recent: ProfileMatch[];
  progress?: LevelInfo & { tier: string; winStreak: number; bestStreak: number };
  achievements?: Achievement[];
}

// This round's answer state, restored after a refresh
export interface ResumeState {
  index: number;
  solvedPoints: number | null;
  failedPenalty: number | null;
  attempted: boolean;
  hints?: string[];
}

export interface BattleResume {
  battle: BattleStart;
  scores: Record<string, number>;
  me: Omit<ResumeState, "index">;
  roundOver: boolean;
}

export type SoloKind = "practice" | "daily";

export interface SoloProblem {
  kind: SoloKind;
  level: Level;
  day?: string;
  problem: PublicProblem;
  startedAt: number;
  hints: string[];
  hintsAvailable: number;
  solved: { timeMs: number; rank?: number; hintsUsed?: number } | null;
  dailyStreak?: number;
}

export interface SoloResult {
  kind: SoloKind;
  result: JudgeResult;
  solved: boolean;
  timeMs?: number;
  correctAnswer?: string | number; // output and choice questions: shown after you answer
  daily?: {
    rank: number;
    firstSolve: boolean;
    xpGained?: number;
    dailyStreak?: number;
    level?: LevelInfo;
    leveledUp?: boolean;
    newAchievements?: Achievement[];
  };
}

export interface DailyBoard {
  day: string;
  problemTitle: string | null;
  solvers: number;
  leaderboard: { rank: number; username: string; timeMs: number; language: LanguageId; hintsUsed: number }[];
}
