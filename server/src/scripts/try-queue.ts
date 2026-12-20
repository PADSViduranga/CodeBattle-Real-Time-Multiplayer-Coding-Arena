import { submissionQueue, submissionEvents } from "../queue/submissionQueue";
import { startSubmissionWorker } from "../queue/worker";
import type { JudgeResult, TestCase } from "../sandbox/judge";

const tests: TestCase[] = [
  { input: "2 3\n", expectedOutput: "5" },
  { input: "10 -4\n", expectedOutput: "6" },
];

const PY = "a, b = map(int, input().split())\nprint(a + b)";
const JS =
  "const [a, b] = require('fs').readFileSync(0, 'utf8').trim().split(/\\s+/).map(Number);\nconsole.log(a + b);";

const N = 12;

async function main() {
  const worker = startSubmissionWorker();
  await submissionEvents.waitUntilReady();

  const start = Date.now();
  const jobs = await Promise.all(
    Array.from({ length: N }, (_, i) =>
      submissionQueue.add("submit", {
        language: i % 2 === 0 ? "python" : "javascript",
        code: i % 2 === 0 ? PY : JS,
        tests,
      })
    )
  );
  console.log(`📥 Queued ${N} submissions at the same time\n`);

  const results = await Promise.all(
    jobs.map((job) => job.waitUntilFinished(submissionEvents, 60_000) as Promise<JudgeResult>)
  );

  const passed = results.filter((r) => r.verdict === "passed").length;
  console.log(`\n✅ ${passed}/${N} passed in ${Date.now() - start}ms`);

  await worker.close();
  await submissionEvents.close();
  await submissionQueue.close();
  process.exit(0);
}

main();
