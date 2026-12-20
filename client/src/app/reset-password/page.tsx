"use client";

import { useEffect, useState } from "react";
import { Logo } from "@/components/ui/Logo";
import { Mascot } from "@/components/ui/Mascot";
import { Button, LinkButton } from "@/components/ui/Button";
import { PasswordInput } from "@/components/ui/PasswordInput";
import { resetPassword } from "@/lib/auth";
import type { User } from "@/lib/types";

export default function ResetPasswordPage() {
  const [token, setToken] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState<User | null>(null);

  useEffect(() => {
    setToken(new URLSearchParams(window.location.search).get("token") ?? "");
  }, []);

  const submit = async () => {
    setError(null);
    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }
    if (password !== confirm) {
      setError("The two passwords don't match.");
      return;
    }
    setLoading(true);
    try {
      setDone(await resetPassword(token, password));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-ground">
      <header className="border-b-[3px] border-ink bg-white">
        <div className="mx-auto max-w-[1200px] px-8 py-3.5"><Logo /></div>
      </header>

      <main className="flex justify-center px-6 py-20">
        <section className="cb-rise w-full max-w-[520px] rounded-[32px] border-[3px] border-ink bg-white p-10 shadow-chunky-lg">
          {done ? (
            <div className="text-center">
              <Mascot mood="excited" size={130} className="cb-bob mx-auto" />
              <h1 className="mt-5 font-display text-5xl font-bold">Password changed!</h1>
              <p className="mt-3 text-lg font-bold text-muted">
                You&apos;re logged in as {done.username}. Try not to forget this one.
              </p>
              <LinkButton href="/play" size="lg" className="cb-pulse mt-7">Start battling</LinkButton>
            </div>
          ) : (
            <form onSubmit={(e) => { e.preventDefault(); void submit(); }} className="space-y-4">
              <div className="flex items-center gap-4">
                <Mascot mood="wink" size={80} />
                <div>
                  <h1 className="font-display text-4xl font-bold leading-tight">Choose a new password</h1>
                  <p className="font-bold text-muted">At least 8 characters.</p>
                </div>
              </div>
              <PasswordInput value={password} onChange={setPassword} placeholder="New password"
                autoComplete="new-password" label="New password" />
              <PasswordInput value={confirm} onChange={setConfirm} placeholder="Type it again"
                autoComplete="new-password" label="Confirm new password" />
              {error && (
                <p className="rounded-xl border-[3px] border-ink bg-rival-tint px-3 py-2 text-sm font-extrabold">{error}</p>
              )}
              <Button type="submit" variant="green" className="w-full" disabled={loading || !token || !password || !confirm}>
                {loading ? "Saving…" : "Save new password"}
              </Button>
              {!token && (
                <p className="text-sm font-extrabold text-muted">This page needs the link from your reset email.</p>
              )}
            </form>
          )}
        </section>
      </main>
    </div>
  );
}
