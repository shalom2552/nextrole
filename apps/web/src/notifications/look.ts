import type { Notification, NotificationKindSlug } from "@nextrole/shared";
import { AlarmClockIcon, BellRingIcon, CalendarCheckIcon, CalendarClockIcon, type LucideIcon, ReplyIcon, StickyNoteIcon, SunIcon } from "lucide-react";

const kindIcons: Record<NotificationKindSlug, LucideIcon> = {
  digest: SunIcon,
  followUpDue: BellRingIcon,
  reminderDue: StickyNoteIcon,
  reply: ReplyIcon,
  quiet: AlarmClockIcon,
  planned: CalendarClockIcon,
};

export const notificationIcon = (notification: Notification): LucideIcon =>
  notification.kind === "planned" && notification.facts.passed ? CalendarCheckIcon : kindIcons[notification.kind];
