import { getToken, request } from "./auth";
import type { LeaderboardEntry, MatchHistoryItem } from "./types";

export async function fetchLeaderboard(): Promise<LeaderboardEntry[]> {
  const data = await request<{ leaderboard: LeaderboardEntry[] }>("/api/leaderboard");
  return data.leaderboard;
}

export async function fetchMyMatches(): Promise<MatchHistoryItem[]> {
  const token = getToken();
  if (!token) throw new Error("Not logged in");
  const data = await request<{ matches: MatchHistoryItem[] }>("/api/matches/me", {
    headers: { Authorization: `Bearer ${token}` },
  });
  return data.matches;
}
