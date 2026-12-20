import { Queue, QueueEvents } from "bullmq";
import { config } from "../config";
import type { LanguageId } from "../sandbox/languages";
import type { TestCase, JudgeResult } from "../sandbox/judge";

export const QUEUE_NAME = "submissions";

export interface SubmissionJob {
  language: LanguageId;
  code: string;
  tests: TestCase[];
  roomId?: string;
  playerId?: string;
}

// BullMQ opens its own Redis connections from these options
const redisUrl = new URL(config.redisUrl);
export const bullConnection = {
  host: redisUrl.hostname,
  port: Number(redisUrl.port) || 6379,
  maxRetriesPerRequest: null,
};

export const submissionQueue = new Queue<SubmissionJob, JudgeResult>(QUEUE_NAME, {
  connection: bullConnection,
  defaultJobOptions: {
    attempts: 1,                                   // don't re-run player code automatically
    removeOnComplete: { age: 3600, count: 1000 },  // keep finished jobs for 1 hour
    removeOnFail: { age: 24 * 3600 },
  },
});

// Lets us wait for a specific job's result
export const submissionEvents = new QueueEvents(QUEUE_NAME, { connection: bullConnection });
