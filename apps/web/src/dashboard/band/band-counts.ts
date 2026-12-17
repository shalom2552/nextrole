import { type DatedItem, isClosedStage, type Option, type RemindersCut, type StageCounts, whenDay } from "@nextrole/shared";

export type GreetingPart = "morning" | "afternoon" | "evening";

export function greetingPart(hour: number): GreetingPart {
  if (hour < 5 || hour >= 18) return "evening";
  return hour < 12 ? "morning" : "afternoon";
}

export function firstName(fullName: string | null | undefined): string | undefined {
  return fullName?.trim().split(/\s+/)[0] || undefined;
}

export function dueCount({ reminders, total }: RemindersCut, today: string, followUpsDue: number): string {
  const due = reminders.filter((reminder) => whenDay(reminder) <= today).length;
  const more = due > 0 && due === reminders.length && total > reminders.length;
  return `${followUpsDue + due}${more ? "+" : ""}`;
}

export function activeCount(stages: readonly Option[], counts: StageCounts["counts"]): number {
  return stages.reduce((sum, stage) => (isClosedStage(stage) ? sum : sum + (counts[stage.id]?.applications ?? 0)), 0);
}

export function nextToday(items: readonly DatedItem[], today: string, now: number): { item: DatedItem; at: string } | undefined {
  let next: { item: DatedItem; at: string } | undefined;
  for (const item of items) {
    const { at } = item;
    if (item.day !== today || at === null || item.done || Date.parse(at) < now) continue;
    if (next === undefined || Date.parse(at) < Date.parse(next.at)) next = { item, at };
  }
  return next;
}
