import { runCode } from "./runner";
import { LANGUAGES, type LanguageId } from "./languages";

export interface TestCase {
  input: string;
  expectedOutput: string;
}

export type Verdict =
  | "passed"
  | "wrong_answer"
  | "compile_error"
  | "runtime_error"
  | "time_limit_exceeded"
  | "output_limit_exceeded";

export interface TestResult {
  index: number;
  verdict: Verdict;
  durationMs: number;
  stderr?: string;
}

export interface JudgeResult {
  passed: number;
  total: number;
  verdict: Verdict;
  results: TestResult[];
}

// Ignore Windows line endings and trailing spaces so "5 \n" matches "5"
const normalize = (s: string) =>
  s.replace(/\r\n/g, "\n").split("\n").map((line) => line.trimEnd()).join("\n").trim();

export async function judge(
  language: LanguageId,
  code: string,
  tests: TestCase[]
): Promise<JudgeResult> {
  const lang = LANGUAGES[language];
  const results: TestResult[] = [];

  for (const [index, test] of tests.entries()) {
    const run = await runCode(language, code, test.input);

    let verdict: Verdict;
    if (run.timedOut) verdict = "time_limit_exceeded";
    else if (run.outputLimitExceeded) verdict = "output_limit_exceeded";
    else if (run.exitCode !== 0 && lang.compileErrorPattern?.test(run.stderr)) verdict = "compile_error";
    else if (run.exitCode !== 0) verdict = "runtime_error";
    else if (normalize(run.stdout) === normalize(test.expectedOutput)) verdict = "passed";
    else verdict = "wrong_answer";

    const showStderr = verdict === "runtime_error" || verdict === "compile_error";
    results.push({
      index,
      verdict,
      durationMs: run.durationMs,
      stderr: showStderr ? run.stderr.replace("__COMPILE_ERROR__", "").trim().slice(0, 2000) : undefined,
    });

    if (verdict !== "passed") break; // stop at the first failing test, like most judges
  }

  const passed = results.filter((r) => r.verdict === "passed").length;
  const verdict = results[results.length - 1]?.verdict ?? "runtime_error";
  return { passed, total: tests.length, verdict, results };
}
