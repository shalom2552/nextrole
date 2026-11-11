import type { PgTable } from "drizzle-orm/pg-core";
import { appParts, buildApp } from "./app.js";
import { createDatabase, type Database } from "./db/database.js";
import * as schema from "./db/schema.js";
import { createSchemaTables, createTestDatabase } from "./db/test-database.js";
import { installJournal } from "./journal/install.js";
import type { OptionListRegistration } from "./option-lists/store.js";

export interface TestApp {
  app: ReturnType<typeof buildApp>;
  database: Database;
  close: () => Promise<void>;
}

export interface TestFixtures {
  schema?: Record<string, PgTable>;
  optionLists?: readonly OptionListRegistration[];
}

export async function createTestApp(fixtures: TestFixtures = {}): Promise<TestApp> {
  const testDatabase = await createTestDatabase();
  const database = createDatabase(testDatabase.config);
  await database.migrate();

  const fixtureTables = Object.values(fixtures.schema ?? {});
  if (fixtureTables.length > 0) {
    await createSchemaTables((statement) => database.db.execute(statement), schema, { ...schema, ...fixtures.schema });
    await installJournal(database.db, fixtureTables);
  }

  const app = buildApp(database, {}, {
    tables: [...appParts.tables, ...fixtureTables],
    optionLists: [...appParts.optionLists, ...(fixtures.optionLists ?? [])],
    entities: appParts.entities,
  });

  return {
    app,
    database,
    async close() {
      await app.close();
      await database.close();
      await testDatabase.drop();
    },
  };
}
