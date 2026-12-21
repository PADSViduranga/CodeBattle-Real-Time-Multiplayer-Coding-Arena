import type { User } from "./types";

const API = process.env.NEXT_PUBLIC_SERVER_URL ?? "http://localhost:4000";
const TOKEN_KEY = "codebattle_token";

// Error that keeps the server's status and code (e.g. EMAIL_NOT_VERIFIED)
export class ApiError extends Error {
  constructor(message: string, public status: number, public code?: string, public data: Record<string, unknown> = {}) {
    super(message);
  }
}

export function getToken(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setToken(token: string) {
  try {
    localStorage.setItem(TOKEN_KEY, token);
  } catch {
    // storage unavailable — user just won't stay logged in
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
  if (!res.ok) throw new ApiError(data.error ?? `Request failed (${res.status})`, res.status, data.code, data);
  return data as T;
}

export async function login(identifier: string, password: string): Promise<User> {
  const data = await request<{ token: string; user: User }>("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ identifier, password }),
  });
  setToken(data.token);
  return data.user;
}

export async function register(username: string, email: string, password: string) {
  return request<{ message: string; email: string; emailSent: boolean }>("/api/auth/register", {
    method: "POST",
    body: JSON.stringify({ username, email, password }),
  });
}

export async function verifyEmail(token: string): Promise<User> {
  const data = await request<{ token: string; user: User }>("/api/auth/verify-email", {
    method: "POST",
    body: JSON.stringify({ token }),
  });
  setToken(data.token);
  return data.user;
}

export async function resendVerification(email: string): Promise<string> {
  const data = await request<{ message: string }>("/api/auth/resend-verification", {
    method: "POST",
    body: JSON.stringify({ email }),
  });
  return data.message;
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

export async function forgotPassword(email: string): Promise<string> {
  const data = await request<{ message: string }>("/api/auth/forgot-password", {
    method: "POST",
    body: JSON.stringify({ email }),
  });
  return data.message;
}

export async function resetPassword(token: string, password: string): Promise<User> {
  const data = await request<{ token: string; user: User }>("/api/auth/reset-password", {
    method: "POST",
    body: JSON.stringify({ token, password }),
  });
  setToken(data.token);
  return data.user;
}
