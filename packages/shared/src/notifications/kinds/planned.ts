import { clockSkewMs } from "../../clock.js";
import { formatMonthDay, formatWeekday } from "../../copy/format.js";
import { copy, formatTime } from "../../copy/index.js";
import { localDay } from "../../lists/filters.js";
import { daysSince, defineNotificationKind, type NotificationDraft, opensRecord } from "../kind.js";

export interface PlannedFacts {
  name: string;
  startsAt: string;
  passed: boolean;
}

const words = copy.app.notifications.planned;

const minuteMs = 60_000;

const asksForMs = 7 * 86_400_000;

const plannedFor = (startsAt: string, today: string) => {
  const time = formatTime(startsAt);
  const days = daysSince(startsAt, today);
  if (days === 0) return words.plannedFor.today(time);
  if (days === 1) return words.plannedFor.yesterday(time);
  return words.plannedFor.on(days < 7 ? formatWeekday(startsAt) : formatMonthDay(startsAt), time);
};

export const plannedKind = defineNotificationKind({
  slug: "planned",
  setting: { key: "notifyPlanned", ...copy.app.settings.reminders.planned, default: true },
  derive: ({ planned }, { now, settings }) => {
    const lead = Number(settings.reminderLead) * minuteMs;
    const drafts: NotificationDraft<PlannedFacts>[] = [];
    let next: number | null = null;
    const changesAt = (at: number) => {
      if (next === null || at < next) next = at;
    };
    for (const { id, name, occurredAt, updatedAt } of planned) {
      const start = Date.parse(occurredAt);
      const enters = start - lead;
      const passes = start - clockSkewMs;
      const ends = start + asksForMs;
      const record = { type: "interactions" as const, id };
      if (now.getTime() < passes) {
        const showing = enters <= now.getTime();
        if (showing) drafts.push({ key: `planned:${id}`, cause: occurredAt, at: new Date(enters).toISOString(), record, facts: { name, startsAt: occurredAt, passed: false } });
        changesAt(showing ? passes : enters);
      } else if (now.getTime() < ends && Date.parse(updatedAt) < passes) {
        const at = new Date(passes).toISOString();
        drafts.push({ key: `planned:${id}`, cause: at, at, record, facts: { name, startsAt: occurredAt, passed: true } });
        changesAt(ends);
      }
    }
    return { drafts, next: next === null ? null : new Date(next).toISOString() };
  },
  tally: ({ facts }) => (facts.passed ? "plannedPassed" : "planned"),
  words: ({ facts }: { facts: PlannedFacts }, { today }) => {
    if (facts.passed) return { title: words.happened(facts.name), detail: plannedFor(facts.startsAt, today), kind: words.kind };
    const time = formatTime(facts.startsAt);
    return { title: facts.name, detail: localDay(facts.startsAt) === today ? words.startsAt(time) : words.startsTomorrow(time), kind: words.kind };
  },
  opens: opensRecord,
});
