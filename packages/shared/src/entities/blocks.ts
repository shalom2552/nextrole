import type { DatedItem } from "../calendar/dated.js";
import { changes } from "../copy/changes.js";
import { optionLists } from "../copy/option-lists.js";
import { records } from "../copy/records.js";
import { terms } from "../copy/terms.js";
import { defineEntityType } from "../entity-types.js";
import { leadMax } from "../lead.js";
import { type Reminder, readReminder, reminderOf } from "../fields/reminder.js";

const words = records.blocks;

type Values = Readonly<Record<string, unknown>>;

export interface BlockTimes {
  start: string;
  end: string;
}

export const blockValues = ({ start, end }: BlockTimes, rule: Reminder | null = null): { start: Reminder; end: string } => ({
  start: rule ? reminderOf({ at: start, timed: true }, rule.repeat, rule) : reminderOf({ at: start, timed: true }, "never"),
  end,
});

export const isBlockItem = (item: Pick<DatedItem, "type" | "id">, id?: string) => item.type === blockType.slug && (id === undefined || item.id === id);

export function blockTimes(values: Values): BlockTimes | null {
  const start = readReminder(values.start);
  return start && typeof values.end === "string" ? { start: start.at, end: values.end } : null;
}

export const isDeletedDay = (values: Values) => values.skipped === true;

const length = ({ start, end }: BlockTimes) => Date.parse(end) - Date.parse(start);

function editLabel(written: Values, name: string, before: Values): string | undefined {
  const keys = Object.keys(written);
  if (keys.length === 0 || !keys.every((key) => key === "start" || key === "end")) return undefined;
  const was = blockTimes(before);
  const now = blockTimes({ ...before, ...written });
  if (!was || !now) return undefined;
  if (Date.parse(was.start) === Date.parse(now.start) && Date.parse(was.end) === Date.parse(now.end)) return changes.changed(words.repeat, name);
  return length(was) === length(now) ? changes.moved(terms.block, name) : changes.changed(words.time, name);
}

export const blockType = defineEntityType({
  slug: "blocks",
  labels: terms.block,
  titleField: "name",
  fields: [
    { key: "name", label: words.name, kind: "text" },
    { key: "start", label: words.start, kind: "reminder", role: "start", required: true, calendarNoun: terms.block },
    { key: "end", label: words.end, kind: "date", time: true, role: "end", required: true },
    { key: "color", label: words.color, kind: "singleOption", list: "palette", placeholder: optionLists.colors.none },
    { key: "links", label: records.fields.links, kind: "recordLinks" },
    { key: "notes", label: terms.notes.title, kind: "richText", placeholder: records.fields.notePlaceholder },
    { key: "remind", label: words.remind, kind: "number", whole: true, min: 0, max: leadMax },
    { key: "series", label: words.series, kind: "relation", target: "blocks", several: false, cascade: true, internal: true },
    { key: "seriesDay", label: words.seriesDay, kind: "date", internal: true },
    { key: "skipped", label: words.skipped, kind: "checkbox", internal: true },
    { key: "routine", label: words.routine, kind: "checkbox", internal: true },
    { key: "notesCleared", label: words.notesCleared, kind: "checkbox", internal: true },
  ],
  searchable: ["name"],
  recordPage: { facts: ["start", "end", "color"], hidden: ["remind", "series", "seriesDay", "skipped", "routine", "notesCleared"] },
  capabilities: { taggable: false, linkable: false, inNav: false, savedViews: false },
  series: { link: "series", day: "seriesDay", skipped: "skipped", routine: "routine", remind: "remind", notes: "notes", notesCleared: "notesCleared", whole: ["notes", "links", "remind"] },
  editLabel,
});
