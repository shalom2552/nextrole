import { buildApp } from "./app.js";
import { createDatabase, type Database } from "./db/database.js";
import { createTestDatabase } from "./db/test-database.js";

export interface TestApp {
  app: ReturnType<typeof buildApp>;
  database: Database;
  close: () => Promise<void>;
}

export async function createTestApp(): Promise<TestApp> {
  const testDatabase = await createTestDatabase();
  const database = createDatabase(testDatabase.config);
  await database.migrate();
  const app = buildApp(database);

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
