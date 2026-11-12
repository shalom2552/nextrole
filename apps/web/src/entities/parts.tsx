import { type EntityParts, type EntityType, entityTypes } from "@jobtracker/shared";
import { Building2 } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { NavItem, PageRoute } from "../shell/nav";
import { EntityDetailPage } from "./EntityDetailPage";
import { EntityListPage } from "./EntityListPage";
import { EntityNewPage } from "./EntityNewPage";
import { listPath, newPath, recordPath } from "./paths";

export interface WebEntityPart {
  icon: LucideIcon;
}

export const webEntityParts: EntityParts<WebEntityPart> = {
  organizations: { icon: Building2 },
};

export function entityNavItems<Slug extends string>(
  types: readonly EntityType<Slug>[],
  parts: EntityParts<WebEntityPart, Slug>,
): NavItem[] {
  return types
    .filter((type) => type.capabilities.inNav)
    .map((type) => ({ path: listPath(type), label: type.labels.plural, icon: parts[type.slug].icon }));
}

// Every type gets its list, new record and record pages, in nav or not.
export function entityPageRoutes<Slug extends string>(types: readonly EntityType<Slug>[], parts: EntityParts<WebEntityPart, Slug>): PageRoute[] {
  return types.flatMap((type) => [
    { path: listPath(type), page: () => <EntityListPage type={type} /> },
    { path: newPath(type), page: () => <EntityNewPage type={type} icon={parts[type.slug].icon} /> },
    { path: recordPath(type, "$id"), page: () => <EntityDetailPage type={type} icon={parts[type.slug].icon} /> },
  ]);
}

export const entityNav = entityNavItems(entityTypes, webEntityParts);
export const entityPages = entityPageRoutes(entityTypes, webEntityParts);
