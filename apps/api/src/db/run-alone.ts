import { sql } from "drizzle-orm";
import type { Db } from "./database.js";

export function runAlone<T>(db: Db, job: string, work: () => Promise<T>): Promise<T | undefined> {
  return db.transaction(async (tx) => {
    const { rows } = await tx.execute<{ free: boolean }>(sql`SELECT pg_try_advisory_xact_lock(hashtext(${`job:${job}`})) AS free`);
    return rows[0]?.free ? await work() : undefined;
  });
}
