import { randomUUID } from "node:crypto";
import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { generateDrizzleJson, generateMigration } from "drizzle-kit/api";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate as applyMigrations } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";
import { unjournaledSetting } from "../journal/install.js";
import { createDatabase, type DatabaseConfig, databaseConfigFromEnv } from "./database.js";

export interface TestDatabase {
  config: DatabaseConfig;
  drop: () => Promise<void>;
}

export async function createTestDatabase(): Promise<TestDatabase> {
  const adminConfig = databaseConfigFromEnv();
  const config: DatabaseConfig = { ...adminConfig, database: `nextrole_test_${randomUUID().replaceAll("-", "")}` };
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

export async function createSchemaTables(
  run: (statement: string) => Promise<unknown>,
  from: Record<string, unknown>,
  to: Record<string, unknown>,
): Promise<void> {
  for (const statement of await generateMigration(generateDrizzleJson(from), generateDrizzleJson(to))) {
    await run(statement);
  }
}

type Row = pg.QueryResult["rows"][number];

export type MigratedRun = (
  one: (query: string, values?: unknown[]) => Promise<Row>,
  client: pg.Client,
  migrate: () => Promise<void>,
  config: DatabaseConfig,
) => Promise<void>;

// A throwaway database migrated up to, not including, the migration tagged `tag`, for testing what that migration does
// to data. `migrate` then runs the rest as the app does; `config` opens the app on it afterwards.
export async function migratedBefore(tag: string, run: MigratedRun) {
  const database = await createTestDatabase();
  const folder = await mkdtemp(join(tmpdir(), "migrations-"));
  try {
    await cp(fileURLToPath(new URL("../../drizzle", import.meta.url)), folder, { recursive: true });
    const journalPath = join(folder, "meta", "_journal.json");
    const journal = JSON.parse(await readFile(journalPath, "utf8"));
    journal.entries = journal.entries.filter((entry: { tag: string }) => entry.tag < tag);
    await writeFile(journalPath, JSON.stringify(journal));
    // Migrations only: the journal goes on every table the app has now, some of which later migrations make.
    const before = new pg.Client({ ...database.config, options: `-c ${unjournaledSetting}=on` });
    await before.connect();
    try {
      await applyMigrations(drizzle({ client: before }), { migrationsFolder: folder });
    } finally {
      await before.end();
    }

    const client = new pg.Client({ ...database.config, options: `-c ${unjournaledSetting}=on` });
    await client.connect();
    try {
      const one = async (query: string, values: unknown[] = []): Promise<Row> => (await client.query(query, values)).rows[0];
      const migrate = async () => {
        const after = createDatabase(database.config);
        try {
          await after.migrate();
        } finally {
          await after.close();
        }
      };
      await run(one, client, migrate, database.config);
    } finally {
      await client.end();
    }
  } finally {
    await rm(folder, { recursive: true });
    await database.drop();
  }
}
