import type { User } from "./types";

const API = process.env.NEXT_PUBLIC_SERVER_URL ?? "http://localhost:4000";
const TOKEN_KEY = "codebattle_token";

export function getToken(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

function setToken(token: string) {
  try {
    localStorage.setItem(TOKEN_KEY, token);
  } catch {
    // storage unavailable (e.g. strict private mode) — user just won't stay logged in
  }
}

export function clearToken() {
  try {
    localStorage.removeItem(TOKEN_KEY);
  } catch {
    // ignore
  }
}

export async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    ...init,
    headers: { "Content-Type": "application/json", ...(init.headers ?? {}) },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? `Request failed (${res.status})`);
  return data as T;
}

export async function authenticate(
  mode: "login" | "register",
  username: string,
  password: string
): Promise<User> {
  const data = await request<{ token: string; user: User }>(`/api/auth/${mode}`, {
    method: "POST",
    body: JSON.stringify({ username, password }),
  });
  setToken(data.token);
  return data.user;
}

export async function fetchMe(): Promise<User | null> {
  const token = getToken();
  if (!token) return null;
  try {
    const data = await request<{ user: User }>("/api/auth/me", {
      headers: { Authorization: `Bearer ${token}` },
    });
    return data.user;
  } catch {
    clearToken(); // expired or invalid token
    return null;
  }
}
