import { applicationType, contactType, type EntityParts, type EntitySlug, entityTypes, interactionType, organizationType } from "@nextrole/shared";
import { lastContact } from "../interactions/last-contact.js";
import { apiOptionListParts } from "../option-lists/parts.js";
import { applied } from "../stage-history/applied.js";
import { stageHistoryTable } from "../stage-history/table.js";
import type { EntityRegistration } from "./registration.js";
import { type EntityTables, entityTables } from "./table.js";

export type ApiEntityPart = EntityTables & Pick<EntityRegistration, "computed">;

const tablesOf = (slug: string) => apiEntityParts[slug as EntitySlug];

const applications = entityTables(applicationType, apiOptionListParts, tablesOf);

const interactions = () => apiEntityParts.interactions;

export const applicationStageHistory = stageHistoryTable(applications.table);

export const apiEntityParts: EntityParts<ApiEntityPart> = {
  organizations: entityTables(organizationType, apiOptionListParts, tablesOf),
  contacts: { ...entityTables(contactType, apiOptionListParts, tablesOf), computed: { lastContact: lastContact(interactions, "contacts") } },
  applications: {
    ...applications,
    ownTables: [...applications.ownTables, applicationStageHistory],
    computed: { lastContact: lastContact(interactions, "applications"), applied: applied(applicationStageHistory) },
  },
  interactions: entityTables(interactionType, apiOptionListParts, tablesOf),
};

export const entityRegistrations: readonly EntityRegistration[] = entityTypes.map((type) => ({
  type,
  ...apiEntityParts[type.slug],
}));
