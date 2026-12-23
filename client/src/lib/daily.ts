import { request } from "./auth";
import type { DailyBoard } from "./types";

export function fetchDaily(): Promise<DailyBoard> {
  return request<DailyBoard>("/api/daily");
}

// 83450 ms → "1:23"
export function formatDuration(ms: number) {
  const total = Math.floor(ms / 1000);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}
