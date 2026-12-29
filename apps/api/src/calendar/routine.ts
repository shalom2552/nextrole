import {
  blockType,
  byText,
  changeLabel,
  copy,
  dayOf,
  detachedPart,
  type EntityRecord,
  hasRoutineOwn,
  isRecord,
  isUuid,
  type EntityValues,
  parseRoutineCreate,
  parseRoutinePatch,
  parseRichText,
  type RichTextDoc,
  type RoutineBlock,
  type RoutineValues,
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
import type { Relations } from "../entities/relations.js";
import { live } from "../entities/table.js";
import { accepted, Refusal } from "../errors.js";
import type { Journal, JournalTx } from "../journal/journal.js";
import { currentMentions } from "../mentions/labels.js";
import { queryOf, timeZoneOf } from "../query.js";
import { columnKeys } from "./dated.js";
import { type PartUpdate, updatePartRows } from "./part-updates.js";

interface RoutineParams {
  id: string;
}

interface RoutineQuery {
  timeZone?: string;
}

type SharedValues = Pick<RoutineValues, "remind" | "notes">;

const words = copy.server.routine;
const thing = copy.terms.routineBlock;

export function routineRoutes(db: Db, registrations: readonly EntityRegistration[], stores: readonly EntityStore[], relations: Relations, journal: Journal, now: () => Date) {
  const store = registrationOf(stores, blockType.slug);
  const { table } = registrationOf(registrations, blockType.slug);
  const { keys, start } = seriesShapeOf(blockType);
  const column = (key: string) => table[key] as PgColumn;
  const [link, day, skipped, routine, until] = [column(keys.link), column(keys.day), column(keys.skipped), column(keys.routine), column(reminderKeys(start).until)];
  const read = blockType.fields.filter((field) => ["name", "color", start.key, "end", keys.remind, keys.notes].includes(field.key));
  const columns = Object.fromEntries([["id", table.id], ...read.flatMap((field) => columnKeys(field).map((key) => [key, column(key)]))]);

  const idOf = (row: { id: unknown }) => row.id as string;

  const stored = (values: EntityValues): EntityValues =>
    Object.hasOwn(values, keys.notes) ? { ...values, [keys.notes]: accepted(parseRichText(copy.terms.notes.title, values[keys.notes])) } : values;

  async function detachOwned(tx: JournalTx, ids: readonly string[], shared: SharedValues): Promise<ReadonlySet<string>> {
    const records = ids.length > 0 ? await store.getMany(tx, ids, []) : [];
    const owned = records.filter((record) => hasRoutineOwn(record.values));
    await updatePartRows(
      tx,
      store,
      table,
      blockType,
      owned.map(({ id, values }) => ({ id, values: stored(detachedPart(values, shared)) })),
    );
    return new Set(owned.map(idOf));
  }

  async function dropParts(tx: JournalTx, ids: readonly string[], shared: SharedValues) {
    const kept = await detachOwned(tx, ids, shared);
    const dropped = ids.filter((id) => !kept.has(id));
    if (dropped.length > 0) await store.remove(tx, dropped);
  }

  async function syncFutureParts(tx: JournalTx, id: string, was: RoutineBlock, now: RoutineBlock, today: string, timeZone: string) {
    const later = await tx
      .select({ id: table.id, day })
      .from(table)
      .where(and(eq(link, id), gte(day, today), eq(skipped, false)))
      .orderBy(asc(table.id));
    if (later.length === 0) return;
    const dropped: string[] = [];
    const updates: PartUpdate[] = [];
    for (const row of later) {
      const synced = routinePartSync(was, now, row.day as string, timeZone);
      if (synced === "detach") dropped.push(idOf(row));
      else if (synced !== null) updates.push({ id: idOf(row), values: synced });
    }
    await updatePartRows(tx, store, table, blockType, updates);
    await dropParts(tx, dropped, { remind: now.remind, notes: was.notes });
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
      const current = await currentMentions(
        db,
        relations,
        rows.flatMap((row) => (row[keys.notes] ? [row[keys.notes] as RichTextDoc] : [])),
      );
      return rows
        .map((row) => routineOf({ id: row.id as string, values: Object.fromEntries(read.map((field) => [field.key, kindPart(field).read(field, row)])) }, timeZone))
        .map((block) => ({ ...block, notes: block.notes && current(block.notes) }))
        .toSorted((a, b) => byText(a.start, b.start) || a.name.localeCompare(b.name) || byText(a.id, b.id));
    });

    app.post(routinePath, async (request) => {
      const body = isRecord(request.body) ? request.body : {};
      const values = accepted(parseRoutineCreate(body.values));
      const { timeZone, today } = zoneAndToday(body.timeZone);
      return journal.record(changeLabel.added(thing, values.name), async (tx) =>
        routineOf(
          await store.create(
            tx,
            stored({ name: values.name, color: values.color, [keys.remind]: values.remind, [keys.notes]: values.notes, ...routineStart(values, today, timeZone), [keys.routine]: true }),
          ),
          timeZone,
        ),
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
            const ended = await store.create(tx, stored(write.ended));
            await tx
              .update(table)
              .set({ [keys.link]: ended.id, updatedAt: sql`now()` } as never)
              .where(inIdOrder(table, and(eq(link, found.id), lt(day, today)) as SQL));
          }
          const block = routineOf(await store.update(tx, found.id, stored(write.live)), timeZone);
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
          const { name, ...shared } = routineOf(found, timeZone);
          if (ending.kind === "delete") {
            const liveParts = await tx
              .select({ id: table.id })
              .from(table)
              .where(and(eq(link, found.id), eq(skipped, false)))
              .orderBy(asc(table.id));
            await detachOwned(tx, liveParts.map(idOf), shared);
            await store.remove(tx, [found.id]);
          } else {
            await store.update(tx, found.id, { [start.key]: ending.start });
            const later = await tx
              .select({ id: table.id })
              .from(table)
              .where(and(eq(link, found.id), gte(day, today)))
              .orderBy(asc(table.id));
            await dropParts(tx, later.map(idOf), shared);
          }
          return changeLabel.deleted(thing, name);
        },
      );
      return { data: null, change };
    });
  };
}
