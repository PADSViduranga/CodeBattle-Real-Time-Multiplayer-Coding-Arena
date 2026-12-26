// A guest "session": set when someone chooses to play without an account,
// so they get the home page too. Cleared on log out.
const GUEST_KEY = "codebattle_guest";
const GUEST_NAME_KEY = "codebattle_guest_name";

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // Storage can be blocked; the guest then just sees the landing page next time
  }
}

export const isGuest = () => read(GUEST_KEY) === "1";
export const startGuest = () => write(GUEST_KEY, "1");
export const endGuest = () => write(GUEST_KEY, null);

export const getGuestName = () => read(GUEST_NAME_KEY) ?? "";
export const saveGuestName = (name: string) => write(GUEST_NAME_KEY, name.trim() ? name.slice(0, 20) : null);
