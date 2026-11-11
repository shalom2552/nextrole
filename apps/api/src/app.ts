import Fastify, { type FastifyServerOptions } from "fastify";
import type { Database } from "./db/database.js";
import { journaledTables } from "./db/journaled-tables.js";
import { createJournal } from "./journal/journal.js";
import { journalRoutes } from "./journal/routes.js";
import { settingsRoutes } from "./settings/routes.js";
import { createSettingsStore } from "./settings/store.js";

export function buildApp(database: Database, options: FastifyServerOptions = {}) {
  const app = Fastify(options);

  app.get("/api/health", async (_request, reply) => {
    if (await database.isUp()) {
      return { status: "ok", database: "up" };
    }
    return reply.code(503).send({ status: "error", database: "down" });
  });

  const settings = createSettingsStore(database.db);
  const journal = createJournal(database.db, {
    tables: journaledTables,
    retentionDays: async () => (await settings.get()).journalRetentionDays,
  });

  app.register(settingsRoutes(settings, journal));
  app.register(journalRoutes(journal));

  return app;
}
