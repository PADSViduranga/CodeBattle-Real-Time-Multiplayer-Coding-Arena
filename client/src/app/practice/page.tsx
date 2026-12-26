"use client";

import { useEffect, useState } from "react";
import type { Socket } from "socket.io-client";
import { AppNav } from "@/components/AppNav";
import { SoloScreen } from "@/components/SoloScreen";
import { KIND_INFO, KINDS_LIST } from "@/components/QuestionAnswer";
import { clearToken, fetchMe } from "@/lib/auth";
import { getSocket, reconnectSocket } from "@/lib/socket";
import { useMounted } from "@/lib/useMounted";
import { LEVELS_LIST, LEVEL_INFO, getPreferredLanguage, getPreferredLevel, setPreferredLevel } from "@/lib/prefs";
import type { Level, QuestionKind, User } from "@/lib/types";

export default function PracticePage() {
  const mounted = useMounted();
  const [socket] = useState<Socket | null>(() => (typeof window === "undefined" ? null : getSocket()));
  const [user, setUser] = useState<User | null>(null);
  const [level, setLevel] = useState<Level>(getPreferredLevel);
  const [language] = useState(getPreferredLanguage);
  const [questionKind, setQuestionKind] = useState<QuestionKind | "any">("any");

  useEffect(() => {
    void fetchMe().then(setUser);
  }, []);

  const chooseLevel = (l: Level) => {
    setLevel(l);
    setPreferredLevel(l);
  };

  const logout = () => {
    clearToken();
    setUser(null);
    reconnectSocket();
  };

  if (!mounted) return <div className="min-h-screen bg-ground" />;

  return (
    <div className="min-h-screen bg-ground">
      <AppNav active="practice" user={user} onLogout={logout} />
      <main className="mx-auto max-w-[1400px] px-6 pb-14 pt-8">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-[44px] font-bold leading-none">Practice</h1>
            <p className="mt-2 text-lg text-muted">No rival, no rating. Free hints. Warm up before a battle.</p>
            <div role="group" aria-label="Question type" className="mt-4 flex flex-wrap gap-2">
              {(["any", ...KINDS_LIST] as const).map((k) => (
                <button key={k} type="button" aria-pressed={questionKind === k} onClick={() => setQuestionKind(k)}
                  className={`cb-press rounded-xl border-2 border-ink px-3 py-1.5 font-extrabold ${questionKind === k ? "bg-sun" : "bg-white"}`}>
                  {k === "any" ? "🎲 Random mix" : `${KIND_INFO[k].emoji} ${KIND_INFO[k].label}`}
                </button>
              ))}
            </div>
          </div>
          <div role="group" aria-label="Level" className="flex flex-wrap gap-2">
            {LEVELS_LIST.map((l) => (
              <button key={l} type="button" aria-pressed={level === l} onClick={() => chooseLevel(l)}
                className={`cb-press rounded-2xl border-[3px] border-ink px-4 py-2 font-display text-lg font-semibold ${level === l ? "bg-green shadow-chunky-sm" : "bg-white"}`}>
                {LEVEL_INFO[l].label}
              </button>
            ))}
          </div>
        </div>
        {socket && <SoloScreen key={`${level}:${questionKind}`} kind="practice" level={level} questionKind={questionKind} socket={socket} initialLanguage={language} />}
      </main>
    </div>
  );
}
