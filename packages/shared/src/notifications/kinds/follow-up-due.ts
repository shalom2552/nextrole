import { copy } from "../../copy/index.js";
import { defineNotificationKind } from "../kind.js";

export const followUpDueKind = defineNotificationKind({
  slug: "followUpDue",
  setting: { key: "notifyFollowUpDue", ...copy.app.settings.reminders.followUpDue, default: true },
});
