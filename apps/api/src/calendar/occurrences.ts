import {
  changeLabel,
  copy,
  dayOf,
  duplicateValues,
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
import { queryOf, timeZoneOf, weekStartIn } from "../query.js";
import { updatePartRows } from "./part-updates.js";

interface DayParams {
  id: string;
  day: string;
}

interface DayQuery {
  scope?: string;
  timeZone?: string;
  weekStart?: string;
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

      async function occurrenceAt(tx: JournalTx, { id, day: on }: DayParams) {
        if (!isCalendarDay(on)) throw new Refusal(400, words.dayError);
        const found = isUuid(id) ? await store.get(tx, id) : undefined;
        if (!found) throw new RecordGone(noSuchRecord(type));
        const linked = found.values[keys.link];
        const seriesId = typeof linked === "string" ? linked : found.id;
        await tx.select({ id: table.id }).from(table).where(eq(table.id, seriesId)).for("update");
        const series = await store.get(tx, seriesId);
        if (!series || (typeof linked === "string" && found.values[keys.day] !== on)) throw new Refusal(400, words.notOccurrenceError);
        const [part] = await store.listWhere(tx, and(eq(link, series.id), eq(day, on)) as SQL);
        return { series, part: part ?? null };
      }

      const copyOf = (record: EntityRecord) => ({ id: record.id, values: accepted(parseEntityValues(type, duplicateValues(type, record.values), "create")) });

      async function apply(tx: JournalTx, series: EntityRecord, part: EntityRecord | null, write: OccurrenceWrite): Promise<EntityRecord> {
        if (write.kind === "part") {
          const saved = await (part ? store.update(tx, part.id, write.values) : store.create(tx, write.values));
          if (write.series) await store.update(tx, series.id, write.series);
          return saved;
        }
        if (write.kind === "none") return part ?? series;
        if (write.kind === "clear") {
          if (!part) return series;
          await store.remove(tx, [part.id]);
          return { ...part, values: { ...part.values, ...write.values } };
        }
        if (write.kind === "detach") {
          await (part ? store.update(tx, part.id, write.skip) : store.create(tx, write.skip));
          return store.create(tx, write.own);
        }
        if (write.kind === "delete") {
          await store.remove(tx, [series.id]);
          return series;
        }
        if (write.kind === "series") {
          const parts = await store.listWhere(tx, eq(link, series.id));
          const written = await store.update(tx, series.id, write.series);
          const planned = parts.map((each) => [each.id, write.part(each.values)] as const);
          await store.remove(
            tx,
            planned.filter(([, values]) => values === null).map(([id]) => id),
          );
          const updates = planned.flatMap(([id, values]) => (values && Object.keys(values).length > 0 ? [{ id, values }] : []));
          await updatePartRows(tx, store, table, type, updates);
          return written;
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

      async function write(params: DayParams, scope: unknown, zone: unknown, start: unknown, edits: EntityValues | null, whole?: EntityValues) {
        if (!isOccurrenceScope(scope)) throw new Refusal(400, words.scopeError);
        const timeZone = timeZoneOf(zone);
        const today = dayOf(now(), timeZone);
        const weekStart = weekStartIn(start);
        const { data, change } = await journal.record<{ record: EntityRecord; label: string }>(
          async (_, done) => done.label,
          async (tx) => {
            const { series, part } = await occurrenceAt(tx, params);
            const planned = occurrenceWrite(type, { series: copyOf(series), part: part && copyOf(part), day: params.day, today, timeZone, weekStart }, scope, edits, whole);
            if (isOccurrenceRefusal(planned)) throw new Refusal(planned.status, planned.message);
            const name = await store.oneLine(tx, scope === "day" ? (part ?? series) : series);
            return { record: await apply(tx, series, part, planned), label: changeLabel.occurrence(type.labels, name, params.day, scope, edits === null ? "deleted" : "changed") };
          },
        );
        return { data: data.record, change };
      }

      const path = occurrencePath(type.slug, ":id", ":day");

      app.patch<{ Params: DayParams }>(path, async (request) => {
        const body = isRecord(request.body) ? request.body : {};
        const resolved = await store.resolve(db);
        const whole = body.whole !== undefined ? accepted(parseEntityValues(resolved, body.whole, "update")) : undefined;
        return write(request.params, body.scope, body.timeZone, body.weekStart, withImplied(resolved, accepted(parseEntityValues(resolved, body.values, "update"))), whole);
      });

      app.delete<{ Params: DayParams; Querystring: DayQuery }>(path, { schema: queryOf("scope", "timeZone", "weekStart") }, async (request) =>
        write(request.params, request.query.scope, request.query.timeZone, request.query.weekStart, null),
      );
    }
  };
}
