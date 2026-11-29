import { compactLines, copy, dueWords, type EntityRecord, type EntityValues, isDated, isDoneReminder, isRepeating, noteText, readDayTime, type Repeat } from "@nextrole/shared";
import { dayTimeText } from "../entities/fields/cells";

const noteSegments = ["all", "reminders", "done"] as const;

export type NoteSegment = (typeof noteSegments)[number];

export const segmentParam = "show";

export const readSegment = (value: unknown): NoteSegment => (noteSegments.includes(value as NoteSegment) ? (value as NoteSegment) : "all");

const reminderAt = (record: EntityRecord) => Date.parse(readDayTime(record.values.reminder)?.at ?? "");

export function segmentNotes(records: readonly EntityRecord[], segment: NoteSegment): readonly EntityRecord[] {
  if (segment === "all") return records;
  if (segment === "done") return records.filter((record) => isDoneReminder(record.values));
  const dated = records.filter((record) => isDated(record.values));
  const open = dated.filter((record) => !isDoneReminder(record.values)).toSorted((a, b) => reminderAt(a) - reminderAt(b));
  return [...open, ...dated.filter((record) => isDoneReminder(record.values))];
}

const previews = new WeakMap<EntityRecord, string>();

export function notePreview(record: EntityRecord): string {
  let preview = previews.get(record);
  if (preview === undefined) {
    preview = compactLines(noteText(record.values.body));
    previews.set(record, preview);
  }
  return preview;
}

export type NoteTone = "due" | "ahead" | "done";

type NoteWhen = { tone: Exclude<NoteTone, "done">; at: string } | { tone: "done" } | null;

function noteWhen(values: EntityValues, now: Date): NoteWhen {
  const reminder = readDayTime(values.reminder);
  if (!reminder) return null;
  if (isDoneReminder(values)) return { tone: "done" };
  return { tone: Date.parse(reminder.at) <= now.getTime() ? "due" : "ahead", at: reminder.at };
}

export type WhenLine = { tone: NoteTone; text: string };

const words = copy.records.notes;

export function whenLine(values: EntityValues, today: string, now: Date): WhenLine | null {
  const when = noteWhen(values, now);
  if (!when) return null;
  const said = when.tone === "done" ? words.doneMark : when.tone === "due" ? dueWords(when.at, today) : dayTimeText(values.reminder, today);
  const repeat = isRepeating(values) ? words.repeats(copy.optionLists.fixed.repeats[values.repeat as Repeat]) : null;
  return { tone: when.tone, text: [said, repeat].filter(Boolean).join(copy.common.separator) };
}
