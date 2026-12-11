import { applicationType, blockType, contactType, type EntityParts, type EntitySlug, entityTypes, interactionType, noteType, organizationType, taskType } from "@nextrole/shared";
import { lastContact, latestInteractions } from "../interactions/last-contact.js";
import { waiting } from "../interactions/waiting.js";
import { apiOptionListParts } from "../option-lists/parts.js";
import { applied, stageHistories } from "../stage-history/applied.js";
import { stageHistoryTable } from "../stage-history/table.js";
import type { EntityRegistration } from "./registration.js";
import { type EntityTables, entityTables } from "./table.js";

type ApiEntityPart = EntityTables & Pick<EntityRegistration, "computed">;

const tablesOf = (slug: string) => apiEntityParts[slug as EntitySlug];

const applications = entityTables(applicationType, apiOptionListParts, tablesOf);

const interactions = () => apiEntityParts.interactions;

export const applicationStageHistory = stageHistoryTable(applications.table);

const contactThread = latestInteractions(interactions, "contacts");
const applicationThread = latestInteractions(interactions, "applications");
const histories = stageHistories(applicationStageHistory);

export const waitingThreads = { contacts: { thread: contactThread }, applications: { thread: applicationThread, histories } } as const;

export const apiEntityParts: EntityParts<ApiEntityPart> = {
  organizations: entityTables(organizationType, apiOptionListParts, tablesOf),
  contacts: {
    ...entityTables(contactType, apiOptionListParts, tablesOf),
    computed: { lastContact: lastContact(contactThread) },
  },
  applications: {
    ...applications,
    ownTables: [...applications.ownTables, applicationStageHistory],
    computed: { lastContact: lastContact(applicationThread), applied: applied(histories), waiting: waiting(applicationThread, histories) },
  },
  interactions: entityTables(interactionType, apiOptionListParts, tablesOf),
  notes: entityTables(noteType, apiOptionListParts, tablesOf),
  blocks: entityTables(blockType, apiOptionListParts, tablesOf),
  tasks: entityTables(taskType, apiOptionListParts, tablesOf),
};

export const entityRegistrations: readonly EntityRegistration[] = entityTypes.map((type) => ({
  type,
  ...apiEntityParts[type.slug],
}));
