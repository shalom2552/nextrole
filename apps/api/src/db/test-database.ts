import { randomUUID } from "node:crypto";
import { generateDrizzleJson, generateMigration } from "drizzle-kit/api";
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
    // pg-pool's end() resolves before its sockets close; dropping with FORCE then kills a client
    // mid-close and its error surfaces in the test run. Wait for the connections to go first.
    async drop() {
      const deadline = Date.now() + 5000;
      while (Date.now() < deadline) {
        const result = await admin.query("SELECT count(*)::int AS count FROM pg_stat_activity WHERE datname = $1", [
          config.database,
        ]);
        if (result.rows[0].count === 0) break;
        await new Promise((resolve) => setTimeout(resolve, 20));
      }
      await admin.query(`DROP DATABASE ${config.database} WITH (FORCE)`);
      await admin.end();
    },
  };
}

// Creates the tables that `to` has beyond `from`, for fixture tables no migration knows.
export async function createSchemaTables(
  run: (statement: string) => Promise<unknown>,
  from: Record<string, unknown>,
  to: Record<string, unknown>,
): Promise<void> {
  for (const statement of await generateMigration(generateDrizzleJson(from), generateDrizzleJson(to))) {
    await run(statement);
  }
}
