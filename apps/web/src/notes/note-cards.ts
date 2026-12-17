import {
  applyListState,
  copy,
  type DayTime,
  daysSince,
  dayTimeAt,
  dueGroup,
  type DueGroup,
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
  notePreviewOf,
  pinnedFirst,
  readDayTime,
  readReminder,
  reminderOrder,
  repeatWords,
  whenDay,
  whenText,
} from "@nextrole/shared";
import { useMemo } from "react";
import { dueTone, type WhenTone } from "../components/when-tone";
import { dayTimeText } from "../entities/fields/cells";

export const noteSegments = ["all", "notes", "reminders"] as const;

export type NoteSegment = (typeof noteSegments)[number];

export const segmentParam = "show";

export const readSegment = (value: unknown): NoteSegment => (noteSegments.includes(value as NoteSegment) ? (value as NoteSegment) : "all");

type NoteFace = { id: string; title: string; values: EntityValues; made: string };

const reminderKey = ({ id, values, made }: NoteFace) => ({ id, made, ...(readDayTime(values.reminder) ?? { at: "", timed: false }) });

const toDo = reminderOrder();

export function splitNotes<T>(items: readonly T[], face: (item: T) => NoteFace): { notes: T[]; reminders: T[] } {
  const notes: T[] = [];
  const open: T[] = [];
  const done: T[] = [];
  for (const item of items) {
    const { values } = face(item);
    if (!isDated(values)) notes.push(item);
    else if (isDoneReminder(values)) done.push(item);
    else open.push(item);
  }
  open.sort((a, b) => toDo(reminderKey(face(a)), reminderKey(face(b))));
  return { notes, reminders: [...open, ...done] };
}

const recordFace = (record: EntityRecord): NoteFace => ({ id: record.id, title: String(record.values.title ?? ""), values: record.values, made: record.createdAt });

const newestMade = (a: EntityRecord, b: EntityRecord) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id);

const pinnedNewest = (a: EntityRecord, b: EntityRecord) => pinnedFirst(a.values, b.values) || newestMade(a, b);

export function segmentNotes(records: readonly EntityRecord[], segment: NoteSegment): readonly EntityRecord[] {
  if (segment === "all") return records.toSorted(pinnedNewest);
  const split = splitNotes(records, recordFace);
  return segment === "notes" ? split.notes.toSorted(pinnedNewest) : split.reminders;
}

export interface ListedNotes {
  records: readonly EntityRecord[];
  fields: readonly ListField[];
  context: ListContext;
}

export function useShownNotes(data: ListedNotes | undefined, state: ListState, today: string, segment: NoteSegment): readonly EntityRecord[] | undefined {
  const listed = useMemo(() => data && applyListState(data.records, state, data.fields, data.context, today).records, [data, state, today]);
  return useMemo(() => listed && segmentNotes(listed, segment), [listed, segment]);
}

const reminderGroups = ["overdue", "today", "upcoming", "done"] as const satisfies readonly DueGroup[];

type ReminderGroup = (typeof reminderGroups)[number];

export type NoteGroup = ReminderGroup | "pinned" | "others";

export type NoteGroups = { group: NoteGroup; notes: EntityRecord[] }[];

function reminderGroup(values: EntityValues, today: string): ReminderGroup {
  const group = dueGroup(dayTimeAt(values.reminder), isDoneReminder(values), today);
  return group === "none" ? "upcoming" : group;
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
  return others.length > 0
    ? [
        { group: "pinned", notes: pinned },
        { group: "others", notes: others },
      ]
    : [{ group: "pinned", notes: pinned }];
}

export function groupNotes(records: readonly EntityRecord[], segment: NoteSegment, today: string): NoteGroups | null {
  return segment === "reminders" ? groupReminders(records, today) : groupPinned(records);
}

const previews = new WeakMap<EntityRecord, string>();

export function notePreview(record: EntityRecord): string {
  let preview = previews.get(record);
  if (preview === undefined) {
    preview = notePreviewOf(record.values.body);
    previews.set(record, preview);
  }
  return preview;
}

export type WhenLine = { tone: WhenTone; text: string };

const isAhead = (when: DayTime, today: string, now: Date) => (when.timed ? Date.parse(when.at) > now.getTime() : whenDay(when) > today);

const words = copy.records.notes;

export function openLine(reminder: DayTime, today: string, now: Date): WhenLine {
  const { at, timed } = reminder;
  const day = whenText(reminder);
  if (isAhead(reminder, today, now)) return { tone: "ahead", text: dayTimeText(reminder, today) ?? "" };
  return { tone: dueTone(day, today), text: timed && daysSince(at, today) === 0 ? copy.app.notifications.followUpDue.dueTodayAt(formatTime(at)) : dueWords(day, today) };
}

const repeatText = (values: EntityValues) => {
  const reminder = readReminder(values.reminder);
  return reminder && repeatWords(reminder, whenDay(reminder));
};

export function reminderState(value: unknown, done: boolean, today: string, now: Date, keepsDay = false): WhenLine | null {
  const reminder = readReminder(value);
  if (!reminder) return null;
  if (done) return { tone: "done", text: (keepsDay && dayTimeText(reminder, today)) || words.doneMark };
  if (isAhead(reminder, today, now)) return null;
  const day = whenText(reminder);
  return { tone: dueTone(day, today), text: dueWords(day, today) };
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
