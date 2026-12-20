import { Queue, QueueEvents } from "bullmq";
import { config } from "../config";
import type { LanguageId } from "../sandbox/languages";
import type { TestCase, JudgeResult } from "../sandbox/judge";

export const QUEUE_NAME = "submissions";

export interface SubmissionJob {
  mode?: "judge" | "run"; // judge = check against tests, run = just run on custom input
  language: LanguageId;
  code: string;
  tests: TestCase[];
  input?: string;
  roomId?: string;
  playerId?: string;
}

// Result of a plain "run" (no judging)
export interface RunOutput {
  stdout: string;
  stderr: string;
  exitCode: number | null;
  timedOut: boolean;
  outputLimitExceeded: boolean;
  compileError: boolean;
  durationMs: number;
}

export type JobResult = JudgeResult | RunOutput;

// BullMQ opens its own Redis connections from these options
const redisUrl = new URL(config.redisUrl);
export const bullConnection = {
  host: redisUrl.hostname,
  port: Number(redisUrl.port) || 6379,
  maxRetriesPerRequest: null,
};

export const submissionQueue = new Queue<SubmissionJob, JobResult>(QUEUE_NAME, {
  connection: bullConnection,
  defaultJobOptions: {
    attempts: 1,
    removeOnComplete: { age: 3600, count: 1000 },
    removeOnFail: { age: 24 * 3600 },
  },
});

export const submissionEvents = new QueueEvents(QUEUE_NAME, { connection: bullConnection });

// Many submissions can wait for results at the same time; that's expected
submissionQueue.setMaxListeners(500);
submissionEvents.setMaxListeners(500);
