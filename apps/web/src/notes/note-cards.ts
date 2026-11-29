import { docText, type EntityRecord, isDated, isDoneReminder, readDayTime } from "@nextrole/shared";

export const noteSegments = ["all", "reminders", "done"] as const;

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
    preview = docText(record.values.body, "@")
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean)
      .join("\n");
    previews.set(record, preview);
  }
  return preview;
}

export type NoteWhen = { tone: "due" | "ahead"; at: string } | { tone: "done" } | null;

export function noteWhen(record: EntityRecord, now: Date): NoteWhen {
  const reminder = readDayTime(record.values.reminder);
  if (!reminder) return null;
  if (isDoneReminder(record.values)) return { tone: "done" };
  return { tone: Date.parse(reminder.at) <= now.getTime() ? "due" : "ahead", at: reminder.at };
}
