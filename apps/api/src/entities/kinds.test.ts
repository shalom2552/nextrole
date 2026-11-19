import { defineEntityType } from "@nextrole/shared";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import { afterAll, beforeAll, expect, test } from "vitest";
import { createSchemaTables, createTestDatabase, type TestDatabase } from "../db/test-database.js";
import { apiOptionListParts } from "../option-lists/parts.js";
import { kindPart, type Row } from "./kinds.js";
import { entityTables } from "./table.js";

const eventType = defineEntityType({
  slug: "events",
  labels: { title: { one: "Event", many: "Events" }, sentence: { one: "event", many: "events" } },
  titleField: "name",
  fields: [
    { key: "name", label: "Name", kind: "text" },
    { key: "seats", label: "Seats", kind: "number" },
    { key: "day", label: "Day", kind: "date" },
    { key: "startsAt", label: "Starts at", kind: "date", time: true },
    { key: "online", label: "Online", kind: "checkbox" },
  ],
  searchable: ["name"],
  recordPage: { facts: [] },
  capabilities: { taggable: false, linkable: false, inNav: false },
});
const { table: events } = entityTables(eventType, apiOptionListParts);

let testDatabase: TestDatabase;
let pool: pg.Pool;
let db: ReturnType<typeof drizzle>;

beforeAll(async () => {
  testDatabase = await createTestDatabase();
  pool = new pg.Pool(testDatabase.config);
  db = drizzle({ client: pool });
  await createSchemaTables((statement) => pool.query(statement), {}, { events });
});

afterAll(async () => {
  await pool.end();
  await testDatabase.drop();
});

const write = (values: Row): Row => Object.assign({}, ...eventType.fields.map((field) => kindPart(field).write(field, values[field.key])));
const read = (row: Row): Row => Object.fromEntries(eventType.fields.map((field) => [field.key, kindPart(field).read(field, row)]));

async function roundTrip(values: Row): Promise<Row> {
  const [inserted] = await db
    .insert(events)
    .values(write(values) as never)
    .returning({ id: events.id });
  const [row] = (await db
    .select()
    .from(events)
    .where(eq(events.id, inserted?.id as string))) as Row[];
  return read(row as Row);
}

test("number, date, date and time and checkbox values read back as written", async () => {
  const values = { name: "Meetup", seats: 40.5, day: "2026-03-01", startsAt: "2026-03-01T17:30:00.000Z", online: true };

  expect(await roundTrip(values)).toEqual(values);
});

test("a date and time keeps the instant whatever offset it was sent in", async () => {
  const read = await roundTrip({ name: "Call", startsAt: "2026-03-01T19:30:00+02:00", online: false });

  expect(read.startsAt).toBe("2026-03-01T17:30:00.000Z");
});

test("empty values read as null, and an unchecked box as false", async () => {
  expect(await roundTrip({ name: "Draft", online: false })).toEqual({ name: "Draft", seats: null, day: null, startsAt: null, online: false });
});
