import { copy } from "../../copy/index.js";
import { noteType } from "../../entities/notes.js";
import { dueAt } from "../../fields/day-time.js";
import type { Reminder } from "../../fields/reminder.js";
import { repeatWords } from "../../notes/repeat-words.js";
import { entityTypeOf } from "../../registry.js";
import { defineNotificationKind, type NotificationDraft, opensRecord } from "../kind.js";
import { dueWords } from "./follow-up-due.js";

export interface ReminderDueFacts extends Omit<Reminder, "at"> {
  title: string;
}

const ringingNoun = (slug: string | undefined) => entityTypeOf(slug)?.fields.find((field) => field.kind === "reminder" && field.rings !== undefined)?.calendarNoun ?? copy.terms.reminder;

export const reminderDueKind = defineNotificationKind({
  slug: "reminderDue",
  setting: { key: "notifyReminderDue", ...copy.app.settings.notifications.reminderDue, default: true },
  derive: ({ reminders }, { now, zone }) => {
    const drafts: NotificationDraft<ReminderDueFacts>[] = [];
    let next: string | null = null;
    for (const { type, id, title, at: cause, timed, repeat, days, anchor } of reminders) {
      const at = dueAt({ at: cause, timed }, zone);
      if (Date.parse(at) <= now.getTime()) drafts.push({ key: `reminderDue:${id}`, cause, at, record: { type, id }, facts: { title, timed, repeat, days, anchor } });
      else if (next === null || Date.parse(at) < Date.parse(next)) next = at;
    }
    return { drafts, next };
  },
  tally: ({ record }) => (record?.type === noteType.slug ? "reminderDue" : null),
  words: ({ at, facts, record }: NotificationDraft<ReminderDueFacts>, { today }) => ({
    title: facts.title,
    detail: [dueWords(at, today), repeatWords(facts.repeat, facts.days)].filter(Boolean).join(copy.common.separator),
    kind: ringingNoun(record?.type).title.one,
    dismissed: copy.app.notifications.dismissed,
  }),
  dayOnly: ({ facts }) => !facts.timed,
  opens: opensRecord,
});
