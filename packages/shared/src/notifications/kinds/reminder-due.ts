import { copy } from "../../copy/index.js";
import { defineNotificationKind, type NotificationDraft, opensRecord } from "../kind.js";
import { dueWords } from "./follow-up-due.js";

export interface ReminderDueFacts {
  title: string;
  timed: boolean;
}

const words = copy.app.notifications.reminderDue;

export const reminderDueKind = defineNotificationKind({
  slug: "reminderDue",
  setting: { key: "notifyReminderDue", ...copy.app.settings.reminders.reminderDue, default: true },
  derive: ({ reminders }, { now }) => {
    const drafts: NotificationDraft<ReminderDueFacts>[] = [];
    let next: string | null = null;
    for (const { id, title, at, timed } of reminders) {
      if (Date.parse(at) <= now.getTime()) drafts.push({ key: `reminder:${id}`, cause: at, at, record: { type: "notes", id }, facts: { title, timed } });
      else if (next === null || Date.parse(at) < Date.parse(next)) next = at;
    }
    return { drafts, next };
  },
  words: ({ at, facts }: { at: string; facts: ReminderDueFacts }, { today }) => ({
    title: facts.title,
    detail: dueWords(at, today),
    kind: words.kind,
    dismissed: words.dismissed(facts.title),
  }),
  dayOnly: ({ facts }) => !facts.timed,
  opens: opensRecord,
});
