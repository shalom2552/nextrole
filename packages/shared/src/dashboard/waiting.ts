import type { FollowUp } from "../fields/follow-up.js";
import type { NoticeState, WaitingList, WaitingSubjectType } from "../notifications/facts.js";
import { sharedThreads } from "../notifications/kinds/shared-thread.js";
import { showMax } from "./show.js";

export interface WaitingRecord {
  type: WaitingSubjectType;
  id: string;
}

export interface WaitingRow {
  record: WaitingRecord;
  records: readonly WaitingRecord[];
  name: string;
  at: string;
  detail: string | null;
}

export interface DueRow extends WaitingRow {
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
  subjects.flatMap(({ type, id, name, state, cause, followUp }) =>
    state === "followUpDue" && followUp ? [{ record: { type, id }, records: [{ type, id }], name, at: cause.at, detail: followUp.note, followUp }] : [],
  );

const threadRows = ({ subjects, messages }: WaitingList, state: Exclude<NoticeState, "followUpDue">): WaitingRow[] =>
  sharedThreads(subjects, state).map(({ thread, cause, record, records, name }) => ({ record, records, name, at: cause.at, detail: messages[thread] ?? null }));

export function waitingRows(list: WaitingList): WaitingRows {
  return {
    states: { followUpDue: cut(dueRows(list)), waitingOnMe: cut(threadRows(list, "waitingOnMe")), quiet: cut(threadRows(list, "quiet")) },
    next: list.next,
  };
}
