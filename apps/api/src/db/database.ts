import { fileURLToPath } from "node:url";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { migrate as applyMigrations } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";
import { installStarterFields } from "../custom-fields/starter-fields.js";
import { requireEnv } from "../env.js";
import type { Refusal } from "../errors.js";
import { installJournal, unjournaledSetting } from "../journal/install.js";
import { journaledTables } from "./journaled-tables.js";
import * as schema from "./schema.js";

const defaultMigrationsFolder = fileURLToPath(new URL("../../drizzle", import.meta.url));
const connectTimeoutMillis = 5000;
const statementTimeoutMillis = 5000;

export interface DatabaseConfig {
  host: string;
  port?: number;
  user: string;
  password: string;
  database: string;
}

export function databaseConfigFromEnv(): DatabaseConfig {
  return {
    host: requireEnv("PGHOST"),
    user: requireEnv("PGUSER"),
    password: requireEnv("PGPASSWORD"),
    database: requireEnv("PGDATABASE"),
  };
}

export type Db = NodePgDatabase<typeof schema>;

export interface Database {
  db: Db;
  isUp: () => Promise<boolean>;
  // Starter fields install here too, so every database has them, test ones included.
  migrate: () => Promise<{ starterFieldsRefused: Refusal | null }>;
  onConnectionError: (listener: (error: Error) => void) => void;
  close: () => Promise<void>;
}

export interface DatabaseOptions {
  migrationsFolder?: string;
  statementTimeoutMillis?: number;
}

export function createDatabase(
  config: DatabaseConfig,
  { migrationsFolder = defaultMigrationsFolder, statementTimeoutMillis: statementTimeout = statementTimeoutMillis }: DatabaseOptions = {},
): Database {
  // Postgres cancels a statement past the timeout itself, so its locks go with it; pg's own query_timeout only stops
  // waiting and leaves the statement running. Migrations connect on their own, without it.
  const pool = new pg.Pool({
    ...config,
    connectionTimeoutMillis: connectTimeoutMillis,
    statement_timeout: statementTimeout,
  });
  const db = drizzle({ client: pool, schema });

  return {
    db,
    async isUp() {
      try {
        await pool.query("SELECT 1");
        return true;
      } catch {
        return false;
      }
    },
    async migrate() {
      const client = new pg.Client({ ...config, options: `-c ${unjournaledSetting}=on` });
      await client.connect();
      try {
        const migrator = drizzle({ client });
        await applyMigrations(migrator, { migrationsFolder });
        await installJournal(migrator, journaledTables);
        return { starterFieldsRefused: await installStarterFields(migrator) };
      } finally {
        await client.end();
      }
    },
    onConnectionError(listener) {
      // Without a listener, an idle client losing its connection crashes the process.
      pool.on("error", listener);
    },
    async close() {
      await pool.end();
    },
  };
}
