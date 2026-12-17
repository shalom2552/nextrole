import { type BlockAlert, blockAlertsOf, blockType, dayOf, daysAfter, type Repeat, seriesShapeOf } from "@nextrole/shared";
import { and, gt, gte, inArray, isNotNull, isNull, ne, or } from "drizzle-orm";
import type { PgColumn } from "drizzle-orm/pg-core";
import { kindPart, type Row, reminderKeys } from "../entities/kinds.js";
import { type EntityRegistration, registrationOf } from "../entities/registration.js";
import { live } from "../entities/table.js";
import type { JournalReader } from "../journal/journal.js";
import { columnKeys } from "./dated.js";

export type LoadBlockAlerts = (db: JournalReader, now: Date) => Promise<BlockAlert[]>;

const daysBehind = 2;

export function blockAlertLoader(registrations: readonly EntityRegistration[]): LoadBlockAlerts {
  const { table } = registrationOf(registrations, blockType.slug);
  const { keys, start } = seriesShapeOf(blockType);
  const column = (key: string) => table[key] as PgColumn;
  const { repeat, until } = reminderKeys(start);
  const [link, day, remind, end] = [column(keys.link), column(keys.day), column(keys.remind), column("end")];
  const fields = blockType.fields.filter((field) => ["name", start.key, "end", keys.link, keys.day, keys.skipped, keys.remind].includes(field.key));
  const columns = Object.fromEntries([["id", table.id], ...fields.flatMap((field) => columnKeys(field).map((key) => [key, column(key)]))]);
  const toStored = (row: Row) => ({ id: row.id as string, values: Object.fromEntries(fields.map((field) => [field.key, kindPart(field).read(field, row)])) });

  return async (db, now) => {
    const since = daysAfter(dayOf(now, "UTC"), -daysBehind);
    const repeats = and(ne(column(repeat), "never" satisfies Repeat), or(isNull(column(until)), gte(column(until), since)));
    const blocks = (await db
      .select(columns)
      .from(table)
      .where(and(live(table), isNotNull(remind), isNull(link), or(gt(end, now), repeats)))) as Row[];
    if (blocks.length === 0) return [];
    const series = blocks.filter((row) => row[repeat] !== ("never" satisfies Repeat)).map((row) => row.id as string);
    const days =
      series.length === 0
        ? []
        : ((await db
            .select(columns)
            .from(table)
            .where(and(live(table), inArray(link, series), or(gte(day, since), gt(end, now))))) as Row[]);
    return blockAlertsOf([...blocks, ...days].map(toStored));
  };
}
