import { resolveEntityType, type TodayCut, todayCut, todayPath, todayTypes } from "@nextrole/shared";
import type { FastifyInstance } from "fastify";
import type { Db } from "../db/database.js";
import { type EntityRegistration, registrationOf } from "../entities/registration.js";
import type { EntityStore } from "../entities/store.js";
import { queryOf, weekStartIn } from "../query.js";
import { askedOf, type CutQuery } from "../views/cut.js";
import { datedOf, withTitles } from "./dated.js";

interface TodayParts {
  registrations: readonly EntityRegistration[];
  stores: readonly Pick<EntityStore, "type" | "related">[];
}

export function todayRoutes(db: Db, { registrations, stores }: TodayParts) {
  const parts = todayTypes.map((slug) => registrationOf(registrations, slug));
  return async (app: FastifyInstance) => {
    app.get<{ Querystring: CutQuery & { weekStart?: string } }>(todayPath, { schema: queryOf("show", "today", "timeZone", "weekStart") }, async (request): Promise<TodayCut> => {
      const { show, today, timeZone } = askedOf(request.query);
      const span = { from: today, to: today, timeZone, weekStart: weekStartIn(request.query.weekStart), today };
      const found = await Promise.all(parts.map((registration) => datedOf(db, registration, resolveEntityType(registration.type, []), span, show)));
      const rest = found.flatMap((each) => each.rests).reduce((sum, { more }) => sum + more, 0);
      const { items, total } = todayCut(
        found.flatMap((each) => each.items),
        rest,
        show,
        timeZone,
      );
      return { items: await withTitles(db, stores, items), total };
    });
  };
}
