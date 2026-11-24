import type { BooleanSetting } from "../settings/kinds.js";
import { digestKind } from "./kinds/digest.js";
import { followUpDueKind } from "./kinds/follow-up-due.js";
import { plannedKind } from "./kinds/planned.js";
import { quietKind } from "./kinds/quiet.js";
import { replyKind } from "./kinds/reply.js";

export { defineNotificationKind, type NotificationKind, type NotificationToggle } from "./kind.js";

export const notificationKinds = [digestKind, followUpDueKind, replyKind, quietKind, plannedKind] as const;

type Kind = (typeof notificationKinds)[number];

export type NotificationKindSlug = Kind["slug"];
export type NotificationToggleKey = Kind["setting"]["key"];

export const notificationToggleKeys = notificationKinds.map((kind) => kind.setting.key) as [NotificationToggleKey, ...NotificationToggleKey[]];

export const notificationToggles = Object.fromEntries(
  notificationKinds.map(({ setting: { key, ...toggle } }) => [key, { kind: "boolean", ...toggle }]),
) as { [K in NotificationToggleKey]: BooleanSetting };
