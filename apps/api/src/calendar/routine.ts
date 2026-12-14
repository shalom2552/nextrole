import {
  blockType,
  byText,
  changeLabel,
  copy,
  dayOf,
  type EntityRecord,
  isRecord,
  isUuid,
  parseRoutineCreate,
  parseRoutinePatch,
  type RoutineBlock,
  routineBlockPath,
  routineEnd,
  routineOf,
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
  const [link, day, routine, until] = [column(keys.link), column(keys.day), column(keys.routine), column(reminderKeys(start).until)];
  const read = blockType.fields.filter((field) => ["name", "color", start.key, "end"].includes(field.key));
  const columns = Object.fromEntries([["id", table.id], ...read.flatMap((field) => columnKeys(field).map((key) => [key, column(key)]))]);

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
          if (ending.kind === "delete") await store.remove(tx, [found.id]);
          else {
            await store.update(tx, found.id, { [start.key]: ending.start });
            const later = await tx
              .select({ id: table.id })
              .from(table)
              .where(and(eq(link, found.id), gte(day, today)))
              .orderBy(asc(table.id));
            await store.remove(
              tx,
              later.map((row) => row.id as string),
            );
          }
          return changeLabel.deleted(thing, routineOf(found, timeZone).name);
        },
      );
      return { data: null, change };
    });
  };
}
