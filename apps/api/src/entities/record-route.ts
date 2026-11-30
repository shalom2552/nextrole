import { isUuid } from "@nextrole/shared";
import { eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import type { Db } from "../db/database.js";
import type { EntityRegistration } from "./registration.js";
import { noSuchRecord, RecordGone } from "./store.js";

type Registered = Pick<EntityRegistration, "type" | "table">;

export async function requireRecord(db: Db, { type, table }: Registered, id: string): Promise<string> {
  const [found] = isUuid(id) ? await db.select({ id: table.id }).from(table).where(eq(table.id, id)) : [];
  if (!found) throw new RecordGone(noSuchRecord(type));
  return id;
}

export function recordRoute(app: FastifyInstance, db: Db, registration: Registered, path: string, answer: (id: string) => Promise<unknown>) {
  app.get<{ Params: { id: string } }>(`/api/entities/${registration.type.slug}/:id/${path}`, async (request) =>
    answer(await requireRecord(db, registration, request.params.id)),
  );
}
