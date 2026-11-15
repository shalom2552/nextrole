import { companySizesList, contactKindsList, industriesList, contactMethodKindsList, locationsList, type OptionListParts, optionLists, organizationKindsList, rolesList } from "@jobtracker/shared";
import { eq, type SQL } from "drizzle-orm";
import type { OptionListRegistration, OptionTable } from "./store.js";
import { userListOptions } from "./user-tables.js";
import { palette } from "./palette.js";
import { optionListTable } from "./table.js";

export const organizationKinds = optionListTable(organizationKindsList, palette);
export const companySizes = optionListTable(companySizesList, palette);
export const industries = optionListTable(industriesList, palette);
export const locations = optionListTable(locationsList, palette);
export const contactKinds = optionListTable(contactKindsList, palette);
export const contactMethodKinds = optionListTable(contactMethodKindsList, palette);
export const roles = optionListTable(rolesList, palette);

export interface ApiOptionListPart {
  table: OptionTable;
}

export interface ListsContext {
  lists: OptionListParts<ApiOptionListPart>;
}

export const apiOptionListParts: OptionListParts<ApiOptionListPart> = {
  palette: { table: palette },
  "organization-kinds": { table: organizationKinds },
  "company-sizes": { table: companySizes },
  industries: { table: industries },
  locations: { table: locations },
  "contact-kinds": { table: contactKinds },
  "contact-method-kinds": { table: contactMethodKinds },
  roles: { table: roles },
};

export const optionListRegistrations: readonly OptionListRegistration[] = optionLists.map((definition) => ({
  definition,
  table: apiOptionListParts[definition.slug].table,
}));

type Lists = ListsContext["lists"];

// The table of a list a built-in field declares; such a field never names a user list.
export function builtInOptions(lists: Lists, ref: string): OptionTable {
  const part = (lists as Readonly<Record<string, ApiOptionListPart | undefined>>)[ref];
  if (!part) throw new Error(`no built-in option list ${ref}`);
  return part.table;
}

// Where a custom field's options live: a built-in list's own table, or the shared user list options picked by `scope`.
export function optionSource(lists: Lists, ref: string): { table: OptionTable; scope: SQL | undefined } {
  const part = (lists as Readonly<Record<string, ApiOptionListPart | undefined>>)[ref];
  return part ? { table: part.table, scope: undefined } : { table: userListOptions, scope: eq(userListOptions.listId, ref) };
}
