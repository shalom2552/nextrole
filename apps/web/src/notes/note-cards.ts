import {
  applyListState,
  compactLines,
  copy,
  type DayTime,
  dayOf,
  daysSince,
  dueWords,
  type EntityRecord,
  type EntityValues,
  formatTime,
  isDated,
  isDoneReminder,
  isRepeating,
  type ListContext,
  type ListField,
  type ListState,
  noteText,
  readDayTime,
  type Repeat,
} from "@nextrole/shared";
import { useMemo } from "react";
import { dueTone, type WhenTone } from "../components/when-tone";
import { dayTimeText } from "../entities/fields/cells";

const noteSegments = ["all", "reminders", "done"] as const;

export type NoteSegment = (typeof noteSegments)[number];

export const segmentParam = "show";

export const readSegment = (value: unknown): NoteSegment => (noteSegments.includes(value as NoteSegment) ? (value as NoteSegment) : "all");

const reminderAt = (record: EntityRecord) => Date.parse(readDayTime(record.values.reminder)?.at ?? "");

const doneLast = (records: readonly EntityRecord[]) => [...records.filter((record) => !isDoneReminder(record.values)), ...records.filter((record) => isDoneReminder(record.values))];

const newestMade = (a: EntityRecord, b: EntityRecord) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id);

export function segmentNotes(records: readonly EntityRecord[], segment: NoteSegment): readonly EntityRecord[] {
  if (segment === "all") return records.toSorted(newestMade);
  if (segment === "done") return records.filter((record) => isDoneReminder(record.values));
  return doneLast(records.filter((record) => isDated(record.values)).toSorted((a, b) => reminderAt(a) - reminderAt(b)));
}

interface ListedNotes {
  records: readonly EntityRecord[];
  fields: readonly ListField[];
  context: ListContext;
}

export function useShownNotes(data: ListedNotes | undefined, state: ListState, today: string, segment: NoteSegment): readonly EntityRecord[] | undefined {
  const listed = useMemo(() => data && applyListState(data.records, state, data.fields, data.context, today).records, [data, state, today]);
  return useMemo(() => listed && segmentNotes(listed, segment), [listed, segment]);
}

const reminderGroups = ["overdue", "today", "upcoming", "done"] as const;

export type ReminderGroup = (typeof reminderGroups)[number];

function reminderGroup(values: EntityValues, today: string): ReminderGroup {
  if (isDoneReminder(values)) return "done";
  const at = readDayTime(values.reminder)?.at ?? "";
  if (daysSince(at, today) > 0) return "overdue";
  return dayOf(new Date(at)) === today ? "today" : "upcoming";
}

export function groupReminders(records: readonly EntityRecord[], today: string): { group: ReminderGroup; notes: EntityRecord[] }[] {
  const byGroup = new Map<ReminderGroup, EntityRecord[]>(reminderGroups.map((group) => [group, []]));
  for (const record of records) byGroup.get(reminderGroup(record.values, today))?.push(record);
  return reminderGroups.flatMap((group) => {
    const notes = byGroup.get(group) ?? [];
    return notes.length > 0 ? [{ group, notes }] : [];
  });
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

export type WhenLine = { tone: WhenTone; text: string };

const words = copy.records.notes;

export function openLine(reminder: DayTime, today: string, now: Date): WhenLine {
  const { at, timed } = reminder;
  if (Date.parse(at) > now.getTime()) return { tone: "ahead", text: dayTimeText(reminder, today) ?? "" };
  return { tone: dueTone(at, today), text: timed && daysSince(at, today) === 0 ? copy.app.notifications.followUpDue.dueTodayAt(formatTime(at)) : dueWords(at, today) };
}

export function besideDate(values: EntityValues, today: string, now: Date): WhenLine | null {
  const line = whenLine(values, today, now);
  if (line?.tone !== "ahead") return line;
  return isRepeating(values) ? { tone: "ahead", text: words.repeats(values.repeat as Repeat) } : null;
}

export function whenLine(values: EntityValues, today: string, now: Date): WhenLine | null {
  const reminder = readDayTime(values.reminder);
  if (!reminder) return null;
  const repeat = isRepeating(values) ? words.repeats(values.repeat as Repeat) : null;
  const said = (tone: WhenTone, text: string): WhenLine => ({ tone, text: [text, repeat].filter(Boolean).join(copy.common.separator) });
  if (isDoneReminder(values)) return said("done", words.doneMark);
  const open = openLine(reminder, today, now);
  return said(open.tone, open.text);
}
