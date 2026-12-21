import { clearToken, getToken, request, setToken } from "./auth";
import type { Profile, User } from "./types";

function authHeader(): Record<string, string> {
  const token = getToken();
  if (!token) throw new Error("Not logged in");
  return { Authorization: `Bearer ${token}` };
}

const post = <T>(path: string, body: unknown, auth = true) =>
  request<T>(path, { method: "POST", headers: auth ? authHeader() : {}, body: JSON.stringify(body) });

export async function fetchMyProfile(): Promise<Profile> {
  return (await request<{ profile: Profile }>("/api/profile/me", { headers: authHeader() })).profile;
}

export async function fetchPublicProfile(username: string): Promise<Profile> {
  return (await request<{ profile: Profile }>(`/api/users/${encodeURIComponent(username)}`)).profile;
}

export async function changePassword(currentPassword: string, newPassword: string): Promise<string> {
  return (await post<{ message: string }>("/api/account/password", { currentPassword, newPassword })).message;
}

export async function changeUsername(username: string): Promise<{ message: string; user: User }> {
  const data = await post<{ message: string; token: string; user: User }>("/api/account/username", { username });
  setToken(data.token); // the login token carries the username
  return data;
}

export async function changeEmail(email: string, password: string): Promise<string> {
  return (await post<{ message: string }>("/api/account/email", { email, password })).message;
}

export async function confirmEmailChange(token: string): Promise<string> {
  return (await post<{ message: string }>("/api/account/confirm-email", { token }, false)).message;
}

export async function deleteAccount(password: string, confirm: string): Promise<string> {
  const data = await post<{ message: string }>("/api/account/delete", { password, confirm });
  clearToken();
  return data.message;
}
