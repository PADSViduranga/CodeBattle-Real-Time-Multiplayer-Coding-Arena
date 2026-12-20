"use client";

import { useEffect, useState } from "react";
import { LogoMark } from "@/components/ui/Logo";
import { Mascot } from "@/components/ui/Mascot";

const MESSAGES = [
  "Sharpening keyboards",
  "Warming up the compiler",
  "Untangling semicolons",
  "Feeding the robot",
];

const SYMBOLS = [
  { text: "{ }", cls: "left-[9%] top-[14%] text-[56px] bg-white", delay: "" },
  { text: "</>", cls: "right-[10%] top-[18%] text-[48px] bg-green", delay: "cb-d2" },
  { text: ";", cls: "left-[13%] bottom-[16%] text-[44px] bg-rival", delay: "cb-d3" },
  { text: "( )", cls: "right-[13%] bottom-[18%] text-[44px] bg-white", delay: "cb-d1" },
];

interface SplashProps {
  ready: boolean;      // true once the server connection is up
  onDone: () => void;  // called when the bar reaches 100%
}

export function Splash({ ready, onDone }: SplashProps) {
  const [progress, setProgress] = useState(8);
  const [msg, setMsg] = useState(0);

  // Fill the bar; it waits at 88% until the server is ready
  useEffect(() => {
    const id = setInterval(() => {
      setProgress((p) => Math.min(p + 6 + Math.random() * 10, ready ? 100 : 88));
    }, 180);
    return () => clearInterval(id);
  }, [ready]);

  useEffect(() => {
    const id = setInterval(() => setMsg((m) => (m + 1) % MESSAGES.length), 900);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (progress < 100) return;
    const t = setTimeout(onDone, 350);
    return () => clearTimeout(t);
  }, [progress, onDone]);

  const pct = Math.round(progress);

  return (
    <main className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-ground px-6 py-14">
      <div aria-hidden="true" className="cb-pulse absolute left-1/2 top-1/2 -ml-[390px] -mt-[430px] h-[780px] w-[780px] rounded-full border-[3px] border-ink bg-sun" />
      {SYMBOLS.map((s) => (
        <span
          key={s.text}
          aria-hidden="true"
          className={`cb-drift ${s.delay} absolute rounded-[18px] border-[3px] border-ink px-4 py-1 font-code font-semibold shadow-chunky ${s.cls}`}
        >
          {s.text}
        </span>
      ))}

      <div className="relative flex flex-col items-center text-center">
        <div className="cb-rise relative">
          <div className="cb-wiggle absolute -top-2 left-[150px] whitespace-nowrap rounded-[18px] border-[3px] border-ink bg-white px-4 py-2 font-display text-lg font-semibold shadow-chunky-sm">
            Booting up!
          </div>
          <Mascot mood="excited" size={170} className="cb-bob" />
        </div>

        <div className="cb-rise cb-d1 mt-4 flex items-center gap-4">
          <LogoMark size={64} />
          <h1 className="font-display text-[clamp(52px,8vw,84px)] font-bold leading-none">Code Battle</h1>
        </div>
        <p className="cb-rise cb-d2 mt-3.5 -rotate-2 rounded-full border-[3px] border-ink bg-white px-5 py-1.5 font-display text-2xl font-semibold shadow-chunky-sm">
          Code fast. Battle friends.
        </p>

        <div className="cb-rise cb-d3 mt-11 w-[min(520px,86vw)]">
          <div
            role="progressbar"
            aria-label="Loading"
            aria-valuenow={pct}
            aria-valuemin={0}
            aria-valuemax={100}
            className="h-[34px] overflow-hidden rounded-full border-[3px] border-ink bg-white p-[3px] shadow-chunky"
          >
            <div
              className="cb-stripes h-full rounded-full border-2 border-ink bg-green transition-[width] duration-200"
              style={{ width: `${pct}%` }}
            />
          </div>
          <div className="mt-3 flex justify-between text-base font-extrabold">
            <span aria-live="polite">{MESSAGES[msg]}…</span>
            <span className="font-code">{pct}%</span>
          </div>
        </div>

        <div className="cb-rise cb-d4 mt-7 flex max-w-[520px] items-center gap-3 rounded-[18px] border-[3px] border-ink bg-green-tint px-4 py-3 text-left">
          <span className="flex h-9 w-9 flex-none items-center justify-center rounded-full border-[3px] border-ink bg-sun font-display text-lg font-bold">!</span>
          <span className="font-bold">
            <span className="font-extrabold">Pro tip:</span> hit Run on your own input before you Submit. Wrong answers make the robot sad.
          </span>
        </div>
      </div>
    </main>
  );
}
