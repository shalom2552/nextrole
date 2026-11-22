import { applicationType, contactType, type EntityParts, type EntitySlug, entityTypes, interactionType, organizationType } from "@nextrole/shared";
import { apiOptionListParts } from "../option-lists/parts.js";
import { stageHistoryTable } from "../stage-history/table.js";
import type { EntityRegistration } from "./registration.js";
import { type EntityTables, entityTables } from "./table.js";

export type ApiEntityPart = EntityTables;

const tablesOf = (slug: string) => apiEntityParts[slug as EntitySlug];

const applications = entityTables(applicationType, apiOptionListParts, tablesOf);

export const applicationStageHistory = stageHistoryTable(applications.table);

export const apiEntityParts: EntityParts<ApiEntityPart> = {
  organizations: entityTables(organizationType, apiOptionListParts, tablesOf),
  contacts: entityTables(contactType, apiOptionListParts, tablesOf),
  applications: { ...applications, ownTables: [...applications.ownTables, applicationStageHistory] },
  interactions: entityTables(interactionType, apiOptionListParts, tablesOf),
};

export const entityRegistrations: readonly EntityRegistration[] = entityTypes.map((type) => ({
  type,
  ...apiEntityParts[type.slug],
}));
