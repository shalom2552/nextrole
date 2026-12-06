import { isClosedStage, localDay, type Option, type RemindersCut, type StageCounts } from "@nextrole/shared";

export type GreetingPart = "morning" | "afternoon" | "evening";

export function greetingPart(hour: number): GreetingPart {
  if (hour < 12) return "morning";
  if (hour < 18) return "afternoon";
  return "evening";
}

export function firstName(fullName: string | null | undefined): string | undefined {
  return fullName?.trim().split(/\s+/)[0] || undefined;
}

export function dueCount({ reminders, total }: RemindersCut, today: string, followUpsDue: number): string {
  const due = reminders.filter((reminder) => (localDay(reminder.at) ?? today) <= today).length;
  const more = due > 0 && due === reminders.length && total > reminders.length;
  return `${followUpsDue + due}${more ? "+" : ""}`;
}

export function activeCount(stages: readonly Option[], counts: StageCounts["counts"]): number {
  return stages.reduce((sum, stage) => (isClosedStage(stage) ? sum : sum + (counts[stage.id]?.applications ?? 0)), 0);
}
