import { type LucideIcon, PhoneIncomingIcon, PhoneOutgoingIcon, ReplyIcon, SendIcon, UsersIcon } from "lucide-react";

export function interactionIcon(kind: unknown, direction: unknown): LucideIcon {
  const incoming = direction === "incoming";
  if (kind === "meeting") return UsersIcon;
  if (kind === "call") return incoming ? PhoneIncomingIcon : PhoneOutgoingIcon;
  return incoming ? ReplyIcon : SendIcon;
}
