import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { afterAll, beforeAll, expect, test } from "vitest";
import { createDatabase, type Database } from "./database.js";
import { createTestDatabase, type TestDatabase } from "./test-database.js";

let testDatabase: TestDatabase;
let database: Database;

beforeAll(async () => {
  testDatabase = await createTestDatabase();
  database = createDatabase(testDatabase.config);
});

afterAll(async () => {
  await database.close();
  await testDatabase.drop();
});

async function migrationFileCount(): Promise<number> {
  const journal = JSON.parse(await readFile(fileURLToPath(new URL("../../drizzle/meta/_journal.json", import.meta.url)), "utf8"));
  return journal.entries.length;
}

async function appliedMigrationCount(): Promise<number> {
  const client = new pg.Client(testDatabase.config);
  await client.connect();
  try {
    const result = await client.query("SELECT count(*)::int AS count FROM drizzle.__drizzle_migrations");
    return result.rows[0].count;
  } finally {
    await client.end();
  }
}

test("migrate applies each migration once, even when run again", async () => {
  await database.migrate();
  await database.migrate();

  expect(await appliedMigrationCount()).toBe(await migrationFileCount());
});

test("reports up when the database is reachable", async () => {
  expect(await database.isUp()).toBe(true);
});

test("reports down when the database is unreachable", async () => {
  const unreachable = createDatabase({ ...testDatabase.config, host: "127.0.0.1", port: 1 });

  expect(await unreachable.isUp()).toBe(false);

  await unreachable.close();
});
