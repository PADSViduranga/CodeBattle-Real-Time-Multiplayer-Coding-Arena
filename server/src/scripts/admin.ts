import { eq, isNotNull, or } from "drizzle-orm";
import { db } from "../db";
import { users } from "../db/schema";

const USAGE = `Usage:
  npx tsx src/scripts/admin.ts list
  npx tsx src/scripts/admin.ts make-admin <username>
  npx tsx src/scripts/admin.ts remove-admin <username>
  npx tsx src/scripts/admin.ts ban <username> [reason...]
  npx tsx src/scripts/admin.ts unban <username>`;

async function main() {
  const [cmd, username, ...rest] = process.argv.slice(2);

  if (cmd === "list") {
    const rows = await db
      .select({ username: users.username, role: users.role, bannedAt: users.bannedAt, banReason: users.banReason })
      .from(users)
      .where(or(eq(users.role, "admin"), isNotNull(users.bannedAt)));
    console.table(rows.map((r) => ({ ...r, bannedAt: r.bannedAt?.toISOString() ?? "" })));
    return;
  }

  let changes: Partial<typeof users.$inferInsert>;
  if (cmd === "make-admin") changes = { role: "admin" };
  else if (cmd === "remove-admin") changes = { role: "player" };
  else if (cmd === "ban") changes = { bannedAt: new Date(), banReason: rest.join(" ") || null };
  else if (cmd === "unban") changes = { bannedAt: null, banReason: null };
  else {
    console.log(USAGE);
    process.exit(1);
  }
  if (!username) {
    console.log(USAGE);
    process.exit(1);
  }

  const [row] = await db
    .update(users)
    .set(changes)
    .where(eq(users.username, username))
    .returning({ username: users.username, role: users.role, bannedAt: users.bannedAt, banReason: users.banReason });

  if (!row) {
    console.error(`❌ No user called "${username}"`);
    process.exit(1);
  }
  console.log(`✅ ${row.username}: role=${row.role}, banned=${row.bannedAt ? `yes (${row.banReason ?? "no reason"})` : "no"}`);
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
