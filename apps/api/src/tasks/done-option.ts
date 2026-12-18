import {
  type DoneField,
  doneFieldOf,
  doneOptionSync,
  isRepeatingReminder,
  readReminder,
  type Reminder,
  rolledOnDone,
  type Settings,
  taskDayField,
  taskType,
  writesDoneState,
  zonedDay,
} from "@nextrole/shared";
import { asc, inArray } from "drizzle-orm";
import type { PgColumn } from "drizzle-orm/pg-core";
import { columnKeys } from "../calendar/dated.js";
import { inBatches } from "../db/batches.js";
import { kindPart, type Row } from "../entities/kinds.js";
import { type EntityRegistration, registrationOf } from "../entities/registration.js";
import type { SyncDone } from "../entities/store.js";
import type { JournalReader, JournalTx } from "../journal/journal.js";
import { optionNames, type ListsContext } from "../option-lists/parts.js";
import { timeZoneOf } from "../query.js";

export function doneOptionOnWrite(registrations: readonly EntityRegistration[], lists: ListsContext["lists"], settings: (db: JournalReader) => Promise<Settings>, now: () => Date): SyncDone {
  const { table } = registrationOf(registrations, taskType.slug);
  const columns = Object.fromEntries(["id", ...columnKeys(taskDayField)].map((key) => [key, table[key] as PgColumn]));
  const builtIn = new Set<string>(taskType.fields.map((field) => field.key));
  const due = taskDayField.key;

  function roller(tx: JournalTx, field: DoneField, timeZone: string | undefined) {
    let asked: Promise<(rule: Reminder) => ReturnType<typeof rolledOnDone>> | undefined;
    const ask = async () => {
      const zone = timeZoneOf(timeZone);
      const { weekStart } = await settings(tx);
      const today = zonedDay(now(), zone);
      return (rule: Reminder) => rolledOnDone(field, rule, today, zone, weekStart);
    };
    return async (rule: Reminder | null) => {
      if (!rule || !isRepeatingReminder(rule)) return null;
      asked ??= ask();
      return (await asked)(rule);
    };
  }

  return async (tx, values, mode, { resolved, timeZone }) => {
    if (!writesDoneState(values, mode) && Object.keys(values).every((key) => builtIn.has(key))) return null;
    const field = doneFieldOf((await resolved()).fields.flatMap((candidate) => candidate.custom ?? []));
    const sync = field && doneOptionSync(field, values, mode);
    if (!field || !sync || !(await optionNames(tx, lists, field.list, [field.done])).has(field.done)) return null;
    if (!sync.rolls) return sync;
    const rollOf = roller(tx, field, timeZone);
    if (mode === "create" || Object.hasOwn(values, due)) {
      const rolled = await rollOf(readReminder(values[due]));
      return rolled ? { values: { ...sync.values, ...rolled } } : sync;
    }
    return {
      ...sync,
      roll: async (held, ids) => {
        const rows = (await inBatches(ids, 1, (batch) => held.select(columns).from(table).where(inArray(table.id, batch)).orderBy(asc(table.id)).for("no key update"))) as Row[];
        const days = new Map<string, Record<string, unknown>>();
        let shared: Record<string, unknown> | undefined;
        for (const row of rows) {
          const rolled = await rollOf(readReminder(kindPart(taskDayField).read(taskDayField, row)));
          if (!rolled) continue;
          const { [due]: day, ...rest } = rolled;
          shared = rest;
          days.set(row.id as string, { [due]: day });
        }
        return shared ? { values: { ...sync.values, ...shared }, rows: days } : null;
      },
    };
  };
}
