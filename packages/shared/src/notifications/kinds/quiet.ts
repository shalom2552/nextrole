import { copy } from "../../copy/index.js";
import { daysSince } from "../../lists/filters.js";
import { defineNotificationKind, opensRecord } from "../kind.js";
import { type SharedThreadFacts, sharedThreads } from "./shared-thread.js";

export interface QuietFacts extends SharedThreadFacts {
  since: string;
}

const words = copy.app.notifications.quiet;

const dayMs = 86_400_000;

export const quietKind = defineNotificationKind({
  slug: "quiet",
  setting: { key: "notifyQuiet", ...copy.app.settings.reminders.quiet, default: true },
  derive: ({ waiting }, { settings }) => ({
    drafts: sharedThreads(waiting.subjects, "quiet").map(({ thread, cause, record, names }) => ({
      key: `quiet:${thread}`,
      cause: cause.at,
      at: new Date(Date.parse(cause.at) + settings.quietDays * dayMs).toISOString(),
      record,
      facts: { names, since: cause.at },
    })),
    next: waiting.next,
  }),
  words: ({ facts }: { facts: QuietFacts }, { today }) => ({
    title: words.title(facts.names),
    detail: words.detail(daysSince(facts.since, today)),
    kind: words.kind,
    dismissed: words.dismissed(facts.names),
  }),
  opens: opensRecord,
});
