import { type EntityRecord, taskDayField, taskTick, taskType } from "@nextrole/shared";
import { asc, inArray, sql } from "drizzle-orm";
import type { PgColumn } from "drizzle-orm/pg-core";
import { columnKeys } from "../calendar/dated.js";
import { inBatches, rowParameters } from "../db/batches.js";
import { inIdOrder } from "../db/lock-order.js";
import { kindPart, type Row } from "../entities/kinds.js";
import { type EntityRegistration, registrationOf } from "../entities/registration.js";
import type { BeforeWrite } from "../entities/store.js";
import { taskTicks } from "./table.js";

export function taskTicksOnWrite(registrations: readonly EntityRegistration[], now: () => Date): BeforeWrite {
  const { table } = registrationOf(registrations, taskType.slug);
  const columns = Object.fromEntries(["id", "state", ...columnKeys(taskDayField)].map((key) => [key, table[key] as PgColumn]));

  return async (tx, ids, values, rolled) => {
    if (values.state === undefined && !rolled?.size) return undefined;
    const written = (id: string) => rolled?.get(id) ?? values;
    const rows = (await inBatches(ids, 1, (batch) => tx.select(columns).from(table).where(inArray(table.id, batch)).orderBy(asc(table.id)).for("no key update"))) as Row[];
    const before = new Map(rows.map((row) => [row.id, { state: row.state, day: kindPart(taskDayField).read(taskDayField, row) }]));

    return async (records: readonly EntityRecord[]) => {
      const ticked = (tick: ReturnType<typeof taskTick>) => records.filter(({ id }) => taskTick(before.get(id) ?? null, written(id)) === tick).map(({ id }) => id);
      const at = now();
      await inBatches(
        ticked("done").map((taskId) => ({ taskId, createdAt: at })),
        rowParameters(taskTicks),
        async (batch) => {
          await tx.insert(taskTicks).values(batch);
        },
      );
      await inBatches(ticked("open"), 1, async (batch) => {
        const newest = tx
          .selectDistinctOn([taskTicks.taskId], { id: taskTicks.id })
          .from(taskTicks)
          .where(inArray(taskTicks.taskId, batch))
          .orderBy(taskTicks.taskId, sql`${taskTicks.createdAt} DESC`, sql`${taskTicks.id} DESC`);
        await tx.delete(taskTicks).where(inIdOrder(taskTicks, inArray(taskTicks.id, newest), "update"));
      });
    };
  };
}
