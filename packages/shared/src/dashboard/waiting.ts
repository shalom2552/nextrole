import { whenText } from "../fields/day-time.js";
import type { FollowUp } from "../fields/follow-up.js";
import type { NoticeState, WaitingList, WaitingSubjectType } from "../notifications/facts.js";
import { sharedThreads } from "../notifications/kinds/shared-thread.js";
import type { RecordRef } from "../registry.js";
import { showMax } from "./show.js";

export interface WaitingRow {
  record: RecordRef<WaitingSubjectType>;
  records: readonly RecordRef<WaitingSubjectType>[];
  name: string;
  at: string;
  detail: string | null;
  followUp: FollowUp | null;
}

interface DueRow extends WaitingRow {
  followUp: FollowUp;
}

export interface WaitingCut<Row extends WaitingRow = WaitingRow> {
  rows: readonly Row[];
  total: number;
}

export interface WaitingRows {
  states: Readonly<{ followUpDue: WaitingCut<DueRow> } & Record<Exclude<NoticeState, "followUpDue">, WaitingCut>>;
  next: string | null;
}

const oldestFirst = (a: WaitingRow, b: WaitingRow) => Date.parse(a.at) - Date.parse(b.at) || a.name.localeCompare(b.name);

function cut<Row extends WaitingRow>(rows: readonly Row[]): WaitingCut<Row> {
  return { rows: rows.toSorted(oldestFirst).slice(0, showMax), total: rows.length };
}

const dueRows = ({ subjects }: WaitingList): DueRow[] =>
  sharedThreads(subjects, "followUpDue").flatMap(({ record, records, name, followUp }) =>
    followUp ? [{ record, records, name, at: whenText(followUp), detail: followUp.note, followUp }] : [],
  );

const threadRows = ({ subjects, messages }: WaitingList, state: Exclude<NoticeState, "followUpDue">): WaitingRow[] =>
  sharedThreads(subjects, state).map(({ thread, cause, record, records, name }) => ({ record, records, name, at: cause.at, detail: messages[thread] ?? null, followUp: null }));

export function waitingRows(list: WaitingList): WaitingRows {
  return {
    states: { followUpDue: cut(dueRows(list)), waitingOnMe: cut(threadRows(list, "waitingOnMe")), quiet: cut(threadRows(list, "quiet")) },
    next: list.next,
  };
}
