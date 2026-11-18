import { cp, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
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

test("a later migration can seed rows into a journaled table", async () => {
  await database.migrate();
  const folder = await mkdtemp(join(tmpdir(), "migrations-"));
  await cp(fileURLToPath(new URL("../../drizzle", import.meta.url)), folder, { recursive: true });
  const journalPath = join(folder, "meta", "_journal.json");
  const journal = JSON.parse(await readFile(journalPath, "utf8"));
  const tag = "9999_seed_settings";
  journal.entries.push({ idx: journal.entries.length, version: "7", when: Date.now(), tag, breakpoints: true });
  await writeFile(journalPath, JSON.stringify(journal));
  await writeFile(join(folder, `${tag}.sql`), 'INSERT INTO "settings" DEFAULT VALUES ON CONFLICT DO NOTHING;');
  const seeding = createDatabase(testDatabase.config, { migrationsFolder: folder });

  await expect(seeding.migrate()).resolves.toEqual({ starterFieldsRefused: null });

  await seeding.close();
});
