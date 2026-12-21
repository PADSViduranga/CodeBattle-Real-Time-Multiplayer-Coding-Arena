"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { searchUsers, userAction, type AdminUser, type UserAction } from "@/lib/admin";
import type { User } from "@/lib/types";
import { Badge, INPUT, Message, errorText, type Status } from "./ui";

export function UsersTab({ me }: { me: User }) {
  const [q, setQ] = useState("");
  const [page, setPage] = useState(0);
  const [rows, setRows] = useState<AdminUser[] | null>(null);
  const [status, setStatus] = useState<Status>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async (query: string, p: number) => {
    try {
      setRows(await searchUsers(query, p));
    } catch (e) {
      setStatus({ kind: "error", text: errorText(e) });
    }
  }, []);

  useEffect(() => {
    searchUsers("", 0)
      .then(setRows)
      .catch((e) => setStatus({ kind: "error", text: errorText(e) }));
  }, []);

  const act = async (u: AdminUser, action: UserAction) => {
    let reason: string | undefined;
    if (action === "ban") {
      const answer = window.prompt(`Ban ${u.username}? Give a reason (they'll see it):`, "");
      if (answer === null) return;
      reason = answer;
    }
    if (action === "reset-rating" && !window.confirm(`Reset ${u.username}'s rating to 1200?`)) return;
    if (action === "make-admin" && !window.confirm(`Give ${u.username} full admin access?`)) return;

    setBusyId(u.id);
    setStatus(null);
    try {
      const res = await userAction(u.id, action, reason);
      setRows((list) => list?.map((x) => (x.id === u.id ? res.user : x)) ?? list);
      setStatus({ kind: "ok", text: res.message });
    } catch (e) {
      setStatus({ kind: "error", text: errorText(e) });
    } finally {
      setBusyId(null);
    }
  };

  const go = (p: number) => {
    setPage(p);
    void load(q, p);
  };

  return (
    <div className="flex flex-col gap-4">
      <form onSubmit={(e) => { e.preventDefault(); go(0); }} className="flex flex-wrap gap-3">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by username or email"
          className={`${INPUT} flex-[1_1_280px]`} />
        <Button type="submit" variant="green" size="sm">Search</Button>
      </form>

      <Message status={status} />

      {!rows && <p className="cb-pulse font-extrabold text-muted">Loading…</p>}
      {rows && rows.length === 0 && <p className="font-bold text-muted">No users found.</p>}

      <ul className="flex flex-col gap-3">
        {rows?.map((u) => {
          const isMe = u.id === me.id;
          const busy = busyId === u.id;
          const btn = (action: UserAction, label: string, variant: "white" | "ink" | "sun" = "white") => (
            <Button key={action} variant={variant} size="sm" disabled={busy} onClick={() => void act(u, action)}>{label}</Button>
          );
          return (
            <li key={u.id} className={`rounded-[18px] border-[3px] border-ink p-4 shadow-chunky-sm ${u.bannedAt ? "bg-rival-tint" : "bg-white"}`}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link href={`/u/${encodeURIComponent(u.username)}`} className="text-lg font-extrabold underline">{u.username}</Link>
                    {u.role === "admin" && <Badge className="bg-sun">admin</Badge>}
                    {u.bannedAt && <Badge className="bg-rival">banned</Badge>}
                    {!u.emailVerified && <Badge>unconfirmed</Badge>}
                    {isMe && <Badge className="bg-green-tint">you</Badge>}
                  </div>
                  <div className="mt-1 text-sm font-bold text-muted">
                    {u.email ?? "no email"} · rating {u.rating} · {u.games} games · joined {new Date(u.createdAt).toLocaleDateString()}
                  </div>
                  {u.bannedAt && <div className="mt-1 text-sm font-extrabold">Banned: {u.banReason ?? "no reason given"}</div>}
                </div>
                <div className="flex flex-wrap gap-2">
                  {u.bannedAt ? btn("unban", "Unban") : !isMe && btn("ban", "Ban", "ink")}
                  {!u.emailVerified && btn("verify-email", "Confirm email")}
                  {u.rating !== 1200 && btn("reset-rating", "Reset rating")}
                  {u.role === "admin" ? !isMe && btn("remove-admin", "Remove admin") : btn("make-admin", "Make admin", "sun")}
                </div>
              </div>
            </li>
          );
        })}
      </ul>

      <div className="flex gap-3">
        <Button variant="white" size="sm" disabled={page === 0} onClick={() => go(page - 1)}>← Previous</Button>
        <Button variant="white" size="sm" disabled={!rows || rows.length < 25} onClick={() => go(page + 1)}>Next →</Button>
      </div>
    </div>
  );
}
