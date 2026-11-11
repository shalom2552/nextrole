import { fileURLToPath } from "node:url";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { migrate as applyMigrations } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";
import { requireEnv } from "../env.js";
import { installJournal, unjournaledSetting } from "../journal/install.js";
import { journaledTables } from "./journaled-tables.js";
import * as schema from "./schema.js";

const defaultMigrationsFolder = fileURLToPath(new URL("../../drizzle", import.meta.url));
const timeoutMillis = 5000;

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
  migrate: () => Promise<void>;
  onConnectionError: (listener: (error: Error) => void) => void;
  close: () => Promise<void>;
}

export interface DatabaseOptions {
  migrationsFolder?: string;
}

export function createDatabase(config: DatabaseConfig, { migrationsFolder = defaultMigrationsFolder }: DatabaseOptions = {}): Database {
  const pool = new pg.Pool({
    ...config,
    connectionTimeoutMillis: timeoutMillis,
    query_timeout: timeoutMillis,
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
