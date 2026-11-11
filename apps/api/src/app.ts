import Fastify, { type FastifyServerOptions } from "fastify";
import type { PgTable } from "drizzle-orm/pg-core";
import type { Database } from "./db/database.js";
import { journaledTables } from "./db/journaled-tables.js";
import { createJournal } from "./journal/journal.js";
import { journalRoutes } from "./journal/routes.js";
import { apiOptionListParts, optionListRegistrations } from "./option-lists/parts.js";
import { optionListRoutes } from "./option-lists/routes.js";
import { createOptionListStore, type OptionListRegistration } from "./option-lists/store.js";
import { palette } from "./option-lists/palette.js";
import { createReferences } from "./db/references.js";
import { entityRegistrations } from "./entities/parts.js";
import { entityRoutes } from "./entities/routes.js";
import { createEntityStore, type EntityRegistration } from "./entities/store.js";
import { settingsRoutes } from "./settings/routes.js";
import { createSettingsStore } from "./settings/store.js";

export interface AppParts {
  tables: readonly PgTable[];
  optionLists: readonly OptionListRegistration[];
  entities: readonly EntityRegistration[];
}

export const appParts: AppParts = {
  tables: journaledTables,
  optionLists: optionListRegistrations,
  entities: entityRegistrations,
};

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
  const references = createReferences(parts.tables);
  const optionLists = parts.optionLists.map((registration) => createOptionListStore(registration, { palette, references }));

  app.register(settingsRoutes(settings, journal));
  app.register(journalRoutes(journal));
  const entities = parts.entities.map((registration) => {
    const ownLinks = new Set<PgTable>(registration.optionLinks.values());
    return createEntityStore(registration, {
      lists: apiOptionListParts,
      references: createReferences(parts.tables.filter((table) => !ownLinks.has(table))),
    });
  });

  app.register(optionListRoutes(database.db, optionLists, journal));
  app.register(entityRoutes(database.db, entities, journal));

  return app;
}
