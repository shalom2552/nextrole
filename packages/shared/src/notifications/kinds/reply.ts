import { copy } from "../../copy/index.js";
import { defineNotificationKind, opensRecord } from "../kind.js";
import { type SharedThreadFacts, sharedThreads } from "./shared-thread.js";

export interface ReplyFacts extends SharedThreadFacts {
  message: string;
}

const words = copy.app.notifications.reply;

export const replyKind = defineNotificationKind({
  slug: "reply",
  setting: { key: "notifyReply", ...copy.app.settings.notifications.reply, default: true },
  derive: ({ waiting }) => ({
    drafts: sharedThreads(waiting.subjects, "waitingOnMe").map(({ thread, cause, record, names }) => ({
      key: `reply:${thread}`,
      cause: cause.at,
      at: cause.at,
      record,
      facts: { names, message: waiting.messages[thread] ?? "" },
    })),
    next: waiting.next,
  }),
  words: ({ facts }: { facts: ReplyFacts }) => ({ title: words.title(facts.names), detail: facts.message, kind: words.kind, dismissed: copy.app.notifications.dismissed }),
  opens: opensRecord,
});
