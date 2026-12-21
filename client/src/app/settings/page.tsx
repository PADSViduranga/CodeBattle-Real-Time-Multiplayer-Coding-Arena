"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { AppNav } from "@/components/AppNav";
import { Button, LinkButton } from "@/components/ui/Button";
import { PasswordInput } from "@/components/ui/PasswordInput";
import { Mascot } from "@/components/ui/Mascot";
import { clearToken, fetchMe } from "@/lib/auth";
import { changeEmail, changePassword, changeUsername, deleteAccount } from "@/lib/account";
import { reconnectSocket } from "@/lib/socket";
import type { User } from "@/lib/types";

const INPUT = "w-full rounded-xl border-[3px] border-ink bg-white px-3.5 py-2.5 font-bold outline-none focus:bg-green-tint";
const COOLDOWN_MS = 30 * 24 * 60 * 60 * 1000;

type Status = { kind: "ok" | "error"; text: string } | null;
const errorText = (err: unknown) => (err instanceof Error ? err.message : "Something went wrong");

function Message({ status }: { status: Status }) {
  if (!status) return null;
  return (
    <p role="status" className={`rounded-xl border-[3px] border-ink px-3 py-2 text-sm font-extrabold ${status.kind === "ok" ? "bg-green-tint" : "bg-rival-tint"}`}>
      {status.text}
    </p>
  );
}

function Section({ title, children, danger }: { title: string; children: ReactNode; danger?: boolean }) {
  return (
    <section className={`cb-rise rounded-3xl border-[3px] border-ink p-6 shadow-chunky ${danger ? "bg-rival-tint" : "bg-white"}`}>
      <h2 className="font-display text-2xl font-semibold">{title}</h2>
      <div className="mt-4">{children}</div>
    </section>
  );
}

function UsernameSection({ user, onChanged }: { user: User; onChanged: (u: User) => void }) {
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<Status>(null);
  const changedAt = user.usernameChangedAt ? new Date(user.usernameChangedAt).getTime() : 0;
  const nextAllowed = changedAt + COOLDOWN_MS;
  const [now] = useState(() => Date.now());
  const locked = changedAt > 0 && nextAllowed > now;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setStatus(null);
    try {
      const data = await changeUsername(name.trim());
      onChanged({ ...user, username: data.user.username, usernameChangedAt: new Date().toISOString() });
      reconnectSocket(); // battles use the new name straight away
      setStatus({ kind: "ok", text: data.message });
      setName("");
    } catch (err) {
      setStatus({ kind: "error", text: errorText(err) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Section title="Username">
      <form onSubmit={submit} className="space-y-3">
        <p className="font-bold text-muted">
          You&apos;re <span className="text-ink">{user.username}</span>. You can change it once every 30 days.
        </p>
        {locked ? (
          <p className="font-extrabold">Next change possible on {new Date(nextAllowed).toDateString()}.</p>
        ) : (
          <>
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="New username (3-20 letters, numbers, _)"
              autoComplete="username" maxLength={20} className={INPUT} />
            <Button type="submit" variant="green" size="sm" disabled={busy || name.trim().length < 3}>
              {busy ? "Saving…" : "Change username"}
            </Button>
          </>
        )}
        <Message status={status} />
      </form>
    </Section>
  );
}

function EmailSection({ user }: { user: User }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<Status>(null);
  const [pending, setPending] = useState(user.pendingEmail ?? null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setStatus(null);
    try {
      setStatus({ kind: "ok", text: await changeEmail(email, password) });
      setPending(email.trim().toLowerCase());
      setEmail("");
      setPassword("");
    } catch (err) {
      setStatus({ kind: "error", text: errorText(err) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Section title="Email">
      <form onSubmit={submit} className="space-y-3">
        <p className="font-bold text-muted">Current email: <span className="text-ink">{user.email ?? "none"}</span></p>
        {pending && (
          <p className="rounded-xl border-2 border-ink bg-sun-tint px-3 py-2 text-sm font-extrabold">
            Waiting for you to confirm <span className="underline">{pending}</span>. Check that inbox.
          </p>
        )}
        <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="New email"
          autoComplete="email" maxLength={254} className={INPUT} />
        <PasswordInput value={password} onChange={setPassword} placeholder="Your password" autoComplete="current-password" />
        <Button type="submit" variant="green" size="sm" disabled={busy || !email || !password}>
          {busy ? "Sending…" : "Send confirmation link"}
        </Button>
        <Message status={status} />
      </form>
    </Section>
  );
}

function PasswordSection() {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<Status>(null);
  const match = next.length > 0 && next === confirm;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!match) return;
    setBusy(true);
    setStatus(null);
    try {
      setStatus({ kind: "ok", text: await changePassword(current, next) });
      setCurrent("");
      setNext("");
      setConfirm("");
    } catch (err) {
      setStatus({ kind: "error", text: errorText(err) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Section title="Password">
      <form onSubmit={submit} className="space-y-3">
        <PasswordInput value={current} onChange={setCurrent} placeholder="Current password" autoComplete="current-password" />
        <PasswordInput value={next} onChange={setNext} placeholder="New password (8+ characters)" autoComplete="new-password" />
        <PasswordInput value={confirm} onChange={setConfirm} placeholder="Confirm new password" autoComplete="new-password" />
        {confirm.length > 0 && (
          <p className={`text-sm font-extrabold ${match ? "text-green-dark" : "text-[#B3261E]"}`}>
            {match ? "Passwords match ✓" : "Passwords don't match"}
          </p>
        )}
        <Button type="submit" variant="green" size="sm" disabled={busy || !current || next.length < 8 || !match}>
          {busy ? "Saving…" : "Change password"}
        </Button>
        <Message status={status} />
      </form>
    </Section>
  );
}

function DeleteSection() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<Status>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setStatus(null);
    try {
      await deleteAccount(password, confirm);
      reconnectSocket(); // drop the deleted account's live connection
      router.replace("/");
    } catch (err) {
      setStatus({ kind: "error", text: errorText(err) });
      setBusy(false);
    }
  };

  return (
    <Section title="Delete account" danger>
      <form onSubmit={submit} className="space-y-3">
        <p className="font-bold">
          This can&apos;t be undone. You&apos;ll be logged out, your name becomes &quot;deleted player&quot; in match histories,
          and nobody can log in to this account again.
        </p>
        <PasswordInput value={password} onChange={setPassword} placeholder="Your password" autoComplete="current-password" />
        <input value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder='Type DELETE to confirm'
          autoComplete="off" className={INPUT} />
        <Button type="submit" variant="ink" size="sm" disabled={busy || !password || confirm !== "DELETE"}>
          {busy ? "Deleting…" : "Delete my account"}
        </Button>
        <Message status={status} />
      </form>
    </Section>
  );
}

export default function SettingsPage() {
  const [user, setUser] = useState<User | null | undefined>(undefined);

  useEffect(() => {
    void fetchMe().then(setUser);
  }, []);

  const logout = () => {
    clearToken();
    setUser(null);
  };

  return (
    <div className="min-h-screen bg-ground">
      <AppNav active="settings" user={user ?? null} onLogout={logout} />
      <main className="mx-auto flex max-w-[720px] flex-col gap-6 px-8 pb-16 pt-11">
        <h1 className="font-display text-[54px] font-bold">Settings</h1>

        {user === undefined && <p className="cb-pulse font-extrabold text-muted">Loading…</p>}

        {user === null && (
          <div className="cb-rise flex flex-wrap items-center gap-8 rounded-3xl border-[3px] border-ink bg-white p-8 shadow-chunky">
            <Mascot mood="search" size={110} className="cb-bob" />
            <div className="flex-[1_1_300px]">
              <p className="font-display text-2xl font-semibold">Log in first</p>
              <p className="mt-1 font-bold text-muted">Settings are for logged-in players.</p>
              <LinkButton href="/play" className="mt-4">Log in</LinkButton>
            </div>
          </div>
        )}

        {user && (
          <>
            <UsernameSection user={user} onChanged={setUser} />
            <EmailSection user={user} />
            <PasswordSection />
            <DeleteSection />
            <Link href="/profile" className="font-extrabold underline">Back to your profile</Link>
          </>
        )}
      </main>
    </div>
  );
}
