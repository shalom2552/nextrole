import type { FollowUp } from "./fields/follow-up.js";
import type { InteractionDirection, WaitingState } from "./fixed-lists.js";
import { isClosedStage, isOpenStage } from "./option-lists/registry.js";
import type { EntitySlug } from "./registry.js";
import { clockSkewMs, currentEntry, type StageHistoryEntry, type StageOption } from "./stage-history.js";

export interface ThreadInteraction {
  id: string;
  occurredAt: string;
  direction: InteractionDirection;
}

export interface ThreadFacts {
  last: ThreadInteraction | null;
  planned: boolean;
}

export interface StageFacts {
  stageId: unknown;
  entries: readonly StageHistoryEntry[];
  stages: readonly StageOption[];
}

export interface ThreadOutlook extends ThreadFacts {
  nextPlanned: string | null;
}

export interface WaitingFacts extends ThreadFacts {
  now: Date;
  quietDays: number;
  followUp: { at: string } | null;
  stage?: StageFacts;
}

const dayMs = 86_400_000;

export const dormantDaysAfterQuiet = 30;

export const happenedBy = (now: Date) => new Date(now.getTime() + clockSkewMs);

export const hasHappened = (at: string, now: Date) => Date.parse(at) <= happenedBy(now).getTime();

function lastTouch({ last, stage }: Pick<WaitingFacts, "last" | "stage">, option: StageOption | undefined) {
  const logged = last && { at: Date.parse(last.occurredAt), direction: last.direction, interaction: last.id };
  const movedAt = stage && !(option && isOpenStage(option)) ? currentEntry(stage.entries)?.enteredAt : undefined;
  const moved = movedAt === undefined ? null : Date.parse(movedAt);
  return moved !== null && (logged === null || moved > logged.at) ? { at: moved, direction: "outgoing", interaction: null } : logged;
}

const dormant = (last: ThreadInteraction | null, now: Date, quietDays: number) =>
  last !== null && now.getTime() - Date.parse(last.occurredAt) >= (quietDays + dormantDaysAfterQuiet) * dayMs;

function touchOf({ now, quietDays, last, stage }: WaitingFacts) {
  const option = stage?.stages.find((candidate) => candidate.id === stage.stageId);
  const counted = stage || !dormant(last, now, quietDays) ? last : null;
  return { option, touch: lastTouch({ last: counted, stage }, option) };
}

export function waitingState(facts: WaitingFacts): WaitingState | null {
  const { now, quietDays, planned, followUp, stage } = facts;
  const { option, touch } = touchOf(facts);
  if (option && isClosedStage(option)) return "closed";
  if (followUp) return Date.parse(followUp.at) <= now.getTime() ? "followUpDue" : "waitingOnThem";
  if (!touch) return stage ? "notStarted" : planned ? "waitingOnThem" : null;
  if (touch.direction === "incoming") return "waitingOnMe";
  return !planned && now.getTime() - touch.at > quietDays * dayMs ? "quiet" : "waitingOnThem";
}

export interface WaitingCause {
  at: string;
  interaction: string | null;
}

export function waitingCause(facts: WaitingFacts, state: WaitingState | null): WaitingCause | null {
  if (state === "followUpDue" && facts.followUp) return { at: facts.followUp.at, interaction: null };
  if (state !== "waitingOnMe" && state !== "quiet") return null;
  const { touch } = touchOf(facts);
  return touch && { at: new Date(touch.at).toISOString(), interaction: touch.interaction };
}

export function waitingNext(facts: WaitingFacts, nextPlanned: string | null): string | null {
  const now = facts.now.getTime();
  const reading = (at: number) => {
    const moved = { ...facts, now: new Date(at) };
    const state = waitingState(moved);
    return JSON.stringify([state, waitingCause(moved, state)]);
  };
  const current = reading(now);
  const { quietDays, last, followUp, stage } = facts;
  const moved = stage && currentEntry(stage.entries)?.enteredAt;
  const touches = [last?.occurredAt, moved].flatMap((at) => (at ? [Date.parse(at)] : []));
  const candidates = [
    ...(followUp ? [Date.parse(followUp.at)] : []),
    ...touches.flatMap((at) => [at + quietDays * dayMs + 1, at + (quietDays + dormantDaysAfterQuiet) * dayMs]),
  ]
    .filter((at) => at > now)
    .toSorted((a, b) => a - b);
  const changed = candidates.find((at) => reading(at) !== current);
  const planned = nextPlanned === null ? undefined : Date.parse(nextPlanned) - clockSkewMs;
  const found = [changed, planned].filter((at): at is number => at !== undefined && at > now);
  return found.length === 0 ? null : new Date(Math.min(...found)).toISOString();
}

export interface ClearedFollowUp {
  type: EntitySlug;
  id: string;
  followUp: FollowUp;
}

export function clearsFollowUp(occurredAt: string, now: Date, latest: string | null): boolean {
  return hasHappened(occurredAt, now) && (latest === null || Date.parse(occurredAt) >= Date.parse(latest));
}
