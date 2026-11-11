import { type OptionListParts, optionLists } from "@jobtracker/shared";
import type { OptionListRegistration, OptionTable } from "./store.js";
import { palette } from "./palette.js";

export interface ApiOptionListPart {
  table: OptionTable;
}

export const apiOptionListParts: OptionListParts<ApiOptionListPart> = {
  palette: { table: palette },
};

export const optionListRegistrations: readonly OptionListRegistration[] = optionLists.map((definition) => ({
  definition,
  table: apiOptionListParts[definition.slug].table,
}));
