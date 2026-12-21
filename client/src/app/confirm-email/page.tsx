"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Mascot } from "@/components/ui/Mascot";
import { confirmEmailChange } from "@/lib/account";

type State = { kind: "loading" | "ok" | "error"; text: string };

export default function ConfirmEmailPage() {
  const [state, setState] = useState<State>({ kind: "loading", text: "Confirming your new email…" });
  const started = useRef(false); // the link works once, so don't call it twice in dev mode

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const token = new URLSearchParams(window.location.search).get("token") ?? "";
    confirmEmailChange(token)
      .then((text) => setState({ kind: "ok", text }))
      .catch((e: Error) => setState({ kind: "error", text: e.message }));
  }, []);

  return (
    <main className="flex min-h-screen items-center justify-center bg-ground px-6">
      <section className="cb-rise w-full max-w-[520px] rounded-[32px] border-4 border-ink bg-white p-10 text-center shadow-chunky-lg">
        <div className="flex justify-center">
          <Mascot mood={state.kind === "error" ? "search" : state.kind === "ok" ? "excited" : "happy"} size={110} className="cb-bob" />
        </div>
        <h1 className="mt-4 font-display text-4xl font-bold">
          {state.kind === "ok" ? "Email changed!" : state.kind === "error" ? "That link didn't work" : "One moment…"}
        </h1>
        <p className={`mt-3 font-bold text-muted ${state.kind === "loading" ? "cb-pulse" : ""}`}>{state.text}</p>
        <Link href="/settings" className="mt-6 inline-block font-extrabold underline">Go to settings</Link>
      </section>
    </main>
  );
}
