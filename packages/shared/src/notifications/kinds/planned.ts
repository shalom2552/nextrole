import { copy } from "../../copy/index.js";
import { defineNotificationKind } from "../kind.js";

export const plannedKind = defineNotificationKind({
  slug: "planned",
  setting: { key: "notifyPlanned", ...copy.app.settings.reminders.planned, default: true },
});
