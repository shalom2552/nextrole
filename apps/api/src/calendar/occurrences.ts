import {
  changeLabel,
  copy,
  dayOf,
  type EntityRecord,
  type EntityValues,
  isCalendarDay,
  isOccurrenceRefusal,
  isOccurrenceScope,
  isRecord,
  isUuid,
  type OccurrenceWrite,
  occurrencePath,
  occurrenceWrite,
  parseEntityValues,
  seriesShapeOf,
  withImplied,
} from "@nextrole/shared";
import { and, asc, eq, gte, type SQL } from "drizzle-orm";
import type { PgColumn } from "drizzle-orm/pg-core";
import type { FastifyInstance } from "fastify";
import type { Db } from "../db/database.js";
import { type EntityRegistration, registrationOf } from "../entities/registration.js";
import { type EntityStore, noSuchRecord, RecordGone } from "../entities/store.js";
import { accepted, Refusal } from "../errors.js";
import type { Journal, JournalTx } from "../journal/journal.js";
import { queryOf, timeZoneOf } from "../query.js";

interface DayParams {
  id: string;
  day: string;
}

interface DayQuery {
  scope?: string;
  timeZone?: string;
}

const words = copy.server.occurrences;

export function occurrenceRoutes(db: Db, registrations: readonly EntityRegistration[], stores: readonly EntityStore[], journal: Journal, now: () => Date) {
  return async (app: FastifyInstance) => {
    for (const store of stores) {
      const { type } = store;
      if (!type.series) continue;
      const { keys } = seriesShapeOf(type);
      const { table } = registrationOf(registrations, type.slug);
      const [link, day] = [table[keys.link], table[keys.day]] as [PgColumn, PgColumn];

      async function occurrenceAt({ id, day: on }: DayParams) {
        if (!isCalendarDay(on)) throw new Refusal(400, words.dayError);
        const found = isUuid(id) ? await store.get(db, id) : undefined;
        if (!found) throw new RecordGone(noSuchRecord(type));
        const seriesId = found.values[keys.link];
        if (typeof seriesId !== "string") {
          const [part] = await store.listWhere(db, and(eq(link, found.id), eq(day, on)) as SQL);
          return { series: found, part: part ?? null };
        }
        const series = found.values[keys.day] === on ? await store.get(db, seriesId) : undefined;
        if (!series) throw new Refusal(400, words.notOccurrenceError);
        return { series, part: found };
      }

      async function apply(tx: JournalTx, series: EntityRecord, write: OccurrenceWrite): Promise<EntityRecord> {
        if (write.kind === "part") return store.putSeriesDay(tx, write.values);
        if (write.kind === "delete") {
          await store.remove(tx, [series.id]);
          return series;
        }
        const next = write.next && (await store.create(tx, write.next));
        const ended = await store.update(tx, series.id, write.series);
        const later = await tx
          .select({ id: table.id })
          .from(table)
          .where(and(eq(link, series.id), gte(day, write.from)))
          .orderBy(asc(table.id));
        await store.remove(
          tx,
          later.map((row) => row.id as string),
        );
        return next ?? ended;
      }

      async function write(params: DayParams, scope: unknown, zone: unknown, edits: EntityValues | null) {
        if (!isOccurrenceScope(scope)) throw new Refusal(400, words.scopeError);
        const timeZone = timeZoneOf(zone);
        const { series, part } = await occurrenceAt(params);
        const planned = occurrenceWrite(type, { series, part, day: params.day, today: dayOf(now(), timeZone), timeZone }, scope, edits);
        if (isOccurrenceRefusal(planned)) throw new Refusal(planned.status, planned.message);
        const name = await store.oneLine(db, part ?? series);
        const label = changeLabel.occurrence(type.labels, name, params.day, scope, edits === null ? "deleted" : "changed");
        return journal.record(label, (tx) => apply(tx, series, planned));
      }

      const path = occurrencePath(type.slug, ":id", ":day");

      app.patch<{ Params: DayParams }>(path, async (request) => {
        const body = isRecord(request.body) ? request.body : {};
        const resolved = await store.resolve(db);
        return write(request.params, body.scope, body.timeZone, withImplied(resolved, accepted(parseEntityValues(resolved, body.values, "update"))));
      });

      app.delete<{ Params: DayParams; Querystring: DayQuery }>(path, { schema: queryOf("scope", "timeZone") }, async (request) =>
        write(request.params, request.query.scope, request.query.timeZone, null),
      );
    }
  };
}
