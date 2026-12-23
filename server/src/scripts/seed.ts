import fs from "node:fs";
import path from "node:path";
import { sql } from "drizzle-orm";
import { db, pool } from "../db";
import { problems } from "../db/schema";
import { PROBLEMS, STARTER } from "../battle/problems";

type NewProblem = typeof problems.$inferInsert;

// The question bank (more coding problems, fix the bug, fill in the blank, predict the output,
// multiple choice) lives in server/data/questions, one JSON file per kind
const BANK_DIR = path.join(__dirname, "../../data/questions");
const BANK_FILES = ["code.json", "fix.json", "blank.json", "output.json", "choice.json"];

function loadBank(): NewProblem[] {
  const rows: NewProblem[] = [];
  for (const file of BANK_FILES) {
    const items = JSON.parse(fs.readFileSync(path.join(BANK_DIR, file), "utf8")) as NewProblem[];
    for (const item of items) {
      // Coding problems get the usual starter code; the other kinds don't use it
      rows.push({ ...item, starterCode: item.kind === "code" ? STARTER : ({} as NewProblem["starterCode"]) });
    }
  }
  return rows;
}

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

  // The bank is added in batches; questions already in the database are left alone
  const bank = loadBank();
  let added = 0;
  for (let i = 0; i < bank.length; i += 200) {
    const rows = await db
      .insert(problems)
      .values(bank.slice(i, i + 200))
      .onConflictDoNothing()
      .returning({ id: problems.id });
    added += rows.length;
  }
  console.log(`🌱 Question bank: ${added} added, ${bank.length - added} already there (${bank.length} in total)`);

  await pool.end();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
