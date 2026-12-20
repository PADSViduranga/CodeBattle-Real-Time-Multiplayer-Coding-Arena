import { db, pool } from "../db";
import { problems } from "../db/schema";
import { PROBLEMS } from "../battle/problems";

async function main() {
  for (const p of PROBLEMS) {
    await db
      .insert(problems)
      .values(p)
      .onConflictDoUpdate({
        target: problems.id,
        set: {
          title: p.title,
          difficulty: p.difficulty,
          description: p.description,
          examples: p.examples,
          tests: p.tests,
          starterCode: p.starterCode,
        },
      });
    console.log(`🌱 Seeded: ${p.title}`);
  }
  await pool.end();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
