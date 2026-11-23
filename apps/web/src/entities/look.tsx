import { copy, type EntityParts, type EntitySlug, type EntityType } from "@nextrole/shared";
import { BriefcaseBusiness, Building2, type LucideIcon, MessageSquare, Users } from "lucide-react";

interface EntityLook {
  icon: LucideIcon;
  avatar: "initials" | "icon";
  stackedFacts?: readonly string[];
  columnWidths?: Readonly<Record<string, number>>;
  noValue?: Readonly<Record<string, string>>;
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
    cardAge: "lastContact",
  },
  interactions: { icon: MessageSquare, avatar: "icon", stackedFacts: ["medium"], columnWidths: { title: 280 } },
};

export const entityIcon = (type: EntityType): LucideIcon => entityLooks[type.slug as EntitySlug].icon;
export const showsInitials = (type: EntityType): boolean => entityLooks[type.slug as EntitySlug]?.avatar === "initials";

export function EntityAvatar({ type, title, icon }: { type: EntityType; title: string; icon?: LucideIcon }) {
  const disc = "flex size-avatar shrink-0 items-center justify-center rounded-full";
  if (showsInitials(type)) {
    return (
      <span aria-hidden className={`${disc} bg-primary-tint text-chip text-primary-ink`}>
        {initials(title)}
      </span>
    );
  }
  const Icon = icon ?? entityIcon(type);
  return (
    <span aria-hidden className={`${disc} border bg-surface-2 text-muted-foreground`}>
      <Icon className="size-icon" />
    </span>
  );
}

export function initials(title: string): string {
  return title
    .split(/\s+/)
    .filter((word) => word !== "")
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase())
    .join("");
}
