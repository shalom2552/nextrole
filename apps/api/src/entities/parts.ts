import { applicationType, contactType, type EntityParts, type EntitySlug, entityTypes, organizationType } from "@nextrole/shared";
import { apiOptionListParts } from "../option-lists/parts.js";
import type { EntityRegistration } from "./registration.js";
import { type EntityTables, entityTables } from "./table.js";

export type ApiEntityPart = EntityTables;

const tablesOf = (slug: string) => apiEntityParts[slug as EntitySlug];

export const apiEntityParts: EntityParts<ApiEntityPart> = {
  organizations: entityTables(organizationType, apiOptionListParts, tablesOf),
  contacts: entityTables(contactType, apiOptionListParts, tablesOf),
  applications: entityTables(applicationType, apiOptionListParts, tablesOf),
};

export const entityRegistrations: readonly EntityRegistration[] = entityTypes.map((type) => ({
  type,
  ...apiEntityParts[type.slug],
}));
