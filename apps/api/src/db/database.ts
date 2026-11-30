import { fileURLToPath } from "node:url";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { migrate as applyMigrations } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";
import { installStarterFields } from "../custom-fields/starter-fields.js";
import { requireEnv } from "../env.js";
import type { Refusal } from "../errors.js";
import { installJournal } from "../journal/install.js";
import { installBuiltInViews } from "../views/built-in.js";
import { journaledTables } from "./journaled-tables.js";
import * as schema from "./schema.js";

const drizzleFolder = fileURLToPath(new URL("../../drizzle", import.meta.url));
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
  migrate: () => Promise<{ starterFieldsRefused: Refusal | null }>;
  onConnectionError: (listener: (error: Error) => void) => void;
  close: () => Promise<void>;
}

interface DatabaseOptions {
  statementTimeoutMillis?: number;
}

export function createDatabase(
  config: DatabaseConfig,
  { statementTimeoutMillis: statementTimeout = statementTimeoutMillis }: DatabaseOptions = {},
): Database {
  const pool = new pg.Pool({
    ...config,
    connectionTimeoutMillis: connectTimeoutMillis,
    statement_timeout: statementTimeout,
    options: "-c jit=off",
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
      const client = new pg.Client(config);
      await client.connect();
      try {
        const migrator = drizzle({ client });
        await applyMigrations(migrator, { migrationsFolder: drizzleFolder });
        await installJournal(migrator, journaledTables);
        const starterFieldsRefused = await installStarterFields(migrator);
        await installBuiltInViews(migrator);
        return { starterFieldsRefused };
      } finally {
        await client.end();
      }
    },
    onConnectionError(listener) {
      pool.on("error", listener);
    },
    async close() {
      await pool.end();
    },
  };
}
