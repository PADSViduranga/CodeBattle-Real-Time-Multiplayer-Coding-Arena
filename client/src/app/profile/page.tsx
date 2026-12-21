"use client";

import { useEffect, useState } from "react";
import { AppNav } from "@/components/AppNav";
import { ProfileView } from "@/components/ProfileView";
import { Mascot } from "@/components/ui/Mascot";
import { LinkButton } from "@/components/ui/Button";
import { clearToken, fetchMe } from "@/lib/auth";
import { fetchMyProfile } from "@/lib/account";
import type { Profile, User } from "@/lib/types";

export default function ProfilePage() {
  const [user, setUser] = useState<User | null | undefined>(undefined); // undefined = still loading
  const [profile, setProfile] = useState<Profile | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void fetchMe().then((u) => {
      setUser(u);
      if (u) fetchMyProfile().then(setProfile).catch((e: Error) => setError(e.message));
    });
  }, []);

  const logout = () => {
    clearToken();
    setUser(null);
    setProfile(null);
  };

  return (
    <div className="min-h-screen bg-ground">
      <AppNav active="profile" user={user ?? null} onLogout={logout} />
      <main className="mx-auto max-w-[960px] px-8 pb-16 pt-11">
        {user === undefined && <p className="cb-pulse font-extrabold text-muted">Loading…</p>}

        {user === null && (
          <div className="cb-rise flex flex-wrap items-center gap-8 rounded-3xl border-[3px] border-ink bg-white p-8 shadow-chunky">
            <Mascot mood="search" size={110} className="cb-bob" />
            <div className="flex-[1_1_300px]">
              <p className="font-display text-2xl font-semibold">Who goes there?</p>
              <p className="mt-1 font-bold text-muted">Log in to see your profile and stats.</p>
              <LinkButton href="/play" className="mt-4">Log in to play</LinkButton>
            </div>
          </div>
        )}

        {error && <p className="rounded-2xl border-[3px] border-ink bg-rival-tint p-4 font-extrabold">{error}</p>}
        {user && !profile && !error && <p className="cb-pulse font-extrabold text-muted">Loading your stats…</p>}
        {profile && <ProfileView profile={profile} isMe />}
      </main>
    </div>
  );
}
