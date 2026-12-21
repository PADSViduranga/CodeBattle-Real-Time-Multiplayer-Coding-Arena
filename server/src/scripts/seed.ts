import { db, pool } from "../db";
import { problems } from "../db/schema";
import { PROBLEMS } from "../battle/problems";

// Adds problems that aren't in the database yet. Existing ones are left alone,
// because admins may have edited them in the admin panel.
async function main() {
  for (const p of PROBLEMS) {
    const inserted = await db.insert(problems).values(p).onConflictDoNothing().returning({ id: problems.id });
    console.log(inserted.length ? `🌱 Added: ${p.title}` : `✔️  Already there: ${p.title}`);
  }
  await pool.end();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
