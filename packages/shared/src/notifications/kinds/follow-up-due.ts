import { copy } from "../../copy/index.js";
import { dueAt } from "../../fields/day-time.js";
import { daysSince } from "../../lists/filters.js";
import { defineNotificationKind, opensRecord } from "../kind.js";

export interface FollowUpDueFacts {
  name: string;
  note: string | null;
  timed: boolean;
}

const words = copy.app.notifications.followUpDue;

export function dueWords(at: string, today: string): string {
  const days = daysSince(at, today);
  return days === 0 ? words.dueToday : words.overdue(days);
}

export const followUpDueKind = defineNotificationKind({
  slug: "followUpDue",
  setting: { key: "notifyFollowUpDue", ...copy.app.settings.notifications.followUpDue, default: true },
  derive: ({ waiting }, { zone }) => ({
    drafts: waiting.subjects.flatMap(({ type, id, state, cause, name, followUp }) =>
      state === "followUpDue"
        ? [
            {
              key: `followUpDue:${type}:${id}`,
              cause: cause.at,
              at: followUp ? dueAt(followUp, zone) : cause.at,
              record: { type, id },
              facts: { name, note: followUp?.note ?? null, timed: followUp?.timed ?? false },
            },
          ]
        : [],
    ),
    next: waiting.next,
  }),
  words: ({ at, facts }: { at: string; facts: FollowUpDueFacts }, { today }) => {
    const due = dueWords(at, today);
    return {
      title: words.title(facts.name),
      detail: facts.note ? `${due}${copy.common.separator}${facts.note}` : due,
      kind: words.kind,
      dismissed: copy.app.notifications.dismissed,
    };
  },
  dayOnly: ({ facts }) => !facts.timed,
  opens: opensRecord,
});
