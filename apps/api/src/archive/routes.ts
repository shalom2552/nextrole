import { applicationStageField, applicationType, type ArchiveCounts, archiveCountsPath, closedStageCategories } from "@nextrole/shared";
import { sql } from "drizzle-orm";
import type { PgColumn } from "drizzle-orm/pg-core";
import type { FastifyInstance } from "fastify";
import type { Db } from "../db/database.js";
import { type EntityRegistration, registrationOf } from "../entities/registration.js";
import { qualified } from "../entities/table.js";
import { stages } from "../option-lists/parts.js";

export function archiveRoutes(db: Db, entities: readonly EntityRegistration[]) {
  const applications = registrationOf(entities, applicationType.slug).table;
  const stage = applications[applicationStageField.key] as PgColumn;
  const category = (stages as unknown as Record<string, PgColumn>).category as PgColumn;
  const archived = entities.map(
    ({ type, table }) => sql`(SELECT count(*)::int FROM ${table} WHERE ${qualified(table.archivedAt)} IS NOT NULL) AS ${sql.identifier(type.slug)}`,
  );
  const closed = sql.join(
    closedStageCategories.map((name) => sql`${name}`),
    sql`, `,
  );
  const finished = sql`(SELECT count(*)::int FROM ${applications} JOIN ${stages} ON ${qualified(stages.id)} = ${qualified(stage)} WHERE ${qualified(applications.archivedAt)} IS NULL AND ${qualified(category)} IN (${closed})) AS finished`;

  return async (app: FastifyInstance) => {
    app.get(archiveCountsPath, async (): Promise<ArchiveCounts> => {
      const { rows } = await db.execute<Record<string, number>>(sql`SELECT ${sql.join([...archived, finished], sql`, `)}`);
      const [row = {}] = rows;
      return {
        archived: Object.fromEntries(entities.map(({ type }) => [type.slug, row[type.slug] ?? 0])) as ArchiveCounts["archived"],
        finished: row.finished ?? 0,
      };
    });
  };
}
