import { copy } from "../../copy/index.js";
import { defineNotificationKind } from "../kind.js";

export const replyKind = defineNotificationKind({
  slug: "reply",
  setting: { key: "notifyReply", ...copy.app.settings.reminders.reply, default: true },
});
