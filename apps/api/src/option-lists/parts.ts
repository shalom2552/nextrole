import { locationsList, type OptionListParts, optionLists, organizationTypesList } from "@jobtracker/shared";
import type { OptionListRegistration, OptionTable } from "./store.js";
import { palette } from "./palette.js";
import { optionListTable } from "./table.js";

export const organizationTypes = optionListTable(organizationTypesList, palette);
export const locations = optionListTable(locationsList, palette);

export interface ApiOptionListPart {
  table: OptionTable;
}

export const apiOptionListParts: OptionListParts<ApiOptionListPart> = {
  palette: { table: palette },
  "organization-types": { table: organizationTypes },
  locations: { table: locations },
};

export const optionListRegistrations: readonly OptionListRegistration[] = optionLists.map((definition) => ({
  definition,
  table: apiOptionListParts[definition.slug].table,
}));
