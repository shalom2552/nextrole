import { type EntityParts, type EntityType, entityTypes } from "@nextrole/shared";
import type { LucideIcon } from "lucide-react";
import { ApplicationsSection } from "../applications/ApplicationsSection";
import { LinkedRecordsSection } from "../links/LinkedRecordsSection";
import type { NavItem, PageRoute } from "../shell/nav";
import { EntityDetailPage, type Related } from "./EntityDetailPage";
import { EntityListPage } from "./EntityListPage";
import { EntityNewPage } from "./EntityNewPage";
import { entityLooks } from "./look";
import { listPath, newPath, recordPath } from "./paths";

interface WebEntityPart {
  icon: LucideIcon;
  cards?: Related;
  related?: Related;
}

export const webEntityParts: EntityParts<WebEntityPart> = {
  organizations: {
    icon: entityLooks.organizations.icon,
    cards: (record) => <ApplicationsSection field="organization" id={record.id} />,
    related: (record) => <LinkedRecordsSection of={{ organization: record.id }} />,
  },
  contacts: { icon: entityLooks.contacts.icon, related: (record) => <LinkedRecordsSection of={{ contact: record.id }} /> },
  applications: { icon: entityLooks.applications.icon },
};

export function entityNavItems<Slug extends string>(
  types: readonly EntityType<Slug>[],
  parts: EntityParts<WebEntityPart, Slug>,
): NavItem[] {
  return types
    .filter((type) => type.capabilities.inNav)
    .map((type) => ({ path: listPath(type), label: type.labels.plural, icon: parts[type.slug].icon }));
}

export function entityPageRoutes<Slug extends string>(types: readonly EntityType<Slug>[], parts: EntityParts<WebEntityPart, Slug>): PageRoute[] {
  return types.flatMap((type) => [
    { path: listPath(type), page: () => <EntityListPage type={type} /> },
    { path: newPath(type), page: () => <EntityNewPage type={type} icon={parts[type.slug].icon} /> },
    { path: recordPath(type, "$id"), page: () => <EntityDetailPage type={type} icon={parts[type.slug].icon} cards={parts[type.slug].cards} related={parts[type.slug].related} /> },
  ]);
}

export const entityNav = entityNavItems(entityTypes, webEntityParts);
export const entityPages = entityPageRoutes(entityTypes, webEntityParts);
