import { copy, type EntityParts, type EntitySlug, type EntityType } from "@nextrole/shared";
import { BriefcaseBusiness, Building2, type LucideIcon, Users } from "lucide-react";

interface EntityLook {
  icon: LucideIcon;
  avatar: "initials" | "icon";
  // What a phone's stacked list row shows on its right, when not the record page's facts. The first other column
  // goes under the title.
  stackedFacts?: readonly string[];
  // A column wider than its kind's, where the design reads it in full on a wide screen.
  columnWidths?: Readonly<Record<string, number>>;
  // What an empty value says where a row shows it under the record's title (a phone's stacked row, an Organization's
  // Applications card), in place of a blank line.
  noValue?: Readonly<Record<string, string>>;
}

// Kept apart from the entity parts, which import the pages and cards that show these.
export const entityLooks: EntityParts<EntityLook> = {
  organizations: { icon: Building2, avatar: "icon" },
  contacts: { icon: Users, avatar: "initials" },
  applications: {
    icon: BriefcaseBusiness,
    avatar: "icon",
    stackedFacts: ["stage"],
    columnWidths: { organization: 180, role: 200 },
    noValue: { role: copy.records.page.noRole },
  },
};

export const entityIcon = (type: EntityType): LucideIcon => entityLooks[type.slug as EntitySlug].icon;
export const showsInitials = (type: EntityType): boolean => entityLooks[type.slug as EntitySlug]?.avatar === "initials";

export function EntityAvatar({ type, title }: { type: EntityType; title: string }) {
  const disc = "flex size-avatar shrink-0 items-center justify-center rounded-full";
  if (showsInitials(type)) {
    return (
      <span aria-hidden className={`${disc} bg-primary-tint text-chip text-primary-ink`}>
        {initials(title)}
      </span>
    );
  }
  const Icon = entityIcon(type);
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
