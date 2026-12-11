import {
  dayMs,
  type EntitySlug,
  type EntityType,
  type FieldDefinition,
  noteType,
  type OpenReminder,
  type Reminder,
  readReminder,
  type RemindersCut,
  type ReminderState,
  type Repeat,
  reminderOrder,
  remindersPath,
  showMax,
} from "@nextrole/shared";
import { and, eq, isNotNull, ne, or, type SQL, sql } from "drizzle-orm";
import { type PgColumn, unionAll } from "drizzle-orm/pg-core";
import type { FastifyInstance } from "fastify";
import type { Db } from "../db/database.js";
import { kindPart, type Row, reminderKeys } from "../entities/kinds.js";
import { type EntityRegistration, registrationOf } from "../entities/registration.js";
import type { JournalReader } from "../journal/journal.js";
import { dueOrNext } from "../notifications/facts.js";
import { live } from "../entities/table.js";
import { queryOf, timeZoneOf } from "../query.js";

export type LoadReminders = (db: JournalReader, now: Date) => Promise<OpenReminder[]>;

export function reminderColumns(table: EntityRegistration["table"], type: EntityType, field: FieldDefinition) {
  const keys = reminderKeys(field);
  const column = (key: string) => table[key] as PgColumn;
  const stateField = type.fields.find((candidate) => candidate.kind === "fixedOption" && candidate.fixedList === "reminder-states");
  if (!stateField) throw new Error(`${type.slug} has no reminder state`);
  const at = column(keys.at);
  const repeat = column(keys.repeat);
  const state = column(stateField.key);
  const openState = eq(state, "open" satisfies ReminderState);
  return {
    at,
    keys,
    column,
    openState,
    open: and(isNotNull(at), or(openState, ne(repeat, "never" satisfies Repeat))) as SQL,
    done: and(isNotNull(at), eq(repeat, "never" satisfies Repeat), eq(state, "done" satisfies ReminderState)) as SQL,
    columns: Object.fromEntries(Object.values(keys).map((key) => [key, column(key)])),
    read: (row: Row): Reminder | null => readReminder(kindPart(field).read(field, row)),
  };
}

const noteField = (): FieldDefinition => {
  const field = noteType.fields.find((candidate) => candidate.kind === "reminder");
  if (!field) throw new Error("notes have no reminder field");
  return field;
};

export function noteReminder(registrations: readonly EntityRegistration[]) {
  const notes = registrationOf(registrations, noteType.slug as EntitySlug).table;
  return { notes, ...reminderColumns(notes, noteType, noteField()) };
}

function ringing({ table, type, title }: EntityRegistration, field: FieldDefinition) {
  const { at, keys, column, open } = reminderColumns(table, type, field);
  const timed = column(keys.timed);
  const ringingOpen = and(live(table), open, field.kind === "reminder" && field.rings === "timed" ? eq(timed, true) : undefined) as SQL;
  return {
    table,
    at,
    open: ringingOpen,
    fields: {
      type: sql<EntitySlug>`${type.slug}::text`,
      id: table.id,
      title: sql<string>`${title()}`,
      at,
      timed,
      repeat: column(keys.repeat),
      days: column(keys.days),
      anchor: column(keys.anchor),
      until: column(keys.until),
      every: column(keys.every),
    },
  };
}

type RingingRow = { type: EntitySlug; id: string; title: string; at: Date; timed: boolean; repeat: unknown; days: unknown; anchor: unknown; until: unknown; every: unknown };

const toOpen = ({ type, id, title, at, ...rest }: RingingRow): OpenReminder => ({ type, id, title, ...(readReminder({ at: at.toISOString(), ...rest }) as Reminder) });

const ringingFields = (registrations: readonly EntityRegistration[]) =>
  registrations.flatMap((registration) => registration.type.fields.flatMap((field) => (field.kind === "reminder" && field.rings !== undefined ? [ringing(registration, field)] : [])));

export function reminderLoader(registrations: readonly EntityRegistration[]): LoadReminders {
  const parts = ringingFields(registrations);
  return async (db, now) => {
    const from = new Date(now.getTime() + dayMs).toISOString();
    const [first, second, ...rest] = parts.map(({ table, at, open, fields }) =>
      db
        .select(fields)
        .from(table)
        .where(and(open, dueOrNext(table, at, open, from))),
    );
    if (!first) return [];
    const rows = (await (second ? unionAll(first, second, ...rest) : first)) as RingingRow[];
    return rows.map(toOpen);
  };
}

export function reminderRoutes(db: Db, registrations: readonly EntityRegistration[]) {
  const { table, open, fields } = ringing(registrationOf(registrations, noteType.slug as EntitySlug), noteField());
  return async (app: FastifyInstance) => {
    app.get<{ Querystring: { timeZone?: string } }>(remindersPath, { schema: queryOf("timeZone") }, async (request): Promise<RemindersCut> => {
      const order = reminderOrder(timeZoneOf(request.query.timeZone));
      const rows = (await db
        .select({ ...fields, made: table.createdAt })
        .from(table)
        .where(open)) as (RingingRow & { made: Date })[];
      const ranked = rows.map(({ made, ...row }) => ({ ...toOpen(row), made: made.toISOString() })).toSorted(order);
      return { reminders: ranked.slice(0, showMax).map(({ made: _, ...reminder }) => reminder), total: rows.length };
    });
  };
}
