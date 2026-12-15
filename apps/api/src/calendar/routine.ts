import {
  blockType,
  byText,
  changeLabel,
  copy,
  dayOf,
  detachedPart,
  type EntityRecord,
  type EntityValues,
  hasRoutineOwn,
  isRecord,
  isUuid,
  parseRoutineCreate,
  parseRoutinePatch,
  type RoutineBlock,
  routineBlockPath,
  routineEnd,
  routineOf,
  routinePartSync,
  routinePath,
  routineStart,
  routineStatus,
  routineWrite,
  seriesShapeOf,
} from "@nextrole/shared";
import { and, asc, eq, gte, isNull, lt, type SQL, sql } from "drizzle-orm";
import type { PgColumn } from "drizzle-orm/pg-core";
import type { FastifyInstance } from "fastify";
import { inIdOrder } from "../db/lock-order.js";
import type { Db } from "../db/database.js";
import { kindPart, type Row, reminderKeys } from "../entities/kinds.js";
import { type EntityRegistration, registrationOf } from "../entities/registration.js";
import { type EntityStore, RecordGone } from "../entities/store.js";
import { live } from "../entities/table.js";
import { accepted, Refusal } from "../errors.js";
import type { Journal, JournalTx } from "../journal/journal.js";
import { queryOf, timeZoneOf } from "../query.js";
import { columnKeys } from "./dated.js";

interface RoutineParams {
  id: string;
}

interface RoutineQuery {
  timeZone?: string;
}

const words = copy.server.routine;
const thing = copy.terms.routineBlock;

export function routineRoutes(db: Db, registrations: readonly EntityRegistration[], stores: readonly EntityStore[], journal: Journal, now: () => Date) {
  const store = registrationOf(stores, blockType.slug);
  const { table } = registrationOf(registrations, blockType.slug);
  const { keys, start } = seriesShapeOf(blockType);
  const column = (key: string) => table[key] as PgColumn;
  const [link, day, skipped, routine, until] = [column(keys.link), column(keys.day), column(keys.skipped), column(keys.routine), column(reminderKeys(start).until)];
  const read = blockType.fields.filter((field) => ["name", "color", start.key, "end"].includes(field.key));
  const columns = Object.fromEntries([["id", table.id], ...read.flatMap((field) => columnKeys(field).map((key) => [key, column(key)]))]);

  async function detachOwned(tx: JournalTx, ids: readonly string[], removeEmpty = true, extraRemove: readonly string[] = []) {
    const records = ids.length > 0 ? await store.getMany(tx, ids, []) : [];
    const detach = records.filter((record) => hasRoutineOwn(record.values)).map((record) => record.id);
    const drop = [...extraRemove, ...(removeEmpty ? records.filter((record) => !hasRoutineOwn(record.values)).map((record) => record.id) : [])];
    if (detach.length > 0) await store.updateMany(tx, detach, detachedPart);
    if (drop.length > 0) await store.remove(tx, drop);
  }

  async function syncFutureParts(tx: JournalTx, id: string, was: RoutineBlock, now: RoutineBlock, today: string, timeZone: string) {
    const later = await tx
      .select({ id: table.id, day })
      .from(table)
      .where(and(eq(link, id), gte(day, today), eq(skipped, false)))
      .orderBy(asc(table.id));
    if (later.length === 0) return;
    const dropped: string[] = [];
    const groups = new Map<string, { values: EntityValues; ids: string[] }>();
    for (const row of later) {
      const synced = routinePartSync(was, now, row.day as string, timeZone);
      if (synced === "detach") dropped.push(row.id as string);
      else if (synced !== null) {
        const key = JSON.stringify(synced);
        groups.set(key, { values: synced, ids: [...(groups.get(key)?.ids ?? []), row.id as string] });
      }
    }
    for (const { values, ids } of groups.values()) await store.updateMany(tx, ids, values);
    await detachOwned(tx, dropped);
  }

  async function lockedRoutine(tx: JournalTx, id: string): Promise<EntityRecord> {
    if (!isUuid(id)) throw new RecordGone(words.goneError);
    await tx.select({ id: table.id }).from(table).where(eq(table.id, id)).for("update");
    const found = await store.get(tx, id);
    const status = found && routineStatus(found.values);
    if (!found || !status) throw new RecordGone(words.goneError);
    if (status === "ended") throw new Refusal(409, words.endedError);
    return found;
  }

  const zoneAndToday = (zone: unknown) => {
    const timeZone = timeZoneOf(zone);
    return { timeZone, today: dayOf(now(), timeZone) };
  };

  return async (app: FastifyInstance) => {
    app.get<{ Querystring: RoutineQuery }>(routinePath, { schema: queryOf("timeZone") }, async (request): Promise<RoutineBlock[]> => {
      const timeZone = timeZoneOf(request.query.timeZone);
      const rows = (await db
        .select(columns)
        .from(table)
        .where(and(live(table), eq(routine, true), isNull(link), isNull(until)))) as Row[];
      return rows
        .map((row) => routineOf({ id: row.id as string, values: Object.fromEntries(read.map((field) => [field.key, kindPart(field).read(field, row)])) }, timeZone))
        .toSorted((a, b) => byText(a.start, b.start) || a.name.localeCompare(b.name) || byText(a.id, b.id));
    });

    app.post(routinePath, async (request) => {
      const body = isRecord(request.body) ? request.body : {};
      const values = accepted(parseRoutineCreate(body.values));
      const { timeZone, today } = zoneAndToday(body.timeZone);
      return journal.record(changeLabel.added(thing, values.name), async (tx) =>
        routineOf(await store.create(tx, { name: values.name, color: values.color, ...routineStart(values, today, timeZone), [keys.routine]: true }), timeZone),
      );
    });

    app.patch<{ Params: RoutineParams }>(routineBlockPath(":id"), async (request) => {
      const body = isRecord(request.body) ? request.body : {};
      const edits = accepted(parseRoutinePatch(body.values));
      const { timeZone, today } = zoneAndToday(body.timeZone);
      const { data, change } = await journal.record<{ block: RoutineBlock; label: string }>(
        async (_, done) => done.label,
        async (tx) => {
          const found = await lockedRoutine(tx, request.params.id);
          const was = routineOf(found, timeZone);
          const write = routineWrite(found, edits, today, timeZone);
          if (write.kind === "refused") throw new Refusal(400, write.message);
          if (write.kind === "none") return { block: was, label: "" };
          if (write.kind === "split") {
            const ended = await store.create(tx, write.ended);
            await tx
              .update(table)
              .set({ [keys.link]: ended.id, updatedAt: sql`now()` } as never)
              .where(inIdOrder(table, and(eq(link, found.id), lt(day, today)) as SQL));
          }
          const block = routineOf(await store.update(tx, found.id, write.live), timeZone);
          await syncFutureParts(tx, found.id, was, block, today, timeZone);
          return { block, label: changeLabel.routineChanged(was, block) };
        },
      );
      return { data: data.block, change };
    });

    app.delete<{ Params: RoutineParams; Querystring: RoutineQuery }>(routineBlockPath(":id"), { schema: queryOf("timeZone") }, async (request) => {
      const { timeZone, today } = zoneAndToday(request.query.timeZone);
      const { change } = await journal.record<string>(
        async (_, label) => label,
        async (tx) => {
          const found = await lockedRoutine(tx, request.params.id);
          const ending = routineEnd(found, today, timeZone);
          if (ending.kind === "delete") {
            const liveParts = await tx
              .select({ id: table.id })
              .from(table)
              .where(and(eq(link, found.id), eq(skipped, false)))
              .orderBy(asc(table.id));
            await detachOwned(
              tx,
              liveParts.map((row) => row.id as string),
              false,
            );
            await store.remove(tx, [found.id]);
          } else {
            await store.update(tx, found.id, { [start.key]: ending.start });
            const later = await tx
              .select({ id: table.id, skipped })
              .from(table)
              .where(and(eq(link, found.id), gte(day, today)))
              .orderBy(asc(table.id));
            await detachOwned(
              tx,
              later.filter((row) => !row.skipped).map((row) => row.id as string),
              true,
              later.filter((row) => row.skipped === true).map((row) => row.id as string),
            );
          }
          return changeLabel.deleted(thing, routineOf(found, timeZone).name);
        },
      );
      return { data: null, change };
    });
  };
}
