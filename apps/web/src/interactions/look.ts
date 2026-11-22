import type { InteractionDirection, InteractionKind } from "@nextrole/shared";
import { type LucideIcon, PhoneIcon, ReplyIcon, SendIcon, UsersIcon } from "lucide-react";

const kindIcons: Record<Exclude<InteractionKind, "message">, LucideIcon> = { call: PhoneIcon, meeting: UsersIcon };

export function interactionIcon(kind: unknown, direction: unknown): LucideIcon {
  if (kind === "call" || kind === "meeting") return kindIcons[kind];
  return direction === "incoming" ? ReplyIcon : SendIcon;
}

export interface QuickLog {
  label: string;
  kind: InteractionKind;
  direction: InteractionDirection;
}
