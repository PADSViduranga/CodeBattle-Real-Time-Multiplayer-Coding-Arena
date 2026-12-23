import { and, eq, inArray, notInArray, sql } from "drizzle-orm";

import { config } from "../config";
import type { QuestionKind } from "../battle/questionKinds";
import { db } from "./index";
import { problems } from "./schema";

const visible = eq(problems.hidden, false);

export type ProblemRow = typeof problems.$inferSelect;

export async function getRandomProblem(): Promise<ProblemRow | undefined> {
  const [problem] = await getRandomProblems(1);
  return problem;
}

export async function getProblemById(id: string): Promise<ProblemRow | undefined> {
  const [problem] = await db.select().from(problems).where(eq(problems.id, id)).limit(1);
  return problem;
}

// Picks `count` different questions. Each slot first picks a kind at random (so the small
// set of code problems isn't buried under hundreds of quiz questions), then a question of that kind.
export async function getRandomProblems(
  count: number,
  difficulty?: ProblemRow["difficulty"],
  kinds: QuestionKind[] = config.battleKinds
): Promise<ProblemRow[]> {
  const base = difficulty ? and(visible, eq(problems.difficulty, difficulty)) : visible;

  // Only kinds that have at least one question available
  const available = await db
    .select({ kind: problems.kind, n: sql<number>`count(*)::int` })
    .from(problems)
    .where(and(base, inArray(problems.kind, kinds)))
    .groupBy(problems.kind);
  if (available.length === 0) return [];

  const wanted = new Map<string, number>();
  for (let i = 0; i < count; i++) {
    const { kind } = available[Math.floor(Math.random() * available.length)];
    wanted.set(kind, (wanted.get(kind) ?? 0) + 1);
  }

  const picked: ProblemRow[] = [];
  for (const [kind, n] of wanted) {
    const rows = await db
      .select()
      .from(problems)
      .where(and(base, eq(problems.kind, kind as QuestionKind)))
      .orderBy(sql`random()`)
      .limit(n);
    picked.push(...rows);
  }

  // Not enough of some kind? Fill up with any other allowed question
  if (picked.length < count) {
    const have = picked.map((p) => p.id);
    const notPicked = have.length > 0 ? notInArray(problems.id, have) : undefined;
    picked.push(
      ...(await db
        .select()
        .from(problems)
        .where(and(base, inArray(problems.kind, kinds), notPicked))
        .orderBy(sql`random()`)
        .limit(count - picked.length))
    );
  }

  // Shuffle so the kinds come in a random order
  for (let i = picked.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [picked[i], picked[j]] = [picked[j], picked[i]];
  }
  return picked;
}
