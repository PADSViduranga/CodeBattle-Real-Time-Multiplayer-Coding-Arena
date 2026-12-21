"use client";

import { useEffect, useState } from "react";
import { AppNav } from "@/components/AppNav";
import { Mascot } from "@/components/ui/Mascot";
import { LinkButton } from "@/components/ui/Button";
import { DashboardTab } from "@/components/admin/DashboardTab";
import { UsersTab } from "@/components/admin/UsersTab";
import { ProblemsTab } from "@/components/admin/ProblemsTab";
import { MatchesTab } from "@/components/admin/MatchesTab";
import { clearToken, fetchMe } from "@/lib/auth";
import type { User } from "@/lib/types";

const TABS = [
  { key: "dashboard", label: "Dashboard" },
  { key: "users", label: "Users" },
  { key: "problems", label: "Problems" },
  { key: "matches", label: "Matches" },
] as const;
type Tab = (typeof TABS)[number]["key"];

export default function AdminPage() {
  const [user, setUser] = useState<User | null | undefined>(undefined); // undefined = still loading
  const [tab, setTab] = useState<Tab>("dashboard");

  useEffect(() => {
    void fetchMe().then(setUser);
  }, []);

  const logout = () => {
    clearToken();
    setUser(null);
  };

  const isAdmin = user?.role === "admin";

  return (
    <div className="min-h-screen bg-ground">
      <AppNav active="admin" user={user ?? null} onLogout={logout} />
      <main className="mx-auto max-w-[1200px] px-8 pb-16 pt-11">
        <h1 className="font-display text-[54px] font-bold">Admin</h1>

        {user === undefined && <p className="cb-pulse mt-4 font-extrabold text-muted">Loading…</p>}

        {user !== undefined && !isAdmin && (
          <div className="cb-rise mt-6 flex flex-wrap items-center gap-8 rounded-3xl border-[3px] border-ink bg-white p-8 shadow-chunky">
            <Mascot mood="search" size={110} className="cb-bob" />
            <div className="flex-[1_1_300px]">
              <p className="font-display text-2xl font-semibold">Admins only</p>
              <p className="mt-1 font-bold text-muted">This area is for Code Battle admins.</p>
              <LinkButton href="/play" className="mt-4">Back to the game</LinkButton>
            </div>
          </div>
        )}

        {isAdmin && user && (
          <>
            <div role="tablist" aria-label="Admin sections" className="mt-6 flex flex-wrap gap-1.5 rounded-2xl border-[3px] border-ink bg-white p-1.5">
              {TABS.map((t) => (
                <button key={t.key} role="tab" aria-selected={tab === t.key} onClick={() => setTab(t.key)}
                  className={`flex-1 rounded-xl px-4 py-2.5 font-extrabold ${tab === t.key ? "bg-ink text-white" : "hover:bg-green-tint"}`}>
                  {t.label}
                </button>
              ))}
            </div>
            <div className="mt-6">
              {tab === "dashboard" && <DashboardTab />}
              {tab === "users" && <UsersTab me={user} />}
              {tab === "problems" && <ProblemsTab />}
              {tab === "matches" && <MatchesTab />}
            </div>
          </>
        )}
      </main>
    </div>
  );
}
