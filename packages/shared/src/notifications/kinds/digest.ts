import { copy } from "../../copy/index.js";
import { defineNotificationKind } from "../kind.js";

export const digestKind = defineNotificationKind({
  slug: "digest",
  setting: { key: "notifyDigest", ...copy.app.settings.reminders.digest, default: true },
});
