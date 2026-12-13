import { copy } from "../../copy/index.js";
import { dueAt } from "../../fields/day-time.js";
import type { Reminder } from "../../fields/reminder.js";
import { repeatWords } from "../../fields/repeat-words.js";
import { entityTypeOf } from "../../registry.js";
import { zonedDay } from "../../zone.js";
import { defineNotificationKind, type NotificationDraft, opensRecord } from "../kind.js";
import { dueWords } from "./follow-up-due.js";

export interface ReminderDueFacts extends Omit<Reminder, "at" | "until"> {
  title: string;
}

const ringingNoun = (slug: string | undefined) => entityTypeOf(slug)?.fields.find((field) => field.kind === "reminder" && field.rings !== undefined)?.calendarNoun ?? copy.terms.reminder;

export const reminderDueKind = defineNotificationKind({
  slug: "reminderDue",
  setting: { key: "notifyReminderDue", ...copy.app.settings.notifications.reminderDue, default: true },
  derive: ({ reminders }, { now, zone }) => {
    const drafts: NotificationDraft<ReminderDueFacts>[] = [];
    let next: string | null = null;
    const today = zonedDay(now, zone);
    for (const { type, id, title, at: cause, timed, repeat, days, anchor, until, every } of reminders) {
      if (until !== undefined && until < today) continue;
      const at = dueAt({ at: cause, timed }, zone);
      if (Date.parse(at) <= now.getTime())
        drafts.push({ key: `reminderDue:${id}`, cause, at, record: { type, id }, facts: { title, timed, repeat, days, anchor, ...(every !== undefined && { every }) } });
      else if (next === null || Date.parse(at) < Date.parse(next)) next = at;
    }
    return { drafts, next };
  },
  words: ({ at, facts, record }: NotificationDraft<ReminderDueFacts>, { today }) => ({
    title: facts.title,
    detail: [dueWords(at, today), repeatWords(facts)].filter(Boolean).join(copy.common.separator),
    kind: ringingNoun(record?.type).title.one,
    dismissed: copy.app.notifications.dismissed,
  }),
  dayOnly: ({ facts }) => !facts.timed,
  opens: opensRecord,
});
