import { Pool } from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import { config } from "../config";
import * as schema from "./schema";

export const pool = new Pool({ connectionString: config.databaseUrl });
export const db = drizzle({ client: pool, schema });
