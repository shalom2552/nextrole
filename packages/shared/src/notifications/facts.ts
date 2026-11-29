import type { FollowUp } from "../fields/follow-up.js";
import type { Repeat, WaitingState } from "../fixed-lists.js";
import { type WaitingCause, type WaitingFacts, waitingCause, waitingNext, waitingState, waitingThread } from "../waiting.js";

export type WaitingSubjectType = "contacts" | "applications";

export type NoticeState = Extract<WaitingState, "followUpDue" | "waitingOnMe" | "quiet">;

export interface WaitingInput {
  type: WaitingSubjectType;
  id: string;
  facts: WaitingFacts;
  followUp: FollowUp | null;
  nextPlanned: string | null;
}

export interface WaitingNotice {
  type: WaitingSubjectType;
  id: string;
  state: NoticeState;
  cause: WaitingCause;
  thread: string | null;
  followUp: FollowUp | null;
}

export interface WaitingNotices {
  notices: WaitingNotice[];
  next: string | null;
}

export interface WaitingSubject extends WaitingNotice {
  name: string;
}

export interface PlannedInteraction {
  id: string;
  name: string;
  occurredAt: string;
  updatedAt: string;
}

export interface WaitingList {
  subjects: readonly WaitingSubject[];
  messages: Readonly<Record<string, string>>;
  next: string | null;
}

export interface OpenReminder {
  id: string;
  title: string;
  at: string;
  timed: boolean;
  repeat: Repeat;
  repeatDay: number | null;
  weekdays: readonly number[];
}

export interface NotificationFacts {
  waiting: WaitingList;
  planned: readonly PlannedInteraction[];
  reminders: readonly OpenReminder[];
}

export function waitingNotices(inputs: readonly WaitingInput[]): WaitingNotices {
  const notices: WaitingNotice[] = [];
  let next: string | null = null;
  for (const { type, id, facts, followUp, nextPlanned } of inputs) {
    const state = waitingState(facts);
    const cause = waitingCause(facts, state);
    if (cause) notices.push({ type, id, state: state as NoticeState, cause, thread: waitingThread(facts), followUp });
    const changes = waitingNext(facts, nextPlanned);
    if (changes !== null && (next === null || changes < next)) next = changes;
  }
  return { notices, next };
}

export const messageIds = (notices: readonly WaitingNotice[]) => [...new Set(notices.flatMap(({ cause }) => (cause.interaction ? [cause.interaction] : [])))];

export const subjectName = (type: WaitingSubjectType, record: { title: string; oneLine: string }) => (type === "contacts" ? record.title : record.oneLine);
