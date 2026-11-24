import { copy } from "../../copy/index.js";
import { defineNotificationKind } from "../kind.js";

export const quietKind = defineNotificationKind({
  slug: "quiet",
  setting: { key: "notifyQuiet", ...copy.app.settings.reminders.quiet, default: true },
});
