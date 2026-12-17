import { copy, type EntityParts, type EntitySlug, type EntityType } from "@nextrole/shared";
import { BriefcaseBusiness, Building2, CalendarClock, ListTodo, type LucideIcon, MessageSquare, StickyNote, Users } from "lucide-react";
import { Avatar } from "../components/Avatar";

interface EntityLook {
  icon: LucideIcon;
  avatar: "initials" | "icon";
  stackedFacts?: readonly string[];
  columnWidths?: Readonly<Record<string, number>>;
  noValue?: Readonly<Record<string, string>>;
  dashed?: readonly string[];
  stackedOff?: readonly string[];
  cardAge?: string;
}

export const entityLooks: EntityParts<EntityLook> = {
  organizations: { icon: Building2, avatar: "icon" },
  contacts: { icon: Users, avatar: "initials" },
  applications: {
    icon: BriefcaseBusiness,
    avatar: "icon",
    stackedFacts: ["stage", "waiting"],
    columnWidths: { organization: 180, role: 200 },
    noValue: { role: copy.records.page.noRole },
    dashed: ["waiting"],
    cardAge: "lastContact",
  },
  interactions: { icon: MessageSquare, avatar: "icon", stackedFacts: ["medium"], columnWidths: { title: 280 } },
  notes: { icon: StickyNote, avatar: "icon" },
  blocks: { icon: CalendarClock, avatar: "icon" },
  tasks: { icon: ListTodo, avatar: "icon", dashed: ["day"], stackedOff: ["links"] },
};

export const entityIcon = (type: EntityType): LucideIcon => entityLooks[type.slug as EntitySlug].icon;
export const showsInitials = (type: EntityType): boolean => entityLooks[type.slug as EntitySlug]?.avatar === "initials";

export function EntityAvatar({ type, title, icon }: { type: EntityType; title: string; icon?: LucideIcon }) {
  return <Avatar name={showsInitials(type) ? title : null} icon={icon ?? entityIcon(type)} />;
}
