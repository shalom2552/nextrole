import { blockTimes, blockType, isDeletedDay } from "../entities/blocks.js";
import type { BlockTimes } from "../entities/blocks.js";
import { type Reminder, readReminder } from "../fields/reminder.js";
import { seriesShapeOf } from "./occurrences.js";

interface AlertDay extends BlockTimes {
  day: string;
  name: string;
  deleted: boolean;
}

export interface BlockAlert {
  id: string;
  name: string;
  remind: number;
  rule: Reminder;
  end: string;
  days: readonly AlertDay[];
}

interface Stored {
  id: string;
  values: Readonly<Record<string, unknown>>;
}

const { keys, start } = seriesShapeOf(blockType);

export function blockAlertsOf(records: readonly Stored[]): BlockAlert[] {
  const days = new Map<string, AlertDay[]>();
  for (const { values } of records) {
    const [series, day, times] = [values[keys.link], values[keys.day], blockTimes(values)];
    if (typeof series !== "string" || typeof day !== "string" || !times) continue;
    days.set(series, [...(days.get(series) ?? []), { day, name: String(values.name ?? ""), deleted: isDeletedDay(values), ...times }]);
  }
  return records.flatMap(({ id, values }) => {
    const [remind, rule, times] = [values[keys.remind], readReminder(values[start.key]), blockTimes(values)];
    if (typeof remind !== "number" || typeof values[keys.link] === "string" || !rule || !times) return [];
    return [{ id, name: String(values.name ?? ""), remind, rule, end: times.end, days: days.get(id) ?? [] }];
  });
}
