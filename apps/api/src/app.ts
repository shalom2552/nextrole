import Fastify, { type FastifyServerOptions } from "fastify";
import type { PgTable } from "drizzle-orm/pg-core";
import type { Database } from "./db/database.js";
import { journaledTables } from "./db/journaled-tables.js";
import { createJournal } from "./journal/journal.js";
import { journalRoutes } from "./journal/routes.js";
import { optionListRegistrations } from "./option-lists/parts.js";
import { optionListRoutes } from "./option-lists/routes.js";
import { createOptionListStore, type OptionListRegistration } from "./option-lists/store.js";
import { palette } from "./option-lists/palette.js";
import { createOptionUsages } from "./option-lists/usages.js";
import { settingsRoutes } from "./settings/routes.js";
import { createSettingsStore } from "./settings/store.js";

export interface AppParts {
  tables: readonly PgTable[];
  optionLists: readonly OptionListRegistration[];
}

export const appParts: AppParts = { tables: journaledTables, optionLists: optionListRegistrations };

export function buildApp(database: Database, options: FastifyServerOptions = {}, parts: AppParts = appParts) {
  const app = Fastify(options);

  app.get("/api/health", async (_request, reply) => {
    if (await database.isUp()) {
      return { status: "ok", database: "up" };
    }
    return reply.code(503).send({ status: "error", database: "down" });
  });

  const settings = createSettingsStore(database.db);
  const journal = createJournal(database.db, {
    tables: parts.tables,
    retentionDays: async () => (await settings.get()).journalRetentionDays,
  });
  const usages = createOptionUsages(parts.tables);
  const optionLists = parts.optionLists.map((registration) => createOptionListStore(registration, { palette, usages }));

  app.register(settingsRoutes(settings, journal));
  app.register(journalRoutes(journal));
  app.register(optionListRoutes(database.db, optionLists, journal));

  return app;
}
