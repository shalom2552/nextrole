import { cleanText } from "@nextrole/shared";
import type { FastifyInstance } from "fastify";
import type { Db } from "../db/database.js";
import { queryOf } from "../query.js";
import { defaultLimit, maxLimit, type SearchStore } from "./store.js";

interface SearchParams {
  q?: string;
  types?: string;
  limit?: string;
  offset?: string;
}

export function searchRoutes(db: Db, store: SearchStore) {
  return async (app: FastifyInstance) => {
    app.get<{ Querystring: SearchParams }>("/api/search", { schema: queryOf("q", "types", "limit", "offset") }, async (request, reply) => {
      const { q = "", types = "", limit, offset = "0" } = request.query;

      const named = types
        .split(",")
        .map((slug) => slug.trim())
        .filter((slug) => slug !== "");
      const unknown = named.find((slug) => !store.types.includes(slug));
      if (unknown !== undefined) return reply.code(400).send({ message: `${unknown} is not a type you can search.` });

      const count = limit === undefined ? defaultLimit : /^\d+$/.test(limit) ? Number(limit) : 0;
      if (count < 1) {
        return reply.code(400).send({ message: "limit must be a whole number from 1." });
      }
      if (!/^\d+$/.test(offset)) return reply.code(400).send({ message: "offset must be a whole number from 0." });

      return store.search(db, {
        term: cleanText(q),
        types: named.length > 0 ? named : store.types,
        limit: Math.min(count, maxLimit),
        offset: Math.min(Number(offset), Number.MAX_SAFE_INTEGER),
      });
    });
  };
}
