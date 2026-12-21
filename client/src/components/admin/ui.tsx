import type { ReactNode } from "react";

export type Status = { kind: "ok" | "error"; text: string } | null;
export const errorText = (err: unknown) => (err instanceof Error ? err.message : "Something went wrong");

export const INPUT = "w-full rounded-xl border-[3px] border-ink bg-white px-3.5 py-2.5 font-bold outline-none focus:bg-green-tint";
export const CODE_AREA = "mt-1 block w-full resize-y rounded-xl border-2 border-ink bg-white px-3 py-2 font-code text-sm outline-none focus:bg-green-tint";

export function Message({ status }: { status: Status }) {
  if (!status) return null;
  return (
    <p role="status" className={`rounded-xl border-[3px] border-ink px-3 py-2 text-sm font-extrabold ${status.kind === "ok" ? "bg-green-tint" : "bg-rival-tint"}`}>
      {status.text}
    </p>
  );
}

export function Badge({ children, className = "bg-white" }: { children: ReactNode; className?: string }) {
  return <span className={`rounded-md border-2 border-ink px-2 py-0.5 text-xs font-extrabold uppercase ${className}`}>{children}</span>;
}

export function Panel({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <section className="rounded-3xl border-[3px] border-ink bg-white p-6 shadow-chunky">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-2xl font-semibold">{title}</h2>
        {action}
      </div>
      <div className="mt-4">{children}</div>
    </section>
  );
}

export const formatDuration = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};
