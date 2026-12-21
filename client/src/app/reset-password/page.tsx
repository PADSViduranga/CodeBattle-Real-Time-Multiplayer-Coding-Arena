"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { Mascot } from "@/components/ui/Mascot";
import { Button, LinkButton } from "@/components/ui/Button";
import { PasswordInput } from "@/components/ui/PasswordInput";
import { resetPassword } from "@/lib/auth";

export default function ResetPasswordPage() {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [doneAs, setDoneAs] = useState<string | null>(null); // username after a successful reset
  const match = password.length > 0 && password === confirm;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!match) return;
    // The token comes from the link in the email: /reset-password?token=...
    const token = new URLSearchParams(window.location.search).get("token") ?? "";
    setBusy(true);
    setError(null);
    try {
      const user = await resetPassword(token, password);
      setDoneAs(user.username);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-ground px-6 py-12">
      <section className="cb-rise w-full max-w-[480px] rounded-[32px] border-4 border-ink bg-white p-10 shadow-chunky-lg">
        <div className="flex justify-center">
          <Mascot mood={doneAs ? "excited" : "happy"} size={110} className="cb-bob" />
        </div>

        {doneAs ? (
          <div className="mt-4 text-center">
            <h1 className="font-display text-4xl font-bold">Password changed!</h1>
            <p className="mt-3 font-bold text-muted">You&apos;re logged in as {doneAs}.</p>
            <LinkButton href="/play" className="mt-6">Let&apos;s play</LinkButton>
          </div>
        ) : (
          <form onSubmit={submit} className="mt-4 space-y-3">
            <h1 className="text-center font-display text-4xl font-bold">Choose a new password</h1>
            <PasswordInput value={password} onChange={setPassword} placeholder="New password (8+ characters)" autoComplete="new-password" />
            <PasswordInput value={confirm} onChange={setConfirm} placeholder="Confirm new password" autoComplete="new-password" />
            {confirm.length > 0 && (
              <p role="status" className={`text-sm font-extrabold ${match ? "text-green-dark" : "text-[#B3261E]"}`}>
                {match ? "Passwords match ✓" : "Passwords don't match"}
              </p>
            )}
            {error && (
              <p role="alert" className="rounded-xl border-[3px] border-ink bg-rival-tint px-3 py-2 text-sm font-extrabold">{error}</p>
            )}
            <Button type="submit" variant="green" className="w-full" disabled={busy || password.length < 8 || !match}>
              {busy ? "Saving…" : "Save new password"}
            </Button>
            <p className="text-center">
              <Link href="/play" className="font-extrabold underline">Back to log in</Link>
            </p>
          </form>
        )}
      </section>
    </main>
  );
}
