import { applicationType, contactType, type ReminderState, taskType, type UndatedCut, undatedMax, undatedPath } from "@nextrole/shared";
import { and, asc, eq, isNull, sql } from "drizzle-orm";
import type { PgColumn } from "drizzle-orm/pg-core";
import type { FastifyInstance } from "fastify";
import type { Db } from "../db/database.js";
import { reminderKeys } from "../entities/kinds.js";
import { recordRoute } from "../entities/record-route.js";
import { type EntityRegistration, registrationOf } from "../entities/registration.js";
import type { EntityStore } from "../entities/store.js";
import { live } from "../entities/table.js";

export function linkedTaskRoutes(db: Db, registrations: readonly EntityRegistration[], stores: readonly EntityStore[]) {
  return async (app: FastifyInstance) => {
    const tasks = registrationOf(registrations, taskType.slug);
    const store = registrationOf(stores, taskType.slug);
    for (const target of [applicationType.slug, contactType.slug]) {
      const field = taskType.fields.find((candidate) => candidate.kind === "relation" && candidate.target === target);
      if (!field) throw new Error(`no Task field for ${target}`);
      const column = tasks.table[field.key] as PgColumn;
      recordRoute(app, db, registrationOf(registrations, target), taskType.slug, (id) => store.listWhere(db, and(live(tasks.table), eq(column, id)) ?? live(tasks.table)));
    }
  };
}

export function undatedTaskRoutes(db: Db, registrations: readonly EntityRegistration[]) {
  return async (app: FastifyInstance) => {
    const { table, title } = registrationOf(registrations, taskType.slug);
    const day = taskType.fields.find((field) => field.kind === "reminder");
    if (!day) throw new Error("tasks have no day field");
    const at = table[reminderKeys(day).at] as PgColumn;
    app.get(undatedPath, async (): Promise<UndatedCut> => {
      const rows = await db
        .select({ id: table.id, title: sql<string>`${title()}`, total: sql<string>`count(*) over ()` })
        .from(table)
        .where(and(live(table), isNull(at), eq(table.state as PgColumn, "open" satisfies ReminderState)))
        .orderBy(asc(table.createdAt), asc(table.id))
        .limit(undatedMax);
      return { items: rows.map((row) => ({ type: taskType.slug, id: row.id as string, title: row.title })), total: Number(rows[0]?.total ?? 0) };
    });
  };
}
