import { and, eq, sql } from "drizzle-orm";

import { db } from "./index";
import { problems } from "./schema";

const visible = eq(problems.hidden, false);

export type ProblemRow = typeof problems.$inferSelect;

export async function getRandomProblem(): Promise<ProblemRow | undefined> {
  const [problem] = await db.select().from(problems).where(visible).orderBy(sql`random()`).limit(1);
  return problem;
}

export async function getProblemById(id: string): Promise<ProblemRow | undefined> {
  const [problem] = await db.select().from(problems).where(eq(problems.id, id)).limit(1);
  return problem;
}

export async function getRandomProblems(count: number, difficulty?: ProblemRow["difficulty"]): Promise<ProblemRow[]> {
  const where = difficulty ? and(visible, eq(problems.difficulty, difficulty)) : visible;
  return db.select().from(problems).where(where).orderBy(sql`random()`).limit(count);
}
