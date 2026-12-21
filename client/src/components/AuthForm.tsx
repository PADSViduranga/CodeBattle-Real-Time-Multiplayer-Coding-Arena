"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { PasswordInput } from "@/components/ui/PasswordInput";
import { ApiError, forgotPassword, login, register, resendVerification } from "@/lib/auth";
import type { User } from "@/lib/types";

type Mode = "login" | "register" | "forgot";

const INPUT =
  "w-full rounded-xl border-[3px] border-ink bg-white px-3.5 py-2.5 font-bold outline-none focus:bg-green-tint";

interface AuthFormProps {
  onLoggedIn: (user: User) => void;
}

export function AuthForm({ onLoggedIn }: AuthFormProps) {
  const [mode, setMode] = useState<Mode>("login");
  const [identifier, setIdentifier] = useState(""); // login: username or email
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState(""); // sign-up: type the password twice
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [unverifiedEmail, setUnverifiedEmail] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const switchMode = (m: Mode) => {
    setMode(m);
    setConfirm("");
    setError(null);
    setNotice(null);
    setUnverifiedEmail(null);
  };

  const submit = async () => {
    if (mode === "register" && password !== confirm) {
      setError("Passwords don't match");
      return;
    }
    setError(null);
    setNotice(null);
    setUnverifiedEmail(null);
    setLoading(true);
    try {
      if (mode === "login") {
        onLoggedIn(await login(identifier, password));
      } else if (mode === "register") {
        const res = await register(username, email, password);
        setSentTo(res.email);
        if (!res.emailSent) setNotice(res.message);
      } else {
        setNotice(await forgotPassword(email));
      }
    } catch (err) {
      if (err instanceof ApiError && err.code === "EMAIL_NOT_VERIFIED") {
        setUnverifiedEmail(typeof err.data.email === "string" ? err.data.email : null);
      }
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  };

  const resend = async (to: string) => {
    setError(null);
    try {
      setNotice(await resendVerification(to));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    }
  };

  // ---------- After sign-up: check your inbox ----------
  if (sentTo) {
    return (
      <div className="cb-rise space-y-3 rounded-2xl border-[3px] border-ink bg-green-tint p-5">
        <p className="font-display text-2xl font-semibold">Check your inbox!</p>
        <p className="font-bold">
          We sent a confirmation link to <span className="underline">{sentTo}</span>. Click it to finish signing up.
        </p>
        {notice && <p className="rounded-xl border-2 border-ink bg-white px-3 py-2 text-sm font-extrabold">{notice}</p>}
        {error && <p className="rounded-xl border-2 border-ink bg-rival-tint px-3 py-2 text-sm font-extrabold">{error}</p>}
        <div className="flex flex-wrap gap-2.5">
          <Button variant="white" size="sm" onClick={() => void resend(sentTo)}>Resend email</Button>
          <Button variant="sun" size="sm" onClick={() => { setSentTo(null); switchMode("login"); }}>Back to log in</Button>
        </div>
      </div>
    );
  }

  // ---------- Forgot password ----------
  if (mode === "forgot") {
    return (
      <form onSubmit={(e) => { e.preventDefault(); void submit(); }} className="cb-rise space-y-3">
        <p className="font-display text-2xl font-semibold">Forgot your password?</p>
        <p className="font-bold text-muted">Enter your email and we&apos;ll send you a reset link.</p>
        <label className="block">
          <span className="sr-only">Email</span>
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email"
            autoComplete="email" maxLength={254} className={INPUT} />
        </label>
        {error && <p className="rounded-xl border-[3px] border-ink bg-rival-tint px-3 py-2 text-sm font-extrabold">{error}</p>}
        {notice && <p className="rounded-xl border-[3px] border-ink bg-green-tint px-3 py-2 text-sm font-extrabold">{notice}</p>}
        <div className="flex flex-wrap gap-2.5">
          <Button type="submit" variant="green" size="sm" disabled={loading || !email}>
            {loading ? "Sending…" : "Send reset link"}
          </Button>
          <Button type="button" variant="white" size="sm" onClick={() => switchMode("login")}>Back to log in</Button>
        </div>
      </form>
    );
  }

  const tab = (m: Mode, label: string) => (
    <button type="button" onClick={() => switchMode(m)} aria-pressed={mode === m}
      className={`flex-1 rounded-lg py-2 font-extrabold ${mode === m ? "bg-ink text-white" : "hover:bg-green-tint"}`}>
      {label}
    </button>
  );

  const passwordsMatch = password.length > 0 && password === confirm;
  const canSubmit = mode === "login" ? identifier && password : username && email && password && passwordsMatch;

  return (
    <form onSubmit={(e) => { e.preventDefault(); void submit(); }} className="space-y-3">
      <div className="flex gap-1 rounded-xl border-[3px] border-ink bg-white p-1">
        {tab("login", "Log in")}
        {tab("register", "Sign up")}
      </div>

      {mode === "login" ? (
        <label className="block">
          <span className="sr-only">Username or email</span>
          <input value={identifier} onChange={(e) => setIdentifier(e.target.value)} placeholder="Username or email"
            autoComplete="username" maxLength={254} className={INPUT} />
        </label>
      ) : (
        <>
          <label className="block">
            <span className="sr-only">Username</span>
            <input value={username} onChange={(e) => setUsername(e.target.value)} placeholder="Username (3-20 letters, numbers, _)"
              autoComplete="username" maxLength={20} className={INPUT} />
          </label>
          <label className="block">
            <span className="sr-only">Email</span>
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email"
              autoComplete="email" maxLength={254} className={INPUT} />
          </label>
        </>
      )}

      <PasswordInput
        value={password}
        onChange={setPassword}
        placeholder={mode === "register" ? "Password (8+ characters)" : "Password"}
        autoComplete={mode === "register" ? "new-password" : "current-password"}
      />

      {mode === "register" && (
        <>
          <PasswordInput
            value={confirm}
            onChange={setConfirm}
            placeholder="Confirm password"
            autoComplete="new-password"
          />
          {confirm.length > 0 && (
            <p role="status" className={`text-sm font-extrabold ${passwordsMatch ? "text-green-dark" : "text-[#B3261E]"}`}>
              {passwordsMatch ? "Passwords match ✓" : "Passwords don't match"}
            </p>
          )}
        </>
      )}

      {mode === "login" && (
        <button type="button" onClick={() => switchMode("forgot")} className="text-sm font-extrabold underline hover:text-green-dark">
          Forgot password?
        </button>
      )}

      {error && (
        <div className="rounded-xl border-[3px] border-ink bg-rival-tint px-3 py-2 text-sm font-extrabold">
          {error}
          {unverifiedEmail && (
            <button type="button" onClick={() => void resend(unverifiedEmail)} className="ml-2 underline">
              Resend email
            </button>
          )}
        </div>
      )}
      {notice && <p className="rounded-xl border-[3px] border-ink bg-green-tint px-3 py-2 text-sm font-extrabold">{notice}</p>}

      <Button type="submit" variant="green" className="w-full" disabled={loading || !canSubmit}>
        {loading ? "Please wait…" : mode === "login" ? "Log in" : "Create account"}
      </Button>
    </form>
  );
}
