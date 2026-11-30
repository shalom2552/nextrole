import { copy, isUuid } from "@nextrole/shared";
import type { FastifyInstance } from "fastify";
import type { Db } from "../db/database.js";
import { Refusal } from "../errors.js";
import { queryOf } from "../query.js";
import type { MentionStore } from "./store.js";

export function mentionRoutes(db: Db, store: MentionStore) {
  return async (app: FastifyInstance) => {
    app.get<{ Querystring: { to?: string } }>("/api/mentions", { schema: queryOf("to") }, async (request) => {
      const { to } = request.query;
      if (to === undefined || !isUuid(to)) throw new Refusal(400, copy.server.mentions.toError);
      return store.mentioning(db, to);
    });
  };
}
