import { type ArchiveCounts, archiveCountsPath } from "@nextrole/shared";
import { sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import type { Db } from "../db/database.js";
import type { EntityRegistration } from "../entities/registration.js";

export function archiveRoutes(db: Db, entities: readonly EntityRegistration[]) {
  const archived = entities.map(({ type, table }) => sql`(SELECT count(*)::int FROM ${table} WHERE ${table.archivedAt} IS NOT NULL) AS ${sql.identifier(type.slug)}`);

  return async (app: FastifyInstance) => {
    app.get(archiveCountsPath, async (): Promise<ArchiveCounts> => {
      const { rows } = await db.execute<Record<string, number>>(sql`SELECT ${sql.join(archived, sql`, `)}`);
      const [row = {}] = rows;
      return Object.fromEntries(entities.map(({ type }) => [type.slug, row[type.slug] ?? 0])) as ArchiveCounts;
    });
  };
}
