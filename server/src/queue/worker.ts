import { Worker } from "bullmq";
import { config } from "../config";
import { judge, type JudgeResult } from "../sandbox/judge";
import { bullConnection, QUEUE_NAME, type SubmissionJob } from "./submissionQueue";

let running = 0;

export function startSubmissionWorker() {
  const worker = new Worker<SubmissionJob, JudgeResult>(
    QUEUE_NAME,
    async (job) => {
      running++;
      console.log(
        `▶ Job ${job.id} started (${job.data.language}) | running: ${running}/${config.sandboxConcurrency}`
      );
      try {
        return await judge(job.data.language, job.data.code, job.data.tests);
      } finally {
        running--;
      }
    },
    { connection: bullConnection, concurrency: config.sandboxConcurrency }
  );

  worker.on("completed", (job, result) => {
    console.log(`✔ Job ${job.id} done: ${result.verdict} (${result.passed}/${result.total})`);
  });
  worker.on("failed", (job, err) => {
    console.error(`✖ Job ${job?.id} failed:`, err.message);
  });

  return worker;
}
