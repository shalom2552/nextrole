import Fastify, { type FastifyServerOptions } from "fastify";

export interface AppDependencies {
  isDatabaseUp: () => Promise<boolean>;
}

export function buildApp(dependencies: AppDependencies, options: FastifyServerOptions = {}) {
  const app = Fastify(options);

  app.get("/api/health", async (_request, reply) => {
    if (await dependencies.isDatabaseUp()) {
      return { status: "ok", database: "up" };
    }
    return reply.code(503).send({ status: "error", database: "down" });
  });

  return app;
}
