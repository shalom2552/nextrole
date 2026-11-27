import type { NoticeState, WaitingList, WaitingSubjectType } from "../notifications/facts.js";
import { sharedThreads } from "../notifications/kinds/shared-thread.js";
import { showMax } from "./show.js";

export interface WaitingRow {
  record: { type: WaitingSubjectType; id: string };
  name: string;
  at: string;
  detail: string | null;
}

export interface WaitingCut {
  rows: readonly WaitingRow[];
  total: number;
}

export interface WaitingRows {
  states: Readonly<Record<NoticeState, WaitingCut>>;
  next: string | null;
}

const oldestFirst = (a: WaitingRow, b: WaitingRow) => Date.parse(a.at) - Date.parse(b.at) || a.name.localeCompare(b.name);

function cut(rows: readonly WaitingRow[]): WaitingCut {
  return { rows: rows.toSorted(oldestFirst).slice(0, showMax), total: rows.length };
}

const dueRows = ({ subjects }: WaitingList): WaitingRow[] =>
  subjects.flatMap(({ type, id, name, state, cause, followUp }) => (state === "followUpDue" ? [{ record: { type, id }, name, at: cause.at, detail: followUp?.note ?? null }] : []));

const threadRows = ({ subjects, messages }: WaitingList, state: Exclude<NoticeState, "followUpDue">): WaitingRow[] =>
  sharedThreads(subjects, state).map(({ thread, cause, record, name }) => ({ record, name, at: cause.at, detail: messages[thread] ?? null }));

export function waitingRows(list: WaitingList): WaitingRows {
  return {
    states: { followUpDue: cut(dueRows(list)), waitingOnMe: cut(threadRows(list, "waitingOnMe")), quiet: cut(threadRows(list, "quiet")) },
    next: list.next,
  };
}
