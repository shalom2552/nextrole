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
  isPinned,
  type ListContext,
  type ListField,
  type ListState,
  noteText,
  pinnedFirst,
  readDayTime,
  readReminder,
  repeatWords,
} from "@nextrole/shared";
import { useMemo } from "react";
import { dueTone, type WhenTone } from "../components/when-tone";
import { dayTimeText } from "../entities/fields/cells";

const noteSegments = ["all", "notes", "reminders"] as const;

export type NoteSegment = (typeof noteSegments)[number];

export const segmentParam = "show";

export const readSegment = (value: unknown): NoteSegment => (noteSegments.includes(value as NoteSegment) ? (value as NoteSegment) : "all");

const reminderAt = (record: EntityRecord) => Date.parse(readDayTime(record.values.reminder)?.at ?? "");


const newestMade = (a: EntityRecord, b: EntityRecord) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id);

const pinnedNewest = (a: EntityRecord, b: EntityRecord) => pinnedFirst(a.values, b.values) || newestMade(a, b);

export function segmentNotes(records: readonly EntityRecord[], segment: NoteSegment): readonly EntityRecord[] {
  if (segment === "all") return records.toSorted(pinnedNewest);
  if (segment === "notes") return records.filter((record) => !isDated(record.values)).toSorted(pinnedNewest);
  const dated = records.filter((record) => isDated(record.values));
  const open = dated.filter((record) => !isDoneReminder(record.values)).toSorted((a, b) => reminderAt(a) - reminderAt(b));
  return [...open, ...dated.filter((record) => isDoneReminder(record.values))];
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

type ReminderGroup = (typeof reminderGroups)[number];

export type NoteGroup = ReminderGroup | "pinned" | "others";

export type NoteGroups = { group: NoteGroup; notes: EntityRecord[] }[];

function reminderGroup(values: EntityValues, today: string): ReminderGroup {
  if (isDoneReminder(values)) return "done";
  const at = readDayTime(values.reminder)?.at ?? "";
  if (daysSince(at, today) > 0) return "overdue";
  return dayOf(new Date(at)) === today ? "today" : "upcoming";
}

function groupReminders(records: readonly EntityRecord[], today: string): NoteGroups {
  const byGroup = new Map<ReminderGroup, EntityRecord[]>(reminderGroups.map((group) => [group, []]));
  for (const record of records) byGroup.get(reminderGroup(record.values, today))?.push(record);
  return reminderGroups.flatMap((group) => {
    const notes = byGroup.get(group) ?? [];
    return notes.length > 0 ? [{ group, notes }] : [];
  });
}

function groupPinned(records: readonly EntityRecord[]): NoteGroups | null {
  const pinned = records.filter((record) => isPinned(record.values));
  if (pinned.length === 0) return null;
  const others = records.filter((record) => !isPinned(record.values));
  return others.length > 0 ? [{ group: "pinned", notes: pinned }, { group: "others", notes: others }] : [{ group: "pinned", notes: pinned }];
}

export function groupNotes(records: readonly EntityRecord[], segment: NoteSegment, today: string): NoteGroups | null {
  return segment === "reminders" ? groupReminders(records, today) : groupPinned(records);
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

const repeatText = (values: EntityValues) => {
  const reminder = readReminder(values.reminder);
  return reminder && repeatWords(reminder.repeat, reminder.days);
};

export interface ReminderLines {
  first: string;
  second: string | null;
  tone: WhenTone;
}

export function reminderLines(values: EntityValues, today: string, now: Date): ReminderLines | null {
  const reminder = readReminder(values.reminder);
  if (!reminder) return null;
  const first = dayTimeText(reminder, today) ?? "";
  if (isDoneReminder(values)) return { first, second: words.doneMark, tone: "done" };
  const due = Date.parse(reminder.at) <= now.getTime();
  const second = [due && dueWords(reminder.at, today), repeatText(values)].filter(Boolean).join(copy.common.separator);
  return { first, second: second || null, tone: due ? dueTone(reminder.at, today) : "ahead" };
}

export function whenLine(values: EntityValues, today: string, now: Date): WhenLine | null {
  const reminder = readDayTime(values.reminder);
  if (!reminder) return null;
  const repeat = repeatText(values);
  const said = (tone: WhenTone, text: string): WhenLine => ({ tone, text: [text, repeat].filter(Boolean).join(copy.common.separator) });
  if (isDoneReminder(values)) return said("done", words.doneMark);
  const open = openLine(reminder, today, now);
  return said(open.tone, open.text);
}
