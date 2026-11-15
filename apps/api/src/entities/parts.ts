import { contactType, type EntityParts, entityTypes, organizationType } from "@jobtracker/shared";
import { apiOptionListParts } from "../option-lists/parts.js";
import type { EntityRegistration } from "./registration.js";
import { type EntityTables, entityTables } from "./table.js";

export type ApiEntityPart = EntityTables;

export const apiEntityParts: EntityParts<ApiEntityPart> = {
  organizations: entityTables(organizationType, apiOptionListParts),
  contacts: entityTables(contactType, apiOptionListParts),
};

export const entityRegistrations: readonly EntityRegistration[] = entityTypes.map((type) => ({
  type,
  ...apiEntityParts[type.slug],
}));
