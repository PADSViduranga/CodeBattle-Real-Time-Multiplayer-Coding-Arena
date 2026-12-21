"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { AppNav } from "@/components/AppNav";
import { ProfileView } from "@/components/ProfileView";
import { Mascot } from "@/components/ui/Mascot";
import { clearToken, fetchMe } from "@/lib/auth";
import { fetchPublicProfile } from "@/lib/account";
import type { Profile, User } from "@/lib/types";

export default function PublicProfilePage() {
  const params = useParams<{ username: string }>();
  const username = decodeURIComponent(params.username);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    void fetchMe().then(setUser);
    fetchPublicProfile(username).then(setProfile).catch(() => setNotFound(true));
  }, [username]);

  const logout = () => {
    clearToken();
    setUser(null);
  };

  return (
    <div className="min-h-screen bg-ground">
      <AppNav active="none" user={user} onLogout={logout} />
      <main className="mx-auto max-w-[960px] px-8 pb-16 pt-11">
        {!profile && !notFound && <p className="cb-pulse font-extrabold text-muted">Loading…</p>}
        {notFound && (
          <div className="cb-rise flex flex-wrap items-center gap-8 rounded-3xl border-[3px] border-ink bg-white p-8 shadow-chunky">
            <Mascot mood="search" size={110} className="cb-bob" />
            <div className="flex-[1_1_300px]">
              <p className="font-display text-2xl font-semibold">No player called &quot;{username}&quot;</p>
              <p className="mt-1 font-bold text-muted">They may have changed their name or deleted their account.</p>
              <Link href="/leaderboard" className="mt-4 inline-block font-extrabold underline">Back to the leaderboard</Link>
            </div>
          </div>
        )}
        {profile && <ProfileView profile={profile} isMe={user?.username === profile.username} />}
      </main>
    </div>
  );
}
