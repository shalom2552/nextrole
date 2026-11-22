import type { TestProject } from "vitest/node";
import { createDatabase } from "./database.js";
import { createTestDatabase, dropTestDatabases, testRunDatabase } from "./test-database.js";

declare module "vitest" {
  export interface ProvidedContext {
    testRun: string;
    migratedTemplate: string;
  }
}

const staleAfterMillis = 60 * 60 * 1000;

export default async function setup(project: TestProject): Promise<() => Promise<void>> {
  const run = String(Date.now());
  await dropTestDatabases((other) => other !== "" && Date.now() - Number(other) > staleAfterMillis);
  const template = await createTestDatabase({ name: testRunDatabase(run, "template") });
  const database = createDatabase(template.config);
  await database.migrate();
  await database.close();
  project.provide("testRun", run);
  project.provide("migratedTemplate", template.config.database);
  return () => dropTestDatabases((other) => other === run);
}
