import Fastify, { type FastifyServerOptions } from "fastify";
import type { Database } from "./db/database.js";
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

  app.register(settingsRoutes(createSettingsStore(database.db)));

  return app;
}
