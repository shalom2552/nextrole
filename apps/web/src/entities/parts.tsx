import { contactApplicationsLink, copy, contactOrganizationsLink, type EntityParts, type EntityType, entityTypes } from "@nextrole/shared";
import type { LucideIcon } from "lucide-react";
import { ApplicationsSection, ApplicationStage, NewApplicationButton } from "../applications/ApplicationsSection";
import { StageHistorySection } from "../applications/StageHistorySection";
import { LinksSection } from "../links/LinksSection";
import type { NavItem, PageRoute } from "../shell/nav";
import { EntityDetailPage, type Related } from "./EntityDetailPage";
import { EntityListPage } from "./EntityListPage";
import { EntityNewPage } from "./EntityNewPage";
import { entityLooks } from "./look";
import { listPath, newPath, recordPath } from "./paths";

interface WebEntityPart {
  icon: LucideIcon;
  action?: Related;
  cards?: Related;
  related?: Related;
}

export const webEntityParts: EntityParts<WebEntityPart> = {
  organizations: {
    icon: entityLooks.organizations.icon,
    action: (record) => <NewApplicationButton id={record.id} />,
    cards: (record) => <ApplicationsSection id={record.id} />,
    related: (record) => <LinksSection link={contactOrganizationsLink} of={{ organization: record.id }} noun={copy.terms.person} />,
  },
  contacts: {
    icon: entityLooks.contacts.icon,
    related: (record) => (
      <>
        <LinksSection link={contactOrganizationsLink} of={{ contact: record.id }} />
        <LinksSection link={contactApplicationsLink} of={{ contact: record.id }} detail="record" trailing={(row) => <ApplicationStage values={row.other.values} />} />
      </>
    ),
  },
  applications: {
    icon: entityLooks.applications.icon,
    cards: (record) => <StageHistorySection applicationId={record.id} />,
    related: (record) => <LinksSection link={contactApplicationsLink} of={{ application: record.id }} noun={copy.terms.person} />,
  },
  interactions: { icon: entityLooks.interactions.icon },
};

export function entityNavItems<Slug extends string>(
  types: readonly EntityType<Slug>[],
  parts: EntityParts<WebEntityPart, Slug>,
): NavItem[] {
  return types
    .filter((type) => type.capabilities.inNav)
    .map((type) => ({ path: listPath(type), label: type.labels.title.many, icon: parts[type.slug].icon }));
}

export function entityPageRoutes<Slug extends string>(types: readonly EntityType<Slug>[], parts: EntityParts<WebEntityPart, Slug>): PageRoute[] {
  return types.flatMap((type) => [
    { path: listPath(type), page: () => <EntityListPage type={type} /> },
    { path: newPath(type), page: () => <EntityNewPage type={type} icon={parts[type.slug].icon} /> },
    { path: recordPath(type, "$id"), page: () => <EntityDetailPage type={type} {...parts[type.slug]} /> },
  ]);
}

export const entityNav = entityNavItems(entityTypes, webEntityParts);
export const entityPages = entityPageRoutes(entityTypes, webEntityParts);
