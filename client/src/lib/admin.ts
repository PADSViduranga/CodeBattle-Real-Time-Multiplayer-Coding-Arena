import { getToken, request } from "./auth";
import type { EndReason, JudgeResult, LanguageId, QuestionContent, QuestionKind, TestCase } from "./types";

function authHeader(): Record<string, string> {
  const token = getToken();
  if (!token) throw new Error("Not logged in");
  return { Authorization: `Bearer ${token}` };
}

const get = <T>(path: string) => request<T>(`/api/admin${path}`, { headers: authHeader() });
const send = <T>(method: string, path: string, body?: unknown) =>
  request<T>(`/api/admin${path}`, { method, headers: authHeader(), body: body === undefined ? undefined : JSON.stringify(body) });

export interface AdminLogEntry {
  at: number;
  admin: string;
  action: string;
  target: string;
}

export interface AdminDashboard {
  counts: {
    players: number;
    confirmed: number;
    signupsToday: number;
    banned: number;
    matchesTotal: number;
    matchesToday: number;
    problems: number;
    hiddenProblems: number;
  };
  online: number;
  live: number;
  queues: { quick: number; marathon: number };
  sandbox: { waiting?: number; active?: number; failed?: number };
  log: AdminLogEntry[];
}

export interface AdminUser {
  id: string;
  username: string;
  email: string | null;
  role: "player" | "admin";
  rating: number;
  emailVerified: boolean;
  bannedAt: string | null;
  banReason: string | null;
  createdAt: string;
  games: number;
}

export type UserAction = "ban" | "unban" | "verify-email" | "reset-rating" | "make-admin" | "remove-admin";

export interface AdminProblemSummary {
  id: string;
  kind: QuestionKind;
  title: string;
  difficulty: "easy" | "medium" | "hard";
  hidden: boolean;
  tests: number;
  plays: number;
  createdAt: string;
}

export interface AdminProblem {
  id: string;
  kind?: QuestionKind;
  title: string;
  difficulty: "easy" | "medium" | "hard";
  description: string;
  examples: TestCase[];
  tests: TestCase[];
  hidden: boolean;
  // Question bank data, answers included (admins only)
  content?: QuestionContent & { answer?: string | number; solution?: string };
}

export interface AdminMatch {
  id: string;
  mode: string;
  problem: string | null;
  player1Name: string;
  player2Name: string;
  winnerName: string | null;
  endReason: EndReason;
  player1Score: number | null;
  player2Score: number | null;
  player1RatingChange: number | null;
  player2RatingChange: number | null;
  endedAt: string;
}

export interface LiveBattle {
  roomId: string;
  mode: string;
  round: number;
  totalRounds: number;
  player1: string;
  player2: string;
  score1: number;
  score2: number;
  startedAt: number;
  roundEndsAt: number;
}

export const fetchDashboard = () => get<AdminDashboard>("/dashboard");

export const searchUsers = async (q: string, page = 0) =>
  (await get<{ users: AdminUser[] }>(`/users?q=${encodeURIComponent(q)}&page=${page}`)).users;

export const userAction = (id: string, action: UserAction, reason?: string) =>
  send<{ user: AdminUser; message: string }>("POST", `/users/${id}/${action}`, { reason });

export const listProblems = async () => (await get<{ problems: AdminProblemSummary[] }>("/problems")).problems;
export const getProblem = async (id: string) => (await get<{ problem: AdminProblem }>(`/problems/${encodeURIComponent(id)}`)).problem;
export const createProblem = (p: AdminProblem) => send<{ problem: AdminProblem; message: string }>("POST", "/problems", p);
export const updateProblem = (id: string, p: AdminProblem) =>
  send<{ problem: AdminProblem; message: string }>("PUT", `/problems/${encodeURIComponent(id)}`, p);
export const setProblemHidden = (id: string, hidden: boolean) =>
  send<{ message: string }>("POST", `/problems/${encodeURIComponent(id)}/hide`, { hidden });
export const deleteProblem = (id: string) => send<{ message: string }>("DELETE", `/problems/${encodeURIComponent(id)}`);
export const checkTests = async (language: LanguageId, code: string, tests: TestCase[]) =>
  (await send<{ result: JudgeResult }>("POST", "/problems/check", { language, code, tests })).result;

export const listMatches = async (page = 0) => (await get<{ matches: AdminMatch[] }>(`/matches?page=${page}`)).matches;
export const listLive = async () => (await get<{ battles: LiveBattle[] }>("/live")).battles;
export const forceEnd = (roomId: string) => send<{ message: string }>("POST", `/live/${roomId}/end`);
