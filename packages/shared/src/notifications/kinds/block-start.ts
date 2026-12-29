import type { BlockAlert } from "../../calendar/block-alerts.js";
import { copy, formatTime } from "../../copy/index.js";
import type { WeekStart } from "../../days.js";
import { occurrencesFrom } from "../../fields/repeat.js";
import { minuteMs, zonedDay } from "../../zone.js";
import { defineNotificationKind, type NotificationDraft } from "../kind.js";
import { dayUnlessToday, startsWords } from "./planned.js";

export interface BlockStartFacts {
  name: string;
  startsAt: string;
  started: boolean;
  day: string;
  on: string | null;
}

interface Start {
  name: string;
  start: number;
  end: number;
  on: string | null;
}

const words = copy.app.notifications.blockStart;

const changedDays = ({ days }: BlockAlert): Start[] => days.filter(({ deleted }) => !deleted).map(({ day, name, start, end }) => ({ name, start: Date.parse(start), end: Date.parse(end), on: day }));

function* plannedDays({ name, rule, end, days }: BlockAlert, now: number, zone: string, weekStart: WeekStart): Generator<Start> {
  const length = Date.parse(end) - Date.parse(rule.at);
  const changed = new Set(days.map(({ day }) => day));
  for (const { day, at } of occurrencesFrom(rule, zonedDay(new Date(now - length), zone), zone, weekStart)) {
    if (!changed.has(day)) yield { name, start: Date.parse(at), end: Date.parse(at) + length, on: rule.repeat === "never" ? null : day };
  }
}

export const blockStartKind = defineNotificationKind({
  slug: "blockStart",
  setting: { key: "notifyBlockStart", ...copy.app.settings.notifications.blockStart, default: true },
  derive: ({ blocks }, { now: at, zone, settings }) => {
    const now = at.getTime();
    const drafts: NotificationDraft<BlockStartFacts>[] = [];
    const changes: number[] = [];
    for (const block of blocks) {
      const lead = block.remind * minuteMs;
      const rings = ({ start }: Start) => start - lead;
      const days = changedDays(block);
      for (const day of plannedDays(block, now, zone, settings.weekStart)) {
        days.push(day);
        if (rings(day) > now) break;
      }
      changes.push(...days.map(rings).filter((ring) => ring > now));
      const shown = days.filter((day) => rings(day) <= now && day.end > now).toSorted((a, b) => b.start - a.start)[0];
      if (!shown) continue;
      const started = shown.start <= now;
      const startsAt = new Date(shown.start).toISOString();
      changes.push(started ? shown.end : shown.start);
      drafts.push({
        key: `blockStart:${block.id}`,
        cause: startsAt,
        at: new Date(shown.start - lead).toISOString(),
        record: { type: "blocks", id: block.id },
        facts: { name: shown.name, startsAt, started, day: zonedDay(new Date(shown.start), zone), on: shown.on },
      });
    }
    return { drafts, next: changes.length > 0 ? new Date(Math.min(...changes)).toISOString() : null };
  },
  words: ({ facts: { name, startsAt, started } }: { facts: BlockStartFacts }, { today }) => ({
    title: name,
    detail: started ? words.startedAt(formatTime(startsAt), dayUnlessToday(startsAt, today)) : startsWords(startsAt, today),
    kind: words.kind,
    dismissed: copy.app.notifications.dismissed,
  }),
  opens: ({ record, facts: { day, on } }) => (record ? { to: "/calendar", search: { day, block: record.id, ...(on !== null && { on }) } } : null),
});
