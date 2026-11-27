import { type FieldOfKind, interactionType, isUuid, recentInteractionsMax } from "@nextrole/shared";
import { asc, desc, eq, inArray, or, type SQL, sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import type { Db } from "../db/database.js";
import { dependentsOf, type EntityRegistration, registrationOf } from "../entities/registration.js";
import { type EntityStore, noSuchRecord } from "../entities/store.js";
import { happened, interactionColumns } from "./happened.js";

interface TimelineParams {
  id: string;
}

export function timelineRoutes(db: Db, registrations: readonly EntityRegistration[], stores: readonly EntityStore[]) {
  const own = registrationOf(registrations, interactionType.slug);
  const interactions = registrationOf(stores, interactionType.slug);
  const links = own.type.fields.filter((field): field is FieldOfKind<"relation"> => field.kind === "relation" && field.several === true);
  const linkTo = (slug: string) => {
    const field = links.find((candidate) => candidate.target === slug);
    return field && own.relationLink(field.key);
  };

  function linkedTo(slug: string, id: string): SQL {
    const direct = linkTo(slug);
    const conditions = direct ? [inArray(own.table.id, db.select({ id: direct.recordId }).from(direct).where(eq(direct.targetId, id)))] : [];
    for (const { registration: dependent, column } of dependentsOf(registrations, slug)) {
      const link = linkTo(dependent.type.slug);
      if (!link) continue;
      const through = db.select({ id: link.recordId }).from(link).innerJoin(dependent.table, eq(dependent.table.id, link.targetId)).where(eq(column, id));
      conditions.push(inArray(own.table.id, through));
    }
    return or(...conditions) ?? sql`false`;
  }

  return async (app: FastifyInstance) => {
    for (const { target } of links) {
      const { table, type } = registrationOf(registrations, target);
      app.get<{ Params: TimelineParams }>(`/api/entities/${target}/:id/interactions`, async (request, reply) => {
        const { id } = request.params;
        const [found] = isUuid(id) ? await db.select({ id: table.id }).from(table).where(eq(table.id, id)) : [];
        if (!found) return reply.code(404).send({ message: noSuchRecord(type) });
        return interactions.listWhere(db, linkedTo(target, id));
      });
    }
  };
}

export function recentInteractionRoutes(db: Db, registrations: readonly EntityRegistration[], stores: readonly EntityStore[], now: () => Date) {
  const { table } = registrationOf(registrations, interactionType.slug);
  const interactions = registrationOf(stores, interactionType.slug);
  const { occurredAt } = interactionColumns({ table });

  return async (app: FastifyInstance) => {
    app.get("/api/interactions/recent", async () => {
      const newest = db.select({ id: table.id }).from(table).where(happened(occurredAt, now())).orderBy(desc(occurredAt), asc(table.id)).limit(recentInteractionsMax);
      return interactions.listWhere(db, inArray(table.id, newest));
    });
  };
}
