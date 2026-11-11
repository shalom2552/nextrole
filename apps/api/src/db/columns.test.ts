import { generateDrizzleJson, generateMigration } from "drizzle-kit/api";
import { eq } from "drizzle-orm";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { pgTable, text } from "drizzle-orm/pg-core";
import pg from "pg";
import { afterAll, beforeAll, expect, test } from "vitest";
import { baseColumns } from "./columns.js";
import { createTestDatabase, type TestDatabase } from "./test-database.js";

const things = pgTable("things", { ...baseColumns(), name: text("name").notNull() });
const uuidV7 = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

let testDatabase: TestDatabase;
let client: pg.Client;
let db: NodePgDatabase;

beforeAll(async () => {
  testDatabase = await createTestDatabase();
  client = new pg.Client(testDatabase.config);
  await client.connect();
  db = drizzle({ client });
  for (const statement of await generateMigration(generateDrizzleJson({}), generateDrizzleJson({ things }))) {
    await client.query(statement);
  }
});

afterAll(async () => {
  await client.end();
  await testDatabase.drop();
});

async function insertThing(name: string) {
  const [row] = await db.insert(things).values({ name }).returning();
  if (!row) throw new Error("insert returned no row");
  return row;
}

test("a new row gets a UUID v7 id and matching created and updated times", async () => {
  const row = await insertThing("Acme");

  expect(row.id).toMatch(uuidV7);
  expect(row.createdAt).toBeInstanceOf(Date);
  expect(row.updatedAt).toEqual(row.createdAt);
});

test("ids are unique per row", async () => {
  const first = await insertThing("First");
  const second = await insertThing("Second");

  expect(second.id).not.toBe(first.id);
});

test("an update moves updated_at and keeps created_at", async () => {
  const created = await insertThing("Before");

  const [updated] = await db.update(things).set({ name: "After" }).where(eq(things.id, created.id)).returning();

  expect(updated?.createdAt).toEqual(created.createdAt);
  expect(updated?.updatedAt.getTime()).toBeGreaterThan(created.updatedAt.getTime());
});
