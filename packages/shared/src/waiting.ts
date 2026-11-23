import type { FollowUp } from "./fields/follow-up.js";
import type { InteractionDirection, StageCategory, WaitingState } from "./fixed-lists.js";
import { isOpenStage } from "./option-lists/registry.js";
import type { EntitySlug } from "./registry.js";
import { currentEntry, type StageHistoryEntry, type StageOption } from "./stage-history.js";

export interface ThreadInteraction {
  id: string;
  occurredAt: string;
  direction: InteractionDirection;
}

export interface WaitingFacts {
  now: Date;
  quietDays: number;
  interactions: readonly ThreadInteraction[];
  followUp: { at: string } | null;
  stageHistory?: { entries: readonly StageHistoryEntry[]; stages: readonly StageOption[] };
}

interface Touch {
  at: number;
  direction: InteractionDirection;
}

const dayMs = 86_400_000;

const closedCategories: ReadonlySet<unknown> = new Set<StageCategory>(["won", "lost"]);

const newestFirst = (a: ThreadInteraction, b: ThreadInteraction) =>
  Date.parse(b.occurredAt) - Date.parse(a.occurredAt) || (a.id < b.id ? 1 : a.id > b.id ? -1 : 0);

function lastInteraction(interactions: readonly ThreadInteraction[], now: Date): Touch | null {
  const last = interactions.filter((interaction) => Date.parse(interaction.occurredAt) <= now.getTime()).toSorted(newestFirst)[0];
  return last ? { at: Date.parse(last.occurredAt), direction: last.direction } : null;
}

export function waitingState({ now, quietDays, interactions, followUp, stageHistory }: WaitingFacts): WaitingState | null {
  const current = stageHistory && currentEntry(stageHistory.entries);
  const stage = current && stageHistory.stages.find((option) => option.id === current.stageId);
  if (stage && closedCategories.has(stage.extras.category)) return "closed";
  if (followUp) return Date.parse(followUp.at) <= now.getTime() ? "followUpDue" : "waitingOnThem";
  const logged = lastInteraction(interactions, now);
  const moved = current && !(stage && isOpenStage(stage)) ? Date.parse(current.enteredAt) : null;
  const last = moved !== null && (logged === null || moved > logged.at) ? { at: moved, direction: "outgoing" } : logged;
  if (!last) return stageHistory ? "notStarted" : null;
  if (last.direction === "incoming") return "waitingOnMe";
  return now.getTime() - last.at > quietDays * dayMs ? "quiet" : "waitingOnThem";
}

export interface ClearedFollowUp {
  type: EntitySlug;
  id: string;
  followUp: FollowUp;
}

export function clearsFollowUp(occurredAt: string, now: Date, latest: string | null): boolean {
  const at = Date.parse(occurredAt);
  return at <= now.getTime() && (latest === null || at >= Date.parse(latest));
}
