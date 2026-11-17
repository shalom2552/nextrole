import { contactApplicationsLink } from "./contact-applications.js";
import { contactOrganizationsLink } from "./contact-organizations.js";
import { type LinkDefinition, linkSideNames, linkSideType } from "./links.js";

export const links = [contactOrganizationsLink, contactApplicationsLink] as const satisfies readonly LinkDefinition[];

export type LinkSlug = (typeof links)[number]["slug"];

export type LinkParts<Part, Slug extends string = LinkSlug> = { readonly [S in Slug]: Part };

export interface ListUserOutsideFields {
  list: string;
  group: string;
  label: string;
}

// Each link's role list is used by the link's first side, as the second side's role.
export function linkUsersOfLists(declared: readonly LinkDefinition[]): ListUserOutsideFields[] {
  return declared.map((link) => {
    const [first, second] = linkSideNames(link);
    return { list: link.roleList.slug, group: linkSideType(link, first).labels.plural, label: `${linkSideType(link, second).labels.singular} role` };
  });
}

export const listUsersOutsideFields = linkUsersOfLists(links);

// What an option's usage count counts, for its delete dialog: a link holds its role, and no record does.
export function optionUsers(listSlug: string): { singular: string; plural: string } {
  return links.some((link) => link.roleList.slug === listSlug) ? { singular: "link", plural: "links" } : { singular: "record", plural: "records" };
}
