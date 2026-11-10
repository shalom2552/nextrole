import { randomUUID } from "node:crypto";
import pg from "pg";
import { afterAll, beforeAll, expect, test } from "vitest";
import { requireEnv } from "../env.js";
import { createDatabase, type Database, type DatabaseConfig } from "./database.js";

const adminConfig: DatabaseConfig = {
  host: requireEnv("PGHOST"),
  user: requireEnv("PGUSER"),
  password: requireEnv("PGPASSWORD"),
  database: requireEnv("PGDATABASE"),
};
const testConfig: DatabaseConfig = {
  ...adminConfig,
  database: `jobtracker_test_${randomUUID().replaceAll("-", "")}`,
};

const admin = new pg.Client(adminConfig);
let database: Database;

beforeAll(async () => {
  await admin.connect();
  await admin.query(`CREATE DATABASE ${testConfig.database}`);
  database = createDatabase(testConfig);
});

afterAll(async () => {
  await database.close();
  await admin.query(`DROP DATABASE ${testConfig.database} WITH (FORCE)`);
  await admin.end();
});

async function appliedMigrationCount(): Promise<number> {
  const client = new pg.Client(testConfig);
  await client.connect();
  try {
    const result = await client.query("SELECT count(*)::int AS count FROM drizzle.__drizzle_migrations");
    return result.rows[0].count;
  } finally {
    await client.end();
  }
}

test("migrate applies the initial migration once, even when run again", async () => {
  await database.migrate();
  await database.migrate();

  expect(await appliedMigrationCount()).toBe(1);
});

test("reports up when the database is reachable", async () => {
  expect(await database.isUp()).toBe(true);
});

test("reports down when the database is unreachable", async () => {
  const unreachable = createDatabase({ ...testConfig, host: "127.0.0.1", port: 1 });

  expect(await unreachable.isUp()).toBe(false);

  await unreachable.close();
});
