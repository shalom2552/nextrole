import type { BlockAlert } from "../calendar/block-alerts.js";
import type { FollowUp } from "../fields/follow-up.js";
import type { Reminder } from "../fields/reminder.js";
import type { WaitingState } from "../fixed-lists.js";
import type { EntitySlug } from "../registry.js";
import { type WaitingCause, type WaitingFacts, waitingCause, waitingNext, waitingState, waitingThread } from "../waiting.js";

export type WaitingSubjectType = "contacts" | "applications";

export interface WaitingInput {
  type: WaitingSubjectType;
  id: string;
  facts: WaitingFacts;
  followUp: FollowUp | null;
  nextPlanned: string | null;
}

interface WaitingNotice {
  type: WaitingSubjectType;
  id: string;
  state: WaitingState;
  cause: WaitingCause;
  thread: string | null;
  followUp: FollowUp | null;
}

interface WaitingNotices {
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

export interface OpenReminder extends Reminder {
  type: EntitySlug;
  id: string;
  title: string;
}

export interface NotificationFacts {
  waiting: WaitingList;
  planned: readonly PlannedInteraction[];
  reminders: readonly OpenReminder[];
  blocks: readonly BlockAlert[];
}

export function waitingNotices(inputs: readonly WaitingInput[]): WaitingNotices {
  const notices: WaitingNotice[] = [];
  let next: string | null = null;
  for (const { type, id, facts, followUp, nextPlanned } of inputs) {
    const state = waitingState(facts);
    const cause = waitingCause(facts, state);
    if (state && cause) notices.push({ type, id, state, cause, thread: waitingThread(facts), followUp });
    const changes = waitingNext(facts, nextPlanned);
    if (changes !== null && (next === null || changes < next)) next = changes;
  }
  return { notices, next };
}

export const messageIds = (notices: readonly WaitingNotice[]) => [...new Set(notices.flatMap(({ cause }) => (cause.interaction ? [cause.interaction] : [])))];

export const subjectName = (type: WaitingSubjectType, record: { title: string; oneLine: string }) => (type === "contacts" ? record.title : record.oneLine);
