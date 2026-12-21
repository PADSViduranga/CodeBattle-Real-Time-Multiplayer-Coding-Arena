"use client";

import { useEffect, useState } from "react";
import { fetchDashboard, type AdminDashboard } from "@/lib/admin";
import { Panel, errorText } from "./ui";

function Tile({ label, value, sub, bg = "bg-white" }: { label: string; value: string | number; sub?: string; bg?: string }) {
  return (
    <div className={`rounded-2xl border-[3px] border-ink p-4 shadow-chunky-sm ${bg}`}>
      <div className="text-sm font-extrabold text-muted">{label}</div>
      <div className="mt-1 font-display text-3xl font-bold">{value}</div>
      {sub && <div className="text-sm font-bold text-muted">{sub}</div>}
    </div>
  );
}

export function DashboardTab() {
  const [data, setData] = useState<AdminDashboard | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Refresh every 5 seconds
  useEffect(() => {
    let alive = true;
    const load = () =>
      fetchDashboard()
        .then((d) => alive && setData(d))
        .catch((e) => alive && setError(errorText(e)));
    void load();
    const id = setInterval(load, 5000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, []);

  if (error) return <p className="rounded-2xl border-[3px] border-ink bg-rival-tint p-4 font-extrabold">{error}</p>;
  if (!data) return <p className="cb-pulse font-extrabold text-muted">Loading…</p>;
  const c = data.counts;

  return (
    <div className="flex flex-col gap-6">
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <Tile label="Players" value={c.players} sub={`${c.confirmed} confirmed`} bg="bg-sun" />
        <Tile label="New today" value={c.signupsToday} sub="sign-ups (UTC day)" />
        <Tile label="Online now" value={data.online} sub="open connections" bg="bg-green-tint" />
        <Tile label="Live battles" value={data.live} bg="bg-green-tint" />
        <Tile label="Waiting for a match" value={data.queues.quick + data.queues.marathon} sub={`${data.queues.quick} quick · ${data.queues.marathon} marathon`} />
        <Tile label="Matches" value={c.matchesToday} sub={`today · ${c.matchesTotal} total`} />
        <Tile label="Sandbox" value={data.sandbox.active ?? 0} sub={`running · ${data.sandbox.waiting ?? 0} waiting · ${data.sandbox.failed ?? 0} failed`} />
        <Tile label="Banned" value={c.banned} sub={`${c.problems} problems · ${c.hiddenProblems} hidden`} bg="bg-rival-tint" />
      </div>

      <Panel title="Recent admin actions">
        {data.log.length === 0 ? (
          <p className="font-bold text-muted">Nothing yet.</p>
        ) : (
          <ul className="flex flex-col gap-2 text-[15px] font-bold">
            {data.log.map((entry, i) => (
              <li key={i} className="rounded-xl border-2 border-ink bg-ground px-3 py-2">
                <span className="text-muted">{new Date(entry.at).toLocaleString()} · </span>
                {entry.admin} → <span className="font-extrabold">{entry.action}</span> {entry.target}
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
