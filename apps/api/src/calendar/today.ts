import { blockType, resolveEntityType, type TodayCut, todayCut, todayPath } from "@nextrole/shared";
import type { FastifyInstance } from "fastify";
import type { Db } from "../db/database.js";
import { type EntityRegistration, registrationOf } from "../entities/registration.js";
import { queryOf, weekStartIn } from "../query.js";
import { askedOf, type CutQuery } from "../views/cut.js";
import { datedOf, type Titles, withTitles } from "./dated.js";

interface TodayParts extends Titles {
  registrations: readonly EntityRegistration[];
}

export function todayRoutes(db: Db, { registrations, stores, links }: TodayParts) {
  const blocks = registrationOf(registrations, blockType.slug);
  const type = resolveEntityType(blocks.type, []);
  return async (app: FastifyInstance) => {
    app.get<{ Querystring: CutQuery & { weekStart?: string } }>(todayPath, { schema: queryOf("show", "today", "timeZone", "weekStart") }, async (request): Promise<TodayCut> => {
      const { show, today, timeZone } = askedOf(request.query);
      const span = { from: today, to: today, timeZone, weekStart: weekStartIn(request.query.weekStart), today };
      const { items, total } = todayCut(await datedOf(db, blocks, type, span), show, timeZone);
      return { items: await withTitles(db, { stores, links }, items), total };
    });
  };
}
