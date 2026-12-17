import type { BooleanSetting } from "../settings/kinds.js";
import { blockStartKind } from "./kinds/block-start.js";
import { digestKind } from "./kinds/digest.js";
import { followUpDueKind } from "./kinds/follow-up-due.js";
import { plannedKind } from "./kinds/planned.js";
import { quietKind } from "./kinds/quiet.js";
import { reminderDueKind } from "./kinds/reminder-due.js";

export * from "./kind.js";

export type { BlockStartFacts } from "./kinds/block-start.js";
export type { DigestFacts } from "./kinds/digest.js";
export type { FollowUpDueFacts } from "./kinds/follow-up-due.js";
export { type PlannedFacts, plannedAsksForMs, plannedLeadMs } from "./kinds/planned.js";
export type { QuietFacts } from "./kinds/quiet.js";
export type { ReminderDueFacts } from "./kinds/reminder-due.js";

export const notificationKinds = [digestKind, followUpDueKind, reminderDueKind, quietKind, plannedKind, blockStartKind] as const;

type Kind = (typeof notificationKinds)[number];

export type NotificationKindSlug = Kind["slug"];
type NotificationToggleKey = Kind["setting"]["key"];

export const notificationToggleKeys = notificationKinds.map((kind) => kind.setting.key) as [NotificationToggleKey, ...NotificationToggleKey[]];

export const notificationToggles = Object.fromEntries(notificationKinds.map(({ setting: { key, ...toggle } }) => [key, { kind: "boolean", ...toggle }])) as {
  [K in NotificationToggleKey]: BooleanSetting;
};
