import { isStoredField } from "../entity-types.js";
import type { ResolvedEntityType, ResolvedField } from "../fields/custom-fields.js";
import { type Reminder, readReminder, reminderOf } from "../fields/reminder.js";
import { datesBetween, daysAfter } from "../fields/repeat.js";
import { isCalendarDay } from "../fields/values.js";
import { dayNumber } from "../lists/filters.js";
import type { EntitySlug } from "../registry.js";
import { zonedDay, zonedInstant } from "../zone.js";

export const datedPath = "/api/dated";

export const datedMaxDays = 42;

export const monthPerDay = 3;

const weekDays = 7;

export interface DatedRange {
  from: string;
  to: string;
  timeZone: string;
}

export interface DatedItem {
  type: EntitySlug;
  id: string;
  title: string;
  field: string;
  day: string;
  at: string | null;
  end: string | null;
}

export type UnnamedDatedItem = Omit<DatedItem, "title">;

export interface DatedAnswer {
  items: DatedItem[];
  more: Record<string, number>;
}

export const datedDays = ({ from, to }: Pick<DatedRange, "from" | "to">) => dayNumber(to) - dayNumber(from) + 1;

export const datedQuery = (range: DatedRange) => `${datedPath}?${new URLSearchParams({ ...range })}`;

export function datedFieldsOf(type: ResolvedEntityType): ResolvedField[] {
  return type.fields.filter((field) =>
    field.custom === null ? isStoredField(field) && (field.role === "start" || field.role === "due") : field.kind === "date" && field.custom.showOnCalendar,
  );
}

export function datedEndOf(type: ResolvedEntityType): ResolvedField | undefined {
  return type.fields.find((field) => field.custom === null && isStoredField(field) && field.role === "end");
}

export function datedBounds({ from, to, timeZone }: DatedRange): { start: string; end: string } {
  return { start: zonedInstant(from, "00:00", timeZone), end: zonedInstant(daysAfter(to, 1), "00:00", timeZone) };
}

function dateWhen(value: unknown, timeZone: string): Reminder | null {
  if (typeof value !== "string") return null;
  const day = value.slice(0, 10);
  if (!isCalendarDay(day)) return null;
  if (value === day) return reminderOf({ at: zonedInstant(day, "00:00", timeZone), timed: false }, "never");
  const at = Date.parse(value);
  return value[10] === "T" && !Number.isNaN(at) ? reminderOf({ at: new Date(at).toISOString(), timed: true }, "never") : null;
}

function whenOf(field: ResolvedField, value: unknown, timeZone: string): Reminder | null {
  if (field.kind === "date") return dateWhen(value, timeZone);
  const reminder = readReminder(value);
  return reminder && !Number.isNaN(Date.parse(reminder.at)) ? reminder : null;
}

const datesIn = (when: Reminder, { from, to, timeZone }: DatedRange) => (when.repeat === "never" ? [when.at] : datesBetween(when, from, to, timeZone));

export function datedItemsOf(type: ResolvedEntityType, record: { id: string; values: Readonly<Record<string, unknown>> }, range: DatedRange): UnnamedDatedItem[] {
  const endField = datedEndOf(type);
  const ends = endField && whenOf(endField, record.values[endField.key], range.timeZone);
  return datedFieldsOf(type).flatMap((field) => {
    const when = whenOf(field, record.values[field.key], range.timeZone);
    if (when === null) return [];
    const length = ends && field.role === "start" ? Date.parse(ends.at) - Date.parse(when.at) : null;
    return datesIn(when, range).flatMap((at) => {
      const day = zonedDay(new Date(at), range.timeZone);
      if (day < range.from || day > range.to) return [];
      const end = length === null ? null : new Date(Date.parse(at) + length).toISOString();
      return [{ type: type.slug as EntitySlug, id: record.id, field: field.key, day, at: when.timed ? at : null, end }];
    });
  });
}

const byText = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

export function datedOrder(a: UnnamedDatedItem, b: UnnamedDatedItem): number {
  return (
    byText(a.day, b.day) ||
    Number(a.at !== null) - Number(b.at !== null) ||
    Date.parse(a.at ?? "") - Date.parse(b.at ?? "") ||
    byText(a.type, b.type) ||
    byText(a.field, b.field) ||
    byText(a.id, b.id)
  );
}

export function cutPerDay<Item extends UnnamedDatedItem>(items: readonly Item[], range: DatedRange): { items: Item[]; more: DatedAnswer["more"] } {
  const sorted = items.toSorted(datedOrder);
  if (datedDays(range) <= weekDays) return { items: sorted, more: {} };
  const kept: Item[] = [];
  const more: Record<string, number> = {};
  let day = "";
  let count = 0;
  for (const item of sorted) {
    if (item.day !== day) {
      day = item.day;
      count = 0;
    }
    count += 1;
    if (count <= monthPerDay) kept.push(item);
    else more[day] = count - monthPerDay;
  }
  return { items: kept, more };
}
