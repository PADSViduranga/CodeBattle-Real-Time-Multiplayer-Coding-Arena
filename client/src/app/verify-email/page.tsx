"use client";

import { useEffect, useState } from "react";
import { Logo } from "@/components/ui/Logo";
import { Mascot } from "@/components/ui/Mascot";
import { Button, LinkButton } from "@/components/ui/Button";
import { resendVerification, verifyEmail } from "@/lib/auth";
import type { User } from "@/lib/types";

type State = { status: "loading" } | { status: "ok"; user: User } | { status: "error"; message: string };

export default function VerifyEmailPage() {
  const [state, setState] = useState<State>({ status: "loading" });
  const [email, setEmail] = useState("");
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    const token = new URLSearchParams(window.location.search).get("token") ?? "";
    verifyEmail(token)
      .then((user) => setState({ status: "ok", user }))
      .catch((err: Error) => setState({ status: "error", message: err.message }));
  }, []);

  const resend = async () => {
    try {
      setNotice(await resendVerification(email));
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Something went wrong");
    }
  };

  return (
    <div className="min-h-screen bg-ground">
      <header className="border-b-[3px] border-ink bg-white">
        <div className="mx-auto max-w-[1200px] px-8 py-3.5"><Logo /></div>
      </header>

      <main className="flex justify-center px-6 py-20">
        <section className="cb-rise w-full max-w-[560px] rounded-[32px] border-[3px] border-ink bg-white p-10 text-center shadow-chunky-lg">
          {state.status === "loading" && (
            <>
              <Mascot mood="search" size={120} className="cb-bob mx-auto" />
              <h1 className="mt-5 font-display text-4xl font-bold">Checking your link…</h1>
            </>
          )}

          {state.status === "ok" && (
            <>
              <Mascot mood="excited" size={130} className="cb-bob mx-auto" />
              <h1 className="mt-5 font-display text-5xl font-bold">Email confirmed!</h1>
              <p className="mt-3 text-lg font-bold text-muted">
                Welcome aboard, {state.user.username}. You&apos;re logged in and ready to battle.
              </p>
              <LinkButton href="/play" size="lg" className="cb-pulse mt-7">Start battling</LinkButton>
            </>
          )}

          {state.status === "error" && (
            <>
              <Mascot mood="search" size={120} className="mx-auto" />
              <h1 className="mt-5 font-display text-4xl font-bold">Hmm, that didn&apos;t work</h1>
              <p className="mt-3 font-bold text-muted">{state.message} Already confirmed? Just log in.</p>
              <form onSubmit={(e) => { e.preventDefault(); void resend(); }} className="mx-auto mt-6 flex max-w-[420px] flex-wrap gap-2.5">
                <label className="min-w-0 flex-[1_1_220px]">
                  <span className="sr-only">Email</span>
                  <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Your email"
                    className="w-full rounded-xl border-[3px] border-ink px-3.5 py-2.5 font-bold outline-none focus:bg-green-tint" />
                </label>
                <Button type="submit" variant="sun" size="sm" disabled={!email}>Send a new link</Button>
              </form>
              {notice && <p className="mt-3 font-extrabold">{notice}</p>}
              <LinkButton href="/play" variant="white" size="sm" className="mt-6">Go to log in</LinkButton>
            </>
          )}
        </section>
      </main>
    </div>
  );
}
