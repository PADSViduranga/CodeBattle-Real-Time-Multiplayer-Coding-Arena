import { eq, sql } from "drizzle-orm";
import { db, pool } from "../db";
import { problems, users } from "../db/schema";
import { judge } from "../sandbox/judge";
import { LEVEL_PROBLEMS } from "../battle/levelProblems";
import { toPublicProblem } from "../battle/problems";
import { SOLUTIONS } from "./solutions";

const ok = (pass: boolean, label: string, detail = "") =>
  console.log(`${pass ? "✅" : "❌"} ${label}${detail ? ` (${detail})` : ""}`);

async function main() {
  const counts = await db
    .select({ difficulty: problems.difficulty, n: sql<number>`count(*)::int` })
    .from(problems)
    .where(eq(problems.hidden, false))
    .groupBy(problems.difficulty);
  const per = Object.fromEntries(counts.map((c) => [c.difficulty, c.n]));
  for (const level of ["easy", "medium", "hard"]) {
    ok((per[level] ?? 0) >= 10, `At least 10 visible ${level} problems (enough for a Marathon)`, `${per[level] ?? 0}`);
  }

  const all = await db.select().from(problems);
  const builtIn = all.filter((p) => SOLUTIONS[p.id]);
  ok(builtIn.every((p) => p.hints.length === 2), "Every built-in problem has 2 hints in the database");

  const leaked = all.some((p) => "hints" in toPublicProblem(p as never));
  ok(!leaked, "Hints are not part of the problem sent to players");

  const [u] = await db
    .select({ xp: users.xp, streak: users.winStreak, daily: users.dailyStreak })
    .from(users)
    .limit(1);
  ok(!u || (u.xp >= 0 && u.streak >= 0 && u.daily >= 0), "New player columns exist (XP, win streak, daily streak)");

  let failed = 0;
  for (const lp of LEVEL_PROBLEMS) {
    const row = all.find((p) => p.id === lp.id);
    if (!row) {
      failed++;
      console.log(`   missing in database: ${lp.id}`);
      continue;
    }
    const r = await judge("python", SOLUTIONS[lp.id], row.tests);
    if (r.verdict !== "passed") {
      failed++;
      console.log(`   ${lp.id}: ${r.verdict} (${r.passed}/${r.total})`);
    }
  }
  ok(failed === 0, `All ${LEVEL_PROBLEMS.length} new problems pass their tests with the reference solution`, `${failed} failed`);

  await pool.end();
}

main().catch(async (err) => {
  console.error(err);
  await pool.end();
  process.exit(1);
});
