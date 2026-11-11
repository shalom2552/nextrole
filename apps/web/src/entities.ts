import { type EntityParts, type EntityType, entityTypes } from "@jobtracker/shared";
import type { LucideIcon } from "lucide-react";
import type { NavItem } from "./shell/AppShell";

export interface WebEntityPart {
  icon: LucideIcon;
}

export const webEntityParts: EntityParts<WebEntityPart> = {};

export function entityNavItems<Slug extends string>(
  types: readonly EntityType<Slug>[],
  parts: EntityParts<WebEntityPart, Slug>,
): NavItem[] {
  return types
    .filter((type) => type.capabilities.inNav)
    .map((type) => ({ path: `/${type.slug}`, label: type.labels.plural, icon: parts[type.slug].icon }));
}

export const entityNav = entityNavItems(entityTypes, webEntityParts);
