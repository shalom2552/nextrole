import { contactKindsList, contactMethodKindsList, locationsList, type OptionListParts, optionLists, organizationKindsList, rolesList } from "@jobtracker/shared";
import type { OptionListRegistration, OptionTable } from "./store.js";
import { palette } from "./palette.js";
import { optionListTable } from "./table.js";

export const organizationKinds = optionListTable(organizationKindsList, palette);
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
  locations: { table: locations },
  "contact-kinds": { table: contactKinds },
  "contact-method-kinds": { table: contactMethodKinds },
  roles: { table: roles },
};

export const optionListRegistrations: readonly OptionListRegistration[] = optionLists.map((definition) => ({
  definition,
  table: apiOptionListParts[definition.slug].table,
}));
