import { Worker } from "bullmq";
import { config } from "../config";
import { judge } from "../sandbox/judge";
import { runCode } from "../sandbox/runner";
import { LANGUAGES } from "../sandbox/languages";
import { bullConnection, QUEUE_NAME, type JobResult, type SubmissionJob } from "./submissionQueue";

let running = 0;

export function startSubmissionWorker() {
  const worker = new Worker<SubmissionJob, JobResult>(
    QUEUE_NAME,
    async (job) => {
      running++;
      const mode = job.data.mode ?? "judge";
      console.log(`▶ Job ${job.id} ${mode} (${job.data.language}) | running: ${running}/${config.sandboxConcurrency}`);
      try {
        if (mode === "run") {
          const r = await runCode(job.data.language, job.data.code, job.data.input ?? "");
          const pattern = LANGUAGES[job.data.language].compileErrorPattern;
          return {
            stdout: r.stdout.slice(0, 10_000),
            stderr: r.stderr.replace("__COMPILE_ERROR__", "").trim().slice(0, 2_000),
            exitCode: r.exitCode,
            timedOut: r.timedOut,
            outputLimitExceeded: r.outputLimitExceeded,
            compileError: r.exitCode !== 0 && Boolean(pattern?.test(r.stderr)),
            durationMs: r.durationMs,
          };
        }
        return await judge(job.data.language, job.data.code, job.data.tests);
      } finally {
        running--;
      }
    },
    { connection: bullConnection, concurrency: config.sandboxConcurrency }
  );

  worker.on("completed", (job, result) => {
    if ("verdict" in result) {
      console.log(`✔ Job ${job.id} judged: ${result.verdict} (${result.passed}/${result.total})`);
    } else {
      console.log(`✔ Job ${job.id} ran in ${result.durationMs}ms (exit ${result.exitCode})`);
    }
  });
  worker.on("failed", (job, err) => {
    console.error(`✖ Job ${job?.id} failed:`, err.message);
  });

  return worker;
}
