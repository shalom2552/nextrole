import type { Option } from "@nextrole/shared";
import { sql } from "drizzle-orm";
import type { PgTable } from "drizzle-orm/pg-core";
import pg from "pg";
import { inject, vi } from "vitest";
import { appParts, buildApp } from "./app.js";
import type { ExternalFetcher } from "./calendar/external-fetch.js";
import { createDatabase, type Database } from "./db/database.js";
import * as schema from "./db/schema.js";
import { createSchemaTables, createTestDatabase } from "./db/test-database.js";
import { installJournal } from "./journal/install.js";
import { type JournalDb, type JournalTx, withoutJournal } from "./journal/journal.js";
import type { LinkRegistration } from "./links/parts.js";
import type { PushSender } from "./notifications/push-sender.js";
import type { OptionListRegistration } from "./option-lists/store.js";

export interface TestApp {
  app: ReturnType<typeof buildApp>;
  database: Database;
  close: () => Promise<void>;
}

interface TestFixtures {
  schema?: Record<string, PgTable>;
  optionLists?: readonly OptionListRegistration[];
  links?: readonly LinkRegistration[];
  optionLinks?: readonly PgTable[];
  now?: () => Date;
  pushSender?: PushSender;
  externalFetcher?: ExternalFetcher;
}

export async function createTestApp(fixtures: TestFixtures = {}): Promise<TestApp> {
  const testDatabase = await createTestDatabase({ template: inject("migratedTemplate") });
  const database = createDatabase(testDatabase.config);

  const fixtureTables = Object.values(fixtures.schema ?? {});
  if (fixtureTables.length > 0) {
    await createSchemaTables((statement) => database.db.execute(statement), schema, { ...schema, ...fixtures.schema });
    await installJournal(database.db, fixtureTables);
  }

  const app = buildApp(
    database,
    {},
    {
      tables: [...appParts.tables, ...fixtureTables],
      optionLists: [...appParts.optionLists, ...(fixtures.optionLists ?? [])],
      entities: appParts.entities,
      links: [...appParts.links, ...(fixtures.links ?? [])],
      optionLinks: [...appParts.optionLinks, ...(fixtures.optionLinks ?? [])],
    },
    fixtures.now,
    fixtures.pushSender,
    fixtures.externalFetcher,
  );

  return {
    app,
    database,
    async close() {
      await app.close();
      await database.close();
    },
  };
}

export async function whileHeld<T>(db: JournalDb, hold: (tx: JournalTx) => Promise<unknown>, racing: () => Promise<T>, then?: (tx: JournalTx) => Promise<unknown>): Promise<T> {
  let pending: Promise<T> | undefined;
  await withoutJournal(db, async (tx) => {
    await hold(tx);
    pending = racing();
    for (let tries = 0; ; tries++) {
      const result = await db.execute(sql`SELECT count(*)::int AS waiting FROM pg_stat_activity WHERE datname = current_database() AND wait_event_type = 'Lock'`);
      if ((result.rows[0] as { waiting: number }).waiting > 0) break;
      if (tries > 200) throw new Error("the racing request never waited on the lock");
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
    await then?.(tx);
  });
  return pending as Promise<T>;
}

export async function optionNamed({ app }: TestApp, slug: string, name: string): Promise<string> {
  const options: Option[] = (await app.inject({ method: "GET", url: `/api/option-lists/${slug}` })).json();
  const found = options.find((option) => option.name.toLowerCase() === name.toLowerCase());
  if (found) return found.id;
  const added = await app.inject({ method: "POST", url: `/api/option-lists/${slug}`, payload: { name } });
  if (added.statusCode !== 200) throw new Error(added.body);
  return added.json().data.id;
}

export async function countStatements(run: () => Promise<{ statusCode: number; body?: string }>): Promise<number> {
  const spy = vi.spyOn(pg.Client.prototype, "query");
  try {
    const { statusCode, body } = await run();
    if (statusCode !== 200) throw new Error(`answered ${statusCode}: ${body}`);
    return spy.mock.calls.length;
  } finally {
    spy.mockRestore();
  }
}
