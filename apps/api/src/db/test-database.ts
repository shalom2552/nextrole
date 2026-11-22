import { randomUUID } from "node:crypto";
import pg from "pg";
import { inject } from "vitest";
import { type DatabaseConfig, databaseConfigFromEnv } from "./database.js";

export interface TestDatabase {
  config: DatabaseConfig;
}

const testDatabaseName = /^nextrole_test_(\d{13})_([0-9a-f]{32}|template)$/;
const dropsAtOnce = 50;

export const testRunDatabase = (run: string, name: string) => `nextrole_test_${run}_${name}`;

async function asAdmin<T>(work: (admin: pg.Client) => Promise<T>): Promise<T> {
  const admin = new pg.Client(databaseConfigFromEnv());
  await admin.connect();
  try {
    return await work(admin);
  } finally {
    await admin.end();
  }
}

export async function createTestDatabase({
  name = testRunDatabase(inject("testRun"), randomUUID().replaceAll("-", "")),
  template,
}: { name?: string; template?: string } = {}): Promise<TestDatabase> {
  await asAdmin(async (admin) => {
    await admin.query(`CREATE DATABASE ${name}${template ? ` TEMPLATE ${template}` : ""}`);
    await admin.query(`ALTER DATABASE ${name} SET synchronous_commit = off`);
  });
  return { config: { ...databaseConfigFromEnv(), database: name } };
}

export async function dropTestDatabases(which: (run: string) => boolean): Promise<void> {
  const { rows } = await asAdmin((admin) =>
    admin.query<{ datname: string }>("SELECT datname FROM pg_database WHERE starts_with(datname, 'nextrole_test_')"),
  );
  const names = rows.map(({ datname }) => datname).filter((name) => which(testDatabaseName.exec(name)?.[1] ?? ""));
  for (let start = 0; start < names.length; start += dropsAtOnce) {
    await Promise.all(names.slice(start, start + dropsAtOnce).map((name) => asAdmin((admin) => admin.query(`DROP DATABASE ${name} WITH (FORCE)`))));
  }
}

export async function createSchemaTables(
  run: (statement: string) => Promise<unknown>,
  from: Record<string, unknown>,
  to: Record<string, unknown>,
): Promise<void> {
  const { generateDrizzleJson, generateMigration } = await import("drizzle-kit/api");
  for (const statement of await generateMigration(generateDrizzleJson(from), generateDrizzleJson(to))) {
    await run(statement);
  }
}
