import { type EntityParts, entityTypes, organizationType } from "@jobtracker/shared";
import { apiOptionListParts } from "../option-lists/parts.js";
import type { EntityRegistration } from "./store.js";
import { type EntityTables, entityTables } from "./table.js";

// Each type's tables; `schema.ts` exports every one of them, so migrations and the journal see them.
export type ApiEntityPart = EntityTables;

export const apiEntityParts: EntityParts<ApiEntityPart> = {
  organizations: entityTables(organizationType, apiOptionListParts),
};

export const entityRegistrations: readonly EntityRegistration[] = entityTypes.map((type) => ({
  type,
  ...apiEntityParts[type.slug],
}));
