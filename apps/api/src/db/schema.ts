import { settingDefinitions } from "@nextrole/shared";
import { sql } from "drizzle-orm";
import { pgTable, uniqueIndex } from "drizzle-orm/pg-core";
import { apiEntityParts } from "../entities/parts.js";
import { profileLink } from "../profile/table.js";
import { settingColumns } from "../settings/columns.js";
import { baseColumns } from "./columns.js";

export { applicationStageHistory } from "../entities/parts.js";
export { externalCalendarEvents, externalCalendars } from "../calendar/external-table.js";
export { customFieldDefinitions, installedStarterFields } from "../custom-fields/table.js";
export { dashboard } from "../dashboard/table.js";
export { goals, goalTicks } from "../goals/table.js";
export { changeRows, changes } from "../journal/tables.js";
export { contactApplicationLinks, contactOrganizationLinks } from "../links/parts.js";
export { contactKinds, hiringRoles, locations, mediums, organizationKinds, roles, stages } from "../option-lists/parts.js";
export { mentions } from "../mentions/table.js";
export { pushConfig, pushDeliveries, pushSubscriptions } from "../notifications/push-table.js";
export { notificationStates } from "../notifications/table.js";
export { palette } from "../option-lists/palette.js";
export { profile } from "../profile/table.js";
export { recordLinks } from "../record-links/table.js";
export { taskTicks } from "../tasks/table.js";
export { userListOptions, userLists } from "../option-lists/user-tables.js";
export { savedViews } from "../views/table.js";

export const settings = pgTable("settings", { ...baseColumns(), ...settingColumns(settingDefinitions) }, () => [uniqueIndex("settings_single_row").on(sql`(true)`)]);

export const organizations = apiEntityParts.organizations.table;

export const contacts = apiEntityParts.contacts.table;

export const applications = apiEntityParts.applications.table;

export const interactions = apiEntityParts.interactions.table;

export const notes = apiEntityParts.notes.table;

export const blocks = apiEntityParts.blocks.table;

export const tasks = apiEntityParts.tasks.table;

export const interactionsContactsLinks = apiEntityParts.interactions.relationLink("contacts");

export const interactionsApplicationsLinks = apiEntityParts.interactions.relationLink("applications");

export const interactionsOrganizationsLinks = apiEntityParts.interactions.relationLink("organizations");

export const profileTargetRolesLinks = profileLink("targetRoles");

export const profileTargetLocationsLinks = profileLink("targetLocations");
