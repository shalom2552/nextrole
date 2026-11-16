import { isUuid } from "../ids.js";
import { fieldTextLimits, parseString } from "../fields/values.js";
import { rolesList } from "../option-lists/registry.js";
import { fail, isRecord, ok, type ParseResult } from "../parse.js";

export type ContactOrganizationLink = {
  id: string;
  contactId: string;
  organizationId: string;
  role: LinkRole | null;
};

export type LinkRole = { id: string; name: string };

export type LinkOtherSide = { id: string; title: string; subtitle: string | null };

export type ContactOrganizationLinkRow = ContactOrganizationLink & { other: LinkOtherSide };

export type LinkSideName = "contact" | "organization";

// A new link with both its records as the other's list shows them, so each side's list can show it without a refetch.
export type ContactOrganizationLinkWithSides = ContactOrganizationLink & Record<LinkSideName, LinkOtherSide>;

export const linkSides = {
  contact: { other: "organization", idKey: "contactId", newKey: "newContact" },
  organization: { other: "contact", idKey: "organizationId", newKey: "newOrganization" },
} as const satisfies Record<LinkSideName, { other: LinkSideName; idKey: keyof ContactOrganizationLink; newKey: string }>;

// The row `side`'s list shows for a link.
export function linkRowOn(side: LinkSideName, { contact, organization, ...link }: ContactOrganizationLinkWithSides): ContactOrganizationLinkRow {
  return { ...link, other: side === "contact" ? organization : contact };
}

export type LinkFields = { roleId: string | null };

export type LinkSide = { id: string } | { name: string };

export type LinkCreate = { contact: LinkSide; organization: LinkSide } & LinkFields;

export type LinkPatch = Partial<LinkFields>;

function parseRoleId(input: unknown): ParseResult<string | null> {
  if (input === undefined || input === null || input === "") return ok(null);
  return isUuid(input) ? ok(input) : fail(`${rolesList.labels.singular} must be one of its options.`);
}

function parseSide(label: string, id: unknown, created: unknown): ParseResult<LinkSide> {
  if (created === undefined) return isUuid(id) ? ok({ id }) : fail(`${label} is required.`);
  if (id !== undefined) return fail(`${label} must be an existing or a new record, not both.`);
  if (!isRecord(created)) return fail(`${label} is required.`);
  const name = parseString("Name", created.name, fieldTextLimits.text);
  if (!name.ok) return name;
  return name.value === null ? fail("Name is required.") : ok({ name: name.value });
}

export function parseLinkCreate(input: unknown): ParseResult<LinkCreate> {
  if (!isRecord(input)) return fail("A link must be an object.");
  const contact = parseSide("Contact", input[linkSides.contact.idKey], input[linkSides.contact.newKey]);
  if (!contact.ok) return contact;
  const organization = parseSide("Organization", input[linkSides.organization.idKey], input[linkSides.organization.newKey]);
  if (!organization.ok) return organization;
  const roleId = parseRoleId(input.roleId);
  if (!roleId.ok) return roleId;
  return ok({ contact: contact.value, organization: organization.value, roleId: roleId.value });
}

export function parseLinkPatch(input: unknown): ParseResult<LinkPatch> {
  if (!isRecord(input)) return fail("A link must be an object.");
  if (!("roleId" in input)) return ok({});
  const roleId = parseRoleId(input.roleId);
  return roleId.ok ? ok({ roleId: roleId.value }) : roleId;
}

type Sortable = { other: Pick<LinkOtherSide, "title"> };

export const linkOrder = (a: Sortable, b: Sortable) => a.other.title.localeCompare(b.other.title, undefined, { sensitivity: "base" });

export function sortLinks<T extends Sortable>(links: readonly T[]): T[] {
  return [...links].sort(linkOrder);
}
