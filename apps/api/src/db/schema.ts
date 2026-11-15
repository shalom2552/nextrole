import { settingDefinitions } from "@jobtracker/shared";
import { sql } from "drizzle-orm";
import { pgTable, uniqueIndex } from "drizzle-orm/pg-core";
import { apiEntityParts } from "../entities/parts.js";
import { settingColumns } from "../settings/columns.js";
import { baseColumns } from "./columns.js";

export { changeRows, changes } from "../journal/tables.js";
export { contactOrganizationLinks } from "../links/contact-organizations/table.js";
export { contactKinds, contactMethodKinds, locations, organizationKinds, roles } from "../option-lists/parts.js";
export { mentions } from "../mentions/table.js";
export { palette } from "../option-lists/palette.js";

export const settings = pgTable(
  "settings",
  { ...baseColumns(), ...settingColumns(settingDefinitions) },
  () => [uniqueIndex("settings_single_row").on(sql`(true)`)],
);

export const organizations = apiEntityParts.organizations.table;

export const contacts = apiEntityParts.contacts.table;
export const contactsKindsLinks = apiEntityParts.contacts.link("kinds");
export const contactsMethodsValues = apiEntityParts.contacts.values("methods");
