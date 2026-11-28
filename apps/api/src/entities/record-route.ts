import { isUuid } from "@nextrole/shared";
import { eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import type { Db } from "../db/database.js";
import type { EntityRegistration } from "./registration.js";
import { noSuchRecord } from "./store.js";

export function recordRoute(app: FastifyInstance, db: Db, { type, table }: EntityRegistration, path: string, answer: (id: string) => Promise<unknown>) {
  app.get<{ Params: { id: string } }>(`/api/entities/${type.slug}/:id/${path}`, async (request, reply) => {
    const { id } = request.params;
    const [found] = isUuid(id) ? await db.select({ id: table.id }).from(table).where(eq(table.id, id)) : [];
    if (!found) return reply.code(404).send({ message: noSuchRecord(type) });
    return answer(id);
  });
}
