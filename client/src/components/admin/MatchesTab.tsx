"use client";

import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { forceEnd, listLive, listMatches, type AdminMatch, type LiveBattle } from "@/lib/admin";
import { Badge, Message, Panel, errorText, formatDuration, type Status } from "./ui";

const signed = (n: number | null) => (n === null ? "unrated" : n >= 0 ? `+${n}` : `−${Math.abs(n)}`);

export function MatchesTab() {
  const [live, setLive] = useState<LiveBattle[] | null>(null);
  const [recent, setRecent] = useState<AdminMatch[] | null>(null);
  const [page, setPage] = useState(0);
  const [status, setStatus] = useState<Status>(null);
  const [now, setNow] = useState(() => Date.now());

  const loadLive = useCallback(async () => {
    try {
      setLive(await listLive());
      setNow(Date.now());
    } catch (e) {
      setStatus({ kind: "error", text: errorText(e) });
    }
  }, []);

  const loadRecent = useCallback(async (p: number) => {
    try {
      setRecent(await listMatches(p));
    } catch (e) {
      setStatus({ kind: "error", text: errorText(e) });
    }
  }, []);

  useEffect(() => {
    const onError = (e: unknown) => setStatus({ kind: "error", text: errorText(e) });
    const refreshLive = () =>
      listLive()
        .then((battles) => {
          setLive(battles);
          setNow(Date.now());
        })
        .catch(onError);
    void refreshLive();
    listMatches(0).then(setRecent).catch(onError);
    const id = setInterval(() => void refreshLive(), 5000);
    return () => clearInterval(id);
  }, []);

  const end = async (b: LiveBattle) => {
    if (!window.confirm(`End ${b.player1} vs ${b.player2} now? It becomes a draw with no rating change.`)) return;
    setStatus(null);
    try {
      setStatus({ kind: "ok", text: (await forceEnd(b.roomId)).message });
      await loadLive();
      await loadRecent(page);
    } catch (e) {
      setStatus({ kind: "error", text: errorText(e) });
    }
  };

  const go = (p: number) => {
    setPage(p);
    void loadRecent(p);
  };

  return (
    <div className="flex flex-col gap-6">
      <Message status={status} />

      <Panel title={`Live battles${live ? ` (${live.length})` : ""}`}>
        {!live && <p className="cb-pulse font-bold text-muted">Loading…</p>}
        {live?.length === 0 && <p className="font-bold text-muted">No battles running right now.</p>}
        <ul className="flex flex-col gap-3">
          {live?.map((b) => (
            <li key={b.roomId} className="flex flex-wrap items-center justify-between gap-3 rounded-[18px] border-[3px] border-ink bg-green-tint p-4">
              <div>
                <div className="flex flex-wrap items-center gap-2 text-lg font-extrabold">
                  {b.player1} <span className="text-muted">vs</span> {b.player2}
                  <Badge className="bg-sun">{b.mode}</Badge>
                </div>
                <div className="text-sm font-bold text-muted">
                  {b.mode === "marathon" ? `Round ${b.round}/${b.totalRounds} · ` : ""}
                  score {b.score1}–{b.score2} · running {formatDuration(now - b.startedAt)} · room {b.roomId.slice(0, 8)}
                </div>
              </div>
              <Button variant="ink" size="sm" onClick={() => void end(b)}>Force end</Button>
            </li>
          ))}
        </ul>
      </Panel>

      <Panel title="Recent matches">
        {!recent && <p className="cb-pulse font-bold text-muted">Loading…</p>}
        {recent?.length === 0 && <p className="font-bold text-muted">No matches yet.</p>}
        <ul className="flex flex-col gap-2">
          {recent?.map((m) => (
            <li key={m.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border-2 border-ink bg-white px-4 py-3">
              <div>
                <div className="font-extrabold">
                  {m.player1Name} vs {m.player2Name}
                  <span className="ml-2 font-bold text-muted">· {m.mode === "marathon" ? `Marathon ${m.player1Score ?? 0}–${m.player2Score ?? 0}` : m.problem ?? "?"}</span>
                </div>
                <div className="text-sm font-bold text-muted">
                  {new Date(m.endedAt).toLocaleString()} · {m.winnerName ? `${m.winnerName} won` : "draw"} · {m.endReason.replace("_", " ")}
                </div>
              </div>
              <span className="font-code text-sm font-semibold">{signed(m.player1RatingChange)} / {signed(m.player2RatingChange)}</span>
            </li>
          ))}
        </ul>
        <div className="mt-4 flex gap-3">
          <Button variant="white" size="sm" disabled={page === 0} onClick={() => go(page - 1)}>← Newer</Button>
          <Button variant="white" size="sm" disabled={!recent || recent.length < 25} onClick={() => go(page + 1)}>Older →</Button>
        </div>
      </Panel>
    </div>
  );
}
