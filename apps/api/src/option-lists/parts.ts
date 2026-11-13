import { locationsList, type OptionListParts, optionLists, organizationKindsList } from "@jobtracker/shared";
import type { OptionListRegistration, OptionTable } from "./store.js";
import { palette } from "./palette.js";
import { optionListTable } from "./table.js";

export const organizationKinds = optionListTable(organizationKindsList, palette);
export const locations = optionListTable(locationsList, palette);

export interface ApiOptionListPart {
  table: OptionTable;
}

export const apiOptionListParts: OptionListParts<ApiOptionListPart> = {
  palette: { table: palette },
  "organization-kinds": { table: organizationKinds },
  locations: { table: locations },
};

export const optionListRegistrations: readonly OptionListRegistration[] = optionLists.map((definition) => ({
  definition,
  table: apiOptionListParts[definition.slug].table,
}));
