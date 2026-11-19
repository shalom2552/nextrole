import { copy, isUuid } from "@nextrole/shared";
import type { FastifyInstance } from "fastify";
import type { Db } from "../db/database.js";
import { queryOf } from "../query.js";
import type { MentionStore } from "./store.js";

export function mentionRoutes(db: Db, store: MentionStore) {
  return async (app: FastifyInstance) => {
    app.get<{ Querystring: { to?: string } }>("/api/mentions", { schema: queryOf("to") }, async (request, reply) => {
      const { to } = request.query;
      if (to === undefined || !isUuid(to)) return reply.code(400).send({ message: copy.server.mentions.toError });
      return store.mentioning(db, to);
    });
  };
}
