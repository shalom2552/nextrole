import { clockSkewMs } from "../../clock.js";
import { copy, formatTime } from "../../copy/index.js";
import { localDay } from "../../lists/filters.js";
import type { KindSettings } from "../../settings/settings.js";
import { dayWords, defineNotificationKind, type NotificationDraft, opensRecord } from "../kind.js";

export interface PlannedFacts {
  name: string;
  startsAt: string;
  passed: boolean;
}

const words = copy.app.notifications.planned;

export const plannedAsksForMs = 7 * 86_400_000;

export const plannedLeadMs = (settings: Pick<KindSettings, "reminderLead">) => Number(settings.reminderLead) * 60_000;

export const plannedKind = defineNotificationKind({
  slug: "planned",
  setting: { key: "notifyPlanned", ...copy.app.settings.reminders.planned, default: true },
  derive: ({ planned }, { now, settings }) => {
    const lead = plannedLeadMs(settings);
    const drafts: NotificationDraft<PlannedFacts>[] = [];
    let next: number | null = null;
    const changesAt = (at: number) => {
      if (next === null || at < next) next = at;
    };
    for (const { id, name, occurredAt, updatedAt } of planned) {
      const start = Date.parse(occurredAt);
      const enters = start - lead;
      const passes = start - clockSkewMs;
      const ends = start + plannedAsksForMs;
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
    const time = formatTime(facts.startsAt);
    const said = { kind: words.kind, dismissed: words.dismissed(facts.name) };
    if (facts.passed) return { title: words.happened(facts.name), detail: words.plannedFor(dayWords(facts.startsAt, today, words.plannedDay), time), ...said };
    return { title: facts.name, detail: localDay(facts.startsAt) === today ? words.startsAt(time) : words.startsTomorrow(time), ...said };
  },
  opens: opensRecord,
});
