import { copy } from "../../copy/index.js";
import type { Repeat } from "../../fixed-lists.js";
import { repeatWords } from "../../notes/repeat-words.js";
import { defineNotificationKind, type NotificationDraft, opensRecord } from "../kind.js";
import { dueWords } from "./follow-up-due.js";

export interface ReminderDueFacts {
  title: string;
  timed: boolean;
  repeat: Repeat;
  repeatDay: number | null;
  weekdays: readonly number[];
}

const words = copy.app.notifications.reminderDue;

export const reminderDueKind = defineNotificationKind({
  slug: "reminderDue",
  setting: { key: "notifyReminderDue", ...copy.app.settings.notifications.reminderDue, default: true },
  derive: ({ reminders }, { now }) => {
    const drafts: NotificationDraft<ReminderDueFacts>[] = [];
    let next: string | null = null;
    for (const { id, title, at, timed, repeat, repeatDay, weekdays } of reminders) {
      if (Date.parse(at) <= now.getTime()) drafts.push({ key: `reminderDue:${id}`, cause: at, at, record: { type: "notes", id }, facts: { title, timed, repeat, repeatDay, weekdays } });
      else if (next === null || Date.parse(at) < Date.parse(next)) next = at;
    }
    return { drafts, next };
  },
  words: ({ at, facts }: { at: string; facts: ReminderDueFacts }, { today }) => ({
    title: facts.title,
    detail: [dueWords(at, today), repeatWords(facts.repeat, facts.weekdays)].filter(Boolean).join(copy.common.separator),
    kind: words.kind,
    dismissed: words.dismissed(facts.title),
  }),
  dayOnly: ({ facts }) => !facts.timed,
  opens: opensRecord,
});
