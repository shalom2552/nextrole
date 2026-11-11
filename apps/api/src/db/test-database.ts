import { randomUUID } from "node:crypto";
import pg from "pg";
import { type DatabaseConfig, databaseConfigFromEnv } from "./database.js";

export interface TestDatabase {
  config: DatabaseConfig;
  drop: () => Promise<void>;
}

export async function createTestDatabase(): Promise<TestDatabase> {
  const adminConfig = databaseConfigFromEnv();
  const config: DatabaseConfig = { ...adminConfig, database: `jobtracker_test_${randomUUID().replaceAll("-", "")}` };
  const admin = new pg.Client(adminConfig);
  await admin.connect();
  await admin.query(`CREATE DATABASE ${config.database}`);

  return {
    config,
    async drop() {
      await admin.query(`DROP DATABASE ${config.database} WITH (FORCE)`);
      await admin.end();
    },
  };
}
