import { clockSkewMs } from "../../clock.js";
import { copy, formatTime } from "../../copy/index.js";
import { localDay } from "../../lists/filters.js";
import { defineNotificationKind, type NotificationDraft, opensRecord } from "../kind.js";

export interface PlannedFacts {
  name: string;
  startsAt: string;
}

const words = copy.app.notifications.planned;

const minuteMs = 60_000;

export const plannedKind = defineNotificationKind({
  slug: "planned",
  setting: { key: "notifyPlanned", ...copy.app.settings.reminders.planned, default: true },
  derive: ({ planned }, { now, settings }) => {
    const lead = Number(settings.reminderLead) * minuteMs;
    const drafts: NotificationDraft<PlannedFacts>[] = [];
    let next: number | null = null;
    for (const { id, name, occurredAt } of planned) {
      const start = Date.parse(occurredAt);
      const enters = start - lead;
      const leaves = start - clockSkewMs;
      if (leaves <= now.getTime()) continue;
      const showing = enters <= now.getTime();
      if (showing) drafts.push({ key: `planned:${id}`, cause: occurredAt, at: new Date(enters).toISOString(), record: { type: "interactions", id }, facts: { name, startsAt: occurredAt } });
      const changes = showing ? leaves : enters;
      if (next === null || changes < next) next = changes;
    }
    return { drafts, next: next === null ? null : new Date(next).toISOString() };
  },
  words: ({ facts }: { facts: PlannedFacts }, { today }) => {
    const time = formatTime(facts.startsAt);
    return { title: facts.name, detail: localDay(facts.startsAt) === today ? words.startsAt(time) : words.startsTomorrow(time), kind: words.kind };
  },
  opens: opensRecord,
});
