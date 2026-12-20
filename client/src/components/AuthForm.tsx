"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";

type Mode = "login" | "register";

interface AuthFormProps {
  onAuth: (mode: Mode, username: string, password: string) => Promise<void>;
}

const INPUT =
  "w-full rounded-xl border-[3px] border-ink bg-white px-3.5 py-2.5 font-bold outline-none focus:bg-green-tint";

export function AuthForm({ onAuth }: AuthFormProps) {
  const [mode, setMode] = useState<Mode>("login");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const submit = async () => {
    setError(null);
    setLoading(true);
    try {
      await onAuth(mode, username, password);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  };

  const tab = (m: Mode, label: string) => (
    <button
      type="button"
      onClick={() => {
        setMode(m);
        setError(null);
      }}
      aria-pressed={mode === m}
      className={`flex-1 rounded-lg py-2 font-extrabold ${mode === m ? "bg-ink text-white" : "hover:bg-green-tint"}`}
    >
      {label}
    </button>
  );

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
      className="space-y-3"
    >
      <div className="flex gap-1 rounded-xl border-[3px] border-ink bg-white p-1">
        {tab("login", "Log in")}
        {tab("register", "Sign up")}
      </div>
      <label className="block">
        <span className="sr-only">Username</span>
        <input value={username} onChange={(e) => setUsername(e.target.value)} placeholder="Username"
          autoComplete="username" maxLength={20} className={INPUT} />
      </label>
      <label className="block">
        <span className="sr-only">Password</span>
        <input type="password" value={password} onChange={(e) => setPassword(e.target.value)}
          placeholder={mode === "register" ? "Password (8+ characters)" : "Password"}
          autoComplete={mode === "register" ? "new-password" : "current-password"} maxLength={72} className={INPUT} />
      </label>
      {error && (
        <p className="rounded-xl border-[3px] border-ink bg-rival-tint px-3 py-2 text-sm font-extrabold">{error}</p>
      )}
      <Button type="submit" variant="green" className="w-full" disabled={loading || !username || !password}>
        {loading ? "Please wait…" : mode === "login" ? "Log in" : "Create account"}
      </Button>
    </form>
  );
}
