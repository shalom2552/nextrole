import {
  applicationStageField,
  applicationType,
  type ArchiveCounts,
  archiveCountsPath,
  archiveFinishedPath,
  changeLabel,
  closedStageCategories,
  type Written,
} from "@nextrole/shared";
import { and, eq, inArray, sql } from "drizzle-orm";
import type { PgColumn } from "drizzle-orm/pg-core";
import type { FastifyInstance } from "fastify";
import type { Db } from "../db/database.js";
import { type EntityRegistration, registrationOf } from "../entities/registration.js";
import type { EntityStore } from "../entities/store.js";
import { live } from "../entities/table.js";
import type { Journal } from "../journal/journal.js";
import { stages } from "../option-lists/parts.js";

export function archiveRoutes(db: Db, entities: readonly EntityRegistration[], applicationStore: EntityStore, journal: Journal) {
  const applications = registrationOf(entities, applicationType.slug).table;
  const stage = applications[applicationStageField.key] as PgColumn;
  const category = (stages as unknown as Record<string, PgColumn>).category as PgColumn;
  const finished = and(live(applications), inArray(category, closedStageCategories));
  const archived = entities.map(({ type, table }) => sql`(SELECT count(*)::int FROM ${table} WHERE ${table.archivedAt} IS NOT NULL) AS ${sql.identifier(type.slug)}`);
  const finishedCount = sql`(SELECT count(*)::int FROM ${applications} JOIN ${stages} ON ${eq(stages.id, stage)} WHERE ${finished}) AS finished`;

  return async (app: FastifyInstance) => {
    app.get(archiveCountsPath, async (): Promise<ArchiveCounts> => {
      const { rows } = await db.execute<Record<string, number>>(sql`SELECT ${sql.join([...archived, finishedCount], sql`, `)}`);
      const [row = {}] = rows;
      return {
        archived: Object.fromEntries(entities.map(({ type }) => [type.slug, row[type.slug] ?? 0])) as ArchiveCounts["archived"],
        finished: row.finished ?? 0,
      };
    });

    app.post(archiveFinishedPath, async (): Promise<Written<number>> =>
      journal.record(
        async (_tx, count: number) => changeLabel.archivedCount(count, applicationType.labels),
        async (tx) => {
          const rows = await tx.select({ id: applications.id }).from(applications).innerJoin(stages, eq(stages.id, stage)).where(finished);
          const written = await applicationStore.archive(
            tx,
            rows.map((row) => row.id as string),
            true,
          );
          return written.length;
        },
      ),
    );
  };
}
