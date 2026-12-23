import { sql } from "drizzle-orm";
import { db, pool } from "../db";
import { problems } from "../db/schema";
import { PROBLEMS } from "../battle/problems";

// Adds problems that aren't in the database yet. Existing ones are left alone,
// because admins may have edited them in the admin panel. The only exception:
// a problem with no hints yet gets the built-in hints.
async function main() {
  for (const p of PROBLEMS) {
    const [row] = await db
      .insert(problems)
      .values(p)
      .onConflictDoUpdate({
        target: problems.id,
        set: { hints: p.hints },
        setWhere: sql`jsonb_array_length(${problems.hints}) = 0`,
      })
      .returning({ inserted: sql<boolean>`(xmax = 0)` });
    if (!row) console.log(`✔️  Already there: ${p.title}`);
    else console.log(row.inserted ? `🌱 Added: ${p.title}` : `💡 Hints added: ${p.title}`);
  }
  await pool.end();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
