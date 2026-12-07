import { cleanText, copy, linkableTypes } from "@nextrole/shared";
import type { FastifyInstance } from "fastify";
import type { Db } from "../db/database.js";
import { Refusal } from "../errors.js";
import { queryOf, readLimit } from "../query.js";
import { defaultLimit, maxLimit, type SearchStore } from "./store.js";

interface SearchParams {
  q?: string;
  types?: string;
  limit?: string;
  offset?: string;
}

const linkableSlugs = linkableTypes.map((type) => type.slug);

export function searchRoutes(db: Db, store: SearchStore) {
  return async (app: FastifyInstance) => {
    app.get<{ Querystring: SearchParams }>("/api/search", { schema: queryOf("q", "types", "limit", "offset") }, async (request) => {
      const { q = "", types = "", limit, offset = "0" } = request.query;

      const named = types
        .split(",")
        .map((slug) => slug.trim())
        .filter((slug) => slug !== "");
      const unknown = named.find((slug) => !store.types.includes(slug));
      if (unknown !== undefined) throw new Refusal(400, copy.server.search.typeError(unknown));

      const count = readLimit(limit, defaultLimit, maxLimit);
      if (!/^\d+$/.test(offset)) throw new Refusal(400, copy.server.search.offsetError);

      return store.search(db, {
        term: cleanText(q),
        types: named.length > 0 ? named : linkableSlugs,
        limit: count,
        offset: Math.min(Number(offset), Number.MAX_SAFE_INTEGER),
      });
    });
  };
}
