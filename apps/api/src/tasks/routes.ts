import { applicationType, contactType, type OpenTasksCut, openTasksCut, openTasksPath, taskDayField, taskLinkField, taskType, type UndatedCut, undatedMax, undatedPath } from "@nextrole/shared";
import { and, desc, eq, isNull, type SQL, sql } from "drizzle-orm";
import type { PgColumn } from "drizzle-orm/pg-core";
import type { FastifyInstance } from "fastify";
import type { Db } from "../db/database.js";
import { recordRoute } from "../entities/record-route.js";
import { type EntityRegistration, registrationOf } from "../entities/registration.js";
import type { EntityStore } from "../entities/store.js";
import { live } from "../entities/table.js";
import { reminderColumns } from "../notes/reminders.js";
import { queryOf, timeZoneOf } from "../query.js";

export function linkedTaskRoutes(db: Db, registrations: readonly EntityRegistration[], stores: readonly EntityStore[]) {
  return async (app: FastifyInstance) => {
    const tasks = registrationOf(registrations, taskType.slug);
    const store = registrationOf(stores, taskType.slug);
    for (const target of [applicationType.slug, contactType.slug]) {
      const field = taskLinkField(target);
      if (!field) throw new Error(`no Task field for ${target}`);
      const column = tasks.table[field.key] as PgColumn;
      recordRoute(app, db, registrationOf(registrations, target), taskType.slug, (id) => store.listWhere(db, and(live(tasks.table), eq(column, id)) as SQL));
    }
  };
}

export function undatedTaskRoutes(db: Db, registrations: readonly EntityRegistration[]) {
  return async (app: FastifyInstance) => {
    const { table, title } = registrationOf(registrations, taskType.slug);
    const { at, openState } = reminderColumns(table, taskType, taskDayField);
    app.get(undatedPath, async (): Promise<UndatedCut> => {
      const rows = await db
        .select({ id: table.id, title: sql<string>`${title()}`, total: sql<string>`count(*) over ()` })
        .from(table)
        .where(and(live(table), isNull(at), openState))
        .orderBy(desc(table.createdAt), desc(table.id))
        .limit(undatedMax);
      return { items: rows.toReversed().map((row) => ({ type: taskType.slug, id: row.id as string, title: row.title })), total: Number(rows[0]?.total ?? 0) };
    });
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
