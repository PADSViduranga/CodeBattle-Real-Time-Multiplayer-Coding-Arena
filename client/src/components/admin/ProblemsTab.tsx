"use client";

import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import {
  checkTests, createProblem, deleteProblem, getProblem, listProblems, setProblemHidden, updateProblem,
  type AdminProblem, type AdminProblemSummary,
} from "@/lib/admin";
import { LANGUAGES, LANGUAGE_LABELS } from "@/lib/prefs";
import type { JudgeResult, LanguageId, TestCase } from "@/lib/types";
import { Badge, CODE_AREA, INPUT, Message, Panel, errorText, type Status } from "./ui";

const EMPTY_CASE: TestCase = { input: "", expectedOutput: "" };
const slugify = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 64);

function CaseList({ label, cases, onChange, max }: { label: string; cases: TestCase[]; onChange: (c: TestCase[]) => void; max: number }) {
  const one = label.replace(/s$/, "");
  const update = (i: number, key: keyof TestCase, value: string) =>
    onChange(cases.map((c, j) => (j === i ? { ...c, [key]: value } : c)));
  return (
    <fieldset className="space-y-3">
      <legend className="font-display text-xl font-semibold">{label} ({cases.length})</legend>
      {cases.map((c, i) => (
        <div key={i} className="flex flex-wrap gap-3 rounded-2xl border-2 border-ink bg-ground p-3">
          <label className="min-w-0 flex-[1_1_220px]">
            <span className="text-[13px] font-extrabold text-muted">{one} {i + 1}: input</span>
            <textarea value={c.input} onChange={(e) => update(i, "input", e.target.value)} rows={3} className={CODE_AREA} />
          </label>
          <label className="min-w-0 flex-[1_1_220px]">
            <span className="text-[13px] font-extrabold text-muted">{one} {i + 1}: expected output</span>
            <textarea value={c.expectedOutput} onChange={(e) => update(i, "expectedOutput", e.target.value)} rows={3} className={CODE_AREA} />
          </label>
          <button type="button" disabled={cases.length <= 1} onClick={() => onChange(cases.filter((_, j) => j !== i))}
            className="self-start text-sm font-extrabold underline disabled:opacity-40">Remove</button>
        </div>
      ))}
      {cases.length < max && (
        <Button type="button" variant="white" size="sm" onClick={() => onChange([...cases, { ...EMPTY_CASE }])}>+ Add {one.toLowerCase()}</Button>
      )}
    </fieldset>
  );
}

function ProblemEditor({ initial, onDone }: { initial: AdminProblem | null; onDone: (message?: string) => void }) {
  const isNew = initial === null;
  const [id, setId] = useState(initial?.id ?? "");
  const [title, setTitle] = useState(initial?.title ?? "");
  const [difficulty, setDifficulty] = useState<AdminProblem["difficulty"]>(initial?.difficulty ?? "easy");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [examples, setExamples] = useState<TestCase[]>(initial?.examples ?? [{ ...EMPTY_CASE }]);
  const [tests, setTests] = useState<TestCase[]>(initial?.tests ?? [{ ...EMPTY_CASE }]);
  const [visible, setVisible] = useState(initial ? !initial.hidden : false);
  const [language, setLanguage] = useState<LanguageId>("python");
  const [code, setCode] = useState("");
  const [check, setCheck] = useState<JudgeResult | null>(null);
  const [checkedTests, setCheckedTests] = useState<string | null>(null); // tests that last passed
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<Status>(null);

  const payload = (): AdminProblem => ({
    id: initial?.id ?? (id.trim() || slugify(title)),
    title, difficulty, description, examples, tests, hidden: !visible,
  });

  const runCheck = async () => {
    setBusy(true);
    setStatus(null);
    setCheck(null);
    try {
      const result = await checkTests(language, code, tests);
      setCheck(result);
      setCheckedTests(result.verdict === "passed" ? JSON.stringify(tests) : null);
    } catch (e) {
      setStatus({ kind: "error", text: errorText(e) });
    } finally {
      setBusy(false);
    }
  };

  const save = async () => {
    if (checkedTests !== JSON.stringify(tests) &&
        !window.confirm("These tests haven't passed a reference solution yet. Save anyway?")) return;
    setBusy(true);
    setStatus(null);
    try {
      const res = isNew ? await createProblem(payload()) : await updateProblem(initial.id, payload());
      onDone(res.message);
    } catch (e) {
      setStatus({ kind: "error", text: errorText(e) });
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <Panel title={isNew ? "New problem" : `Edit: ${initial.title}`}
        action={<Button variant="white" size="sm" onClick={() => onDone()}>← Back to list</Button>}>
        <div className="space-y-3">
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Title (e.g. Double It)" maxLength={120} className={INPUT} />
          {isNew && (
            <input value={id} onChange={(e) => setId(e.target.value)} placeholder={`Id (leave empty for "${slugify(title) || "auto"}")`}
              maxLength={64} className={INPUT} />
          )}
          <div className="flex flex-wrap items-center gap-4">
            <select value={difficulty} onChange={(e) => setDifficulty(e.target.value as AdminProblem["difficulty"])} className={`${INPUT} w-auto`}>
              <option value="easy">Easy</option>
              <option value="medium">Medium</option>
              <option value="hard">Hard</option>
            </select>
            <label className="flex items-center gap-2 font-extrabold">
              <input type="checkbox" checked={visible} onChange={(e) => setVisible(e.target.checked)} className="h-5 w-5 accent-[#3CCB5A]" />
              Visible in battles
            </label>
          </div>
          <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={4}
            placeholder="Description: what to read from input and what to print" className={INPUT} />
        </div>
      </Panel>

      <Panel title="Examples (shown to players)">
        <CaseList label="Examples" cases={examples} onChange={setExamples} max={5} />
      </Panel>

      <Panel title="Hidden tests (used for judging)">
        <p className="mb-3 font-bold text-muted">Tip: include the examples as the first tests, then add edge cases.</p>
        <CaseList label="Tests" cases={tests} onChange={setTests} max={30} />
      </Panel>

      <Panel title="Test the tests">
        <p className="mb-3 font-bold text-muted">Paste a correct solution. It runs in the sandbox against your hidden tests, the same way players are judged.</p>
        <div role="group" aria-label="Language" className="mb-3 flex flex-wrap gap-1.5">
          {LANGUAGES.map((l) => (
            <button key={l} type="button" aria-pressed={language === l} onClick={() => setLanguage(l)}
              className={`rounded-[10px] border-2 px-3.5 py-1.5 font-extrabold ${language === l ? "border-ink bg-green" : "border-ink bg-white"}`}>
              {LANGUAGE_LABELS[l]}
            </button>
          ))}
        </div>
        <textarea value={code} onChange={(e) => setCode(e.target.value)} rows={8} placeholder="Reference solution" className={CODE_AREA} />
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <Button variant="green" size="sm" disabled={busy || !code.trim()} onClick={() => void runCheck()}>
            {busy ? "Running…" : "▶ Run against tests"}
          </Button>
          {check && (
            <span className={`rounded-full border-2 border-ink px-3 py-1 font-extrabold ${check.verdict === "passed" ? "bg-green" : "bg-rival"}`}>
              {check.passed}/{check.total} passed · {check.verdict.replace(/_/g, " ")}
            </span>
          )}
        </div>
        {check && check.verdict !== "passed" && (
          <div className="mt-3 flex flex-wrap gap-2 text-sm font-extrabold">
            {check.results.map((r) => (
              <span key={r.index} className={`rounded-full border-2 border-ink px-3 py-1 ${r.verdict === "passed" ? "bg-green" : "bg-rival"}`}>
                Test {r.index + 1}: {r.verdict.replace(/_/g, " ")}
              </span>
            ))}
          </div>
        )}
      </Panel>

      <Message status={status} />
      <div className="flex flex-wrap gap-3">
        <Button variant="sun" disabled={busy} onClick={() => void save()}>{isNew ? "Create problem" : "Save changes"}</Button>
        <Button variant="white" disabled={busy} onClick={() => onDone()}>Cancel</Button>
      </div>
    </div>
  );
}

export function ProblemsTab() {
  const [list, setList] = useState<AdminProblemSummary[] | null>(null);
  const [editing, setEditing] = useState<AdminProblem | "new" | null>(null);
  const [status, setStatus] = useState<Status>(null);

  const reload = useCallback(async () => {
    try {
      setList(await listProblems());
    } catch (e) {
      setStatus({ kind: "error", text: errorText(e) });
    }
  }, []);

  useEffect(() => {
    listProblems()
      .then(setList)
      .catch((e) => setStatus({ kind: "error", text: errorText(e) }));
  }, []);

  const run = async (fn: () => Promise<{ message: string }>) => {
    setStatus(null);
    try {
      setStatus({ kind: "ok", text: (await fn()).message });
      await reload();
    } catch (e) {
      setStatus({ kind: "error", text: errorText(e) });
    }
  };

  const edit = async (id: string) => {
    try {
      setEditing(await getProblem(id));
    } catch (e) {
      setStatus({ kind: "error", text: errorText(e) });
    }
  };

  if (editing) {
    return (
      <ProblemEditor
        initial={editing === "new" ? null : editing}
        onDone={(message) => {
          setEditing(null);
          setStatus(message ? { kind: "ok", text: message } : null);
          void reload();
        }}
      />
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="font-bold text-muted">
          {list ? `${list.length} problems · ${list.filter((p) => p.hidden).length} hidden` : "Loading…"}
        </p>
        <Button variant="green" size="sm" onClick={() => setEditing("new")}>+ New problem</Button>
      </div>

      <Message status={status} />

      <ul className="flex flex-col gap-3">
        {list?.map((p) => (
          <li key={p.id} className={`flex flex-wrap items-center justify-between gap-3 rounded-[18px] border-[3px] border-ink p-4 shadow-chunky-sm ${p.hidden ? "bg-ground" : "bg-white"}`}>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-lg font-extrabold">{p.title}</span>
                <Badge className="bg-green">{p.difficulty}</Badge>
                {p.hidden && <Badge>hidden</Badge>}
              </div>
              <div className="text-sm font-bold text-muted">{p.id} · {p.tests} tests · played {p.plays} times</div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="white" size="sm" onClick={() => void edit(p.id)}>Edit</Button>
              <Button variant="white" size="sm" onClick={() => void run(() => setProblemHidden(p.id, !p.hidden))}>
                {p.hidden ? "Show" : "Hide"}
              </Button>
              <Button variant="ink" size="sm" disabled={p.plays > 0}
                title={p.plays > 0 ? "Played problems can't be deleted. Hide them instead." : undefined}
                onClick={() => window.confirm(`Delete "${p.title}" for good?`) && void run(() => deleteProblem(p.id))}>
                Delete
              </Button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
