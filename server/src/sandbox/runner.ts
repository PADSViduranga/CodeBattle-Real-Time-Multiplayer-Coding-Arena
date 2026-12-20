import { spawn } from "child_process";
import { randomUUID } from "crypto";
import { LANGUAGES, type LanguageId } from "./languages";

export interface RunResult {
  stdout: string;
  stderr: string;
  exitCode: number | null;
  timedOut: boolean;
  outputLimitExceeded: boolean;
  durationMs: number;
}

export const LIMITS = {
  timeoutMs: 3000,
  memory: "128m",
  cpus: "0.5",
  pids: "64",
  maxOutputBytes: 64 * 1024,
  maxCodeBytes: 64 * 1024,
};

export function runCode(language: LanguageId, code: string, input: string): Promise<RunResult> {
  if (Buffer.byteLength(code) > LIMITS.maxCodeBytes) {
    return Promise.reject(new Error("Code is too large"));
  }

  const lang = LANGUAGES[language];
  const containerName = `cb-run-${randomUUID()}`;

  const args = [
    "run", "--rm", "-i",
    "--name", containerName,
    "--network", "none",
    "--memory", LIMITS.memory,
    "--memory-swap", LIMITS.memory,
    "--cpus", LIMITS.cpus,
    "--pids-limit", LIMITS.pids,
    "--read-only",
    "--tmpfs", "/tmp:rw,size=16m",
    "--user", "65534:65534",
    "--cap-drop", "ALL",
    "--security-opt", "no-new-privileges",
    "-e", "CODE", // value comes from the env below, so code never appears in the process list
    lang.image,
    "sh", "-c", `printf '%s' "$CODE" > /tmp/${lang.fileName} && exec ${lang.runCommand}`,
  ];

  return new Promise((resolve) => {
    const start = Date.now();
    const child = spawn("docker", args, { env: { ...process.env, CODE: code } });

    let stdout = "";
    let stderr = "";
    let bytes = 0;
    let timedOut = false;
    let outputLimitExceeded = false;

    const killContainer = () => {
      spawn("docker", ["kill", containerName], { stdio: "ignore" });
    };

    const timer = setTimeout(() => {
      timedOut = true;
      killContainer();
    }, LIMITS.timeoutMs);

    const collect = (target: "stdout" | "stderr") => (chunk: Buffer) => {
      bytes += chunk.length;
      if (bytes > LIMITS.maxOutputBytes) {
        if (!outputLimitExceeded) {
          outputLimitExceeded = true;
          killContainer();
        }
        return;
      }
      if (target === "stdout") stdout += chunk.toString();
      else stderr += chunk.toString();
    };

    child.stdout.on("data", collect("stdout"));
    child.stderr.on("data", collect("stderr"));
    child.stdin.on("error", () => {}); // program may exit before reading all input

    child.on("error", (err) => {
      clearTimeout(timer);
      resolve({
        stdout: "", stderr: `Failed to start sandbox: ${err.message}`,
        exitCode: null, timedOut: false, outputLimitExceeded: false,
        durationMs: Date.now() - start,
      });
    });

    child.on("close", (exitCode) => {
      clearTimeout(timer);
      resolve({
        stdout, stderr, exitCode, timedOut, outputLimitExceeded,
        durationMs: Date.now() - start,
      });
    });

    child.stdin.end(input);
  });
}
