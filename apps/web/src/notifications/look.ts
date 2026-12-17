import type { Notification, NotificationKindSlug } from "@nextrole/shared";
import { AlarmClockIcon, BellRingIcon, CalendarCheckIcon, CalendarClockIcon, ClockAlertIcon, type LucideIcon, SunIcon } from "lucide-react";

export const reminderIcon: LucideIcon = ClockAlertIcon;

const kindIcons: Record<NotificationKindSlug, LucideIcon> = {
  digest: SunIcon,
  followUpDue: BellRingIcon,
  reminderDue: reminderIcon,
  quiet: AlarmClockIcon,
  planned: CalendarClockIcon,
  blockStart: CalendarClockIcon,
};

export const notificationIcon = (notification: Notification): LucideIcon => (notification.kind === "planned" && notification.facts.passed ? CalendarCheckIcon : kindIcons[notification.kind]);
