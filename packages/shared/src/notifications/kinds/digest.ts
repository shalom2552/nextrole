import { copy } from "../../copy/index.js";
import { resolveFilterDay } from "../../lists/filters.js";
import { weekdayOf } from "../../days.js";
import { zonedDay, zonedInstant } from "../../zone.js";
import { defineNotificationKind, type Tallied } from "../kind.js";

export interface DigestFacts {
  counts: Readonly<Record<string, number>>;
}

const words = copy.app.notifications.digest;

const countsOf = (others: readonly Tallied[]) => {
  const counts: Record<string, number> = {};
  for (const { tally } of others) counts[tally] = (counts[tally] ?? 0) + 1;
  return counts;
};

export const digestKind = defineNotificationKind({
  slug: "digest",
  setting: { key: "notifyDigest", ...copy.app.settings.notifications.digest, default: true },
  summary: true,
  derive: (_facts, { now, zone, settings }, others) => {
    const today = zonedDay(now, zone);
    const from = zonedInstant(today, settings.digestTime, zone);
    const off = !settings.digestDays.includes(weekdayOf(today));
    const passed = off || Date.parse(from) <= now.getTime();
    return {
      drafts: !off && passed && others.length > 0 ? [{ key: "digest", cause: today, at: from, record: null, facts: { counts: countsOf(others) } }] : [],
      next: passed ? zonedInstant(resolveFilterDay({ days: 1 }, today), "00:00", zone) : from,
    };
  },
  words: ({ facts }: { facts: DigestFacts }) => ({
    title: words.title,
    detail: Object.entries(words.counts)
      .flatMap(([kind, counted]) => (facts.counts[kind] ? [counted(facts.counts[kind])] : []))
      .join(copy.common.separator),
    kind: words.kind,
    dismissed: copy.app.notifications.dismissed,
  }),
  opens: () => ({ to: "/" }),
});
