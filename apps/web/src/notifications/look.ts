import type { Notification, NotificationKindSlug } from "@nextrole/shared";
import { AlarmClockIcon, BellIcon, BellRingIcon, CalendarCheckIcon, CalendarClockIcon, type LucideIcon, ReplyIcon, SunIcon } from "lucide-react";

export const reminderIcon: LucideIcon = BellIcon;

const kindIcons: Record<NotificationKindSlug, LucideIcon> = {
  digest: SunIcon,
  followUpDue: BellRingIcon,
  reminderDue: reminderIcon,
  reply: ReplyIcon,
  quiet: AlarmClockIcon,
  planned: CalendarClockIcon,
};

export const notificationIcon = (notification: Notification): LucideIcon =>
  notification.kind === "planned" && notification.facts.passed ? CalendarCheckIcon : kindIcons[notification.kind];
