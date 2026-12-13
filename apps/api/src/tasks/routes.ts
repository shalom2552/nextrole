import { linkableTypes, type OpenTasksCut, openTasksCut, openTasksPath, taskDayField, taskType } from "@nextrole/shared";
import { and, type SQL, sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import type { Db } from "../db/database.js";
import { recordRoute } from "../entities/record-route.js";
import { type EntityRegistration, registrationOf } from "../entities/registration.js";
import type { EntityStore } from "../entities/store.js";
import { live } from "../entities/table.js";
import { reminderColumns } from "../notes/reminders.js";
import { queryOf, timeZoneOf } from "../query.js";
import type { RecordLinks } from "../record-links/store.js";

export function linkedTaskRoutes(db: Db, registrations: readonly EntityRegistration[], stores: readonly EntityStore[], links: RecordLinks) {
  return async (app: FastifyInstance) => {
    const { table } = registrationOf(registrations, taskType.slug);
    const store = registrationOf(stores, taskType.slug);
    for (const target of linkableTypes) {
      recordRoute(app, db, registrationOf(registrations, target.slug), taskType.slug, (id) => store.listWhere(db, and(live(table), sql`${table.id} IN ${links.holdersOf(taskType.slug, id)}`) as SQL));
    }
  };
}

export function openTaskRoutes(db: Db, registrations: readonly EntityRegistration[]) {
  return async (app: FastifyInstance) => {
    const { table, title } = registrationOf(registrations, taskType.slug);
    const { openState, columns, read } = reminderColumns(table, taskType, taskDayField);
    app.get<{ Querystring: { timeZone?: string } }>(openTasksPath, { schema: queryOf("timeZone") }, async (request): Promise<OpenTasksCut> => {
      const rows = await db
        .select({ id: table.id, title: sql<string>`${title()}`, made: table.createdAt, ...columns })
        .from(table)
        .where(and(live(table), openState));
      return openTasksCut(
        rows.map((row) => ({ id: row.id as string, title: row.title, due: read(row), made: (row.made as Date).toISOString() })),
        timeZoneOf(request.query.timeZone),
      );
    });
  };
}
