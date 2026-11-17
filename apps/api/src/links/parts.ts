import { contactApplicationsLink, contactOrganizationsLink, type LinkDefinition, type LinkParts, links } from "@nextrole/shared";
import { type LinkTable, linkTable } from "./table.js";

export const contactOrganizationLinks = linkTable(contactOrganizationsLink);
export const contactApplicationLinks = linkTable(contactApplicationsLink);

export interface LinkRegistration {
  link: LinkDefinition;
  table: LinkTable;
}

export const apiLinkParts: LinkParts<LinkTable> = {
  "contact-organizations": contactOrganizationLinks,
  "contact-applications": contactApplicationLinks,
};

export const linkRegistrations: readonly LinkRegistration[] = links.map((link) => ({ link, table: apiLinkParts[link.slug] }));
