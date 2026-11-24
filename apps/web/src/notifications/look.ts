import type { DerivingKindSlug, Notification, PlannedFacts } from "@nextrole/shared";
import { AlarmClockIcon, BellRingIcon, CalendarCheckIcon, CalendarClockIcon, type LucideIcon, ReplyIcon, SunIcon } from "lucide-react";

const kindIcons: Record<DerivingKindSlug, LucideIcon> = {
  digest: SunIcon,
  followUpDue: BellRingIcon,
  reply: ReplyIcon,
  quiet: AlarmClockIcon,
  planned: CalendarClockIcon,
};

export const notificationIcon = (notification: Notification): LucideIcon =>
  notification.kind === "planned" && (notification.facts as PlannedFacts).passed ? CalendarCheckIcon : kindIcons[notification.kind];
