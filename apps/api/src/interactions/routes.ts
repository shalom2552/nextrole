import { type FieldOfKind, happenedBy, happensAt, interactionType, type RecentInteractions, showMax } from "@nextrole/shared";
import { and, asc, desc, eq, gt, inArray, min, or, type SQL, sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import type { Db } from "../db/database.js";
import { dependentsOf, type EntityRegistration, registrationOf } from "../entities/registration.js";
import { recordRoute } from "../entities/record-route.js";
import type { EntityStore } from "../entities/store.js";
import { happened, interactionColumns } from "./happened.js";
import { live } from "../entities/table.js";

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
      recordRoute(app, db, registrationOf(registrations, target), "interactions", (id) => interactions.listWhere(db, linkedTo(target, id)));
    }
  };
}

export function recentInteractionRoutes(db: Db, registrations: readonly EntityRegistration[], stores: readonly EntityStore[], now: () => Date) {
  const { table } = registrationOf(registrations, interactionType.slug);
  const interactions = registrationOf(stores, interactionType.slug);
  const { occurredAt } = interactionColumns({ table });

  return async (app: FastifyInstance) => {
    app.get("/api/interactions/recent", async (): Promise<RecentInteractions> => {
      const at = now();
      const newest = db
        .select({ id: table.id })
        .from(table)
        .where(and(live(table), happened(occurredAt, at)))
        .orderBy(desc(occurredAt), asc(table.id))
        .limit(showMax);
      const [found, [soonest]] = await Promise.all([
        interactions.listWhere(db, inArray(table.id, newest)),
        db
          .select({ at: min(occurredAt) })
          .from(table)
          .where(and(live(table), gt(occurredAt, happenedBy(at)))),
      ]);
      const planned = soonest?.at as Date | null | undefined;
      return { interactions: found, next: planned ? happensAt(planned.toISOString()) : null };
    });
  };
}
