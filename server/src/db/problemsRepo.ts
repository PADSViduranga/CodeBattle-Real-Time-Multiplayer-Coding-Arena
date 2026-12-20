import { eq, sql } from "drizzle-orm";
import { db } from "./index";
import { problems } from "./schema";

export type ProblemRow = typeof problems.$inferSelect;

export async function getRandomProblem(): Promise<ProblemRow | undefined> {
  const [problem] = await db.select().from(problems).orderBy(sql`random()`).limit(1);
  return problem;
}

export async function getProblemById(id: string): Promise<ProblemRow | undefined> {
  const [problem] = await db.select().from(problems).where(eq(problems.id, id)).limit(1);
  return problem;
}

export async function getRandomProblems(count: number): Promise<ProblemRow[]> {
  return db.select().from(problems).orderBy(sql`random()`).limit(count);
}

export async function getRandomProblems(count: number): Promise<ProblemRow[]> {
  return db.select().from(problems).orderBy(sql`random()`).limit(count);
}

export async function getRandomProblems(count: number): Promise<ProblemRow[]> {
  return db.select().from(problems).orderBy(sql`random()`).limit(count);
}

export async function getRandomProblems(count: number): Promise<ProblemRow[]> {
  return db.select().from(problems).orderBy(sql`random()`).limit(count);
}

export async function getRandomProblems(count: number): Promise<ProblemRow[]> {
  return db.select().from(problems).orderBy(sql`random()`).limit(count);
}
