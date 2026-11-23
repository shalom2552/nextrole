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
  const logged = last && { at: Date.parse(last.occurredAt), direction: last.direction };
  const movedAt = stage && !(option && isOpenStage(option)) ? currentEntry(stage.entries)?.enteredAt : undefined;
  const moved = movedAt === undefined ? null : Date.parse(movedAt);
  return moved !== null && (logged === null || moved > logged.at) ? { at: moved, direction: "outgoing" } : logged;
}

const dormant = (last: ThreadInteraction | null, now: Date, quietDays: number) =>
  last !== null && now.getTime() - Date.parse(last.occurredAt) >= (quietDays + dormantDaysAfterQuiet) * dayMs;

export function waitingState({ now, quietDays, last, planned, followUp, stage }: WaitingFacts): WaitingState | null {
  const option = stage?.stages.find((candidate) => candidate.id === stage.stageId);
  if (option && isClosedStage(option)) return "closed";
  if (followUp) return Date.parse(followUp.at) <= now.getTime() ? "followUpDue" : "waitingOnThem";
  const counted = stage || !dormant(last, now, quietDays) ? last : null;
  const touch = lastTouch({ last: counted, stage }, option);
  if (!touch) return stage ? "notStarted" : planned ? "waitingOnThem" : null;
  if (touch.direction === "incoming") return "waitingOnMe";
  return !planned && now.getTime() - touch.at > quietDays * dayMs ? "quiet" : "waitingOnThem";
}

export interface ClearedFollowUp {
  type: EntitySlug;
  id: string;
  followUp: FollowUp;
}

export function clearsFollowUp(occurredAt: string, now: Date, latest: string | null): boolean {
  return hasHappened(occurredAt, now) && (latest === null || Date.parse(occurredAt) >= Date.parse(latest));
}
