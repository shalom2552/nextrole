import type { PgTable } from "drizzle-orm/pg-core";
import { createCustomFieldStore } from "./custom-fields/store.js";
import { createReferences } from "./db/references.js";
import { applicationStageHistory } from "./entities/parts.js";
import type { EntityRegistration } from "./entities/registration.js";
import type { LinkRegistration } from "./links/parts.js";
import { apiOptionListParts } from "./option-lists/parts.js";
import { palette } from "./option-lists/palette.js";
import { createUserListStore } from "./option-lists/user-lists.js";
import { profileLinkTables, profileTables } from "./profile/table.js";

export interface FieldStoreParts {
  tables: readonly PgTable[];
  entities: readonly EntityRegistration[];
  links: readonly LinkRegistration[];
  optionLinks: readonly PgTable[];
}

export const multiPickLinks = (entities: readonly EntityRegistration[]): readonly PgTable[] => [
  ...entities.flatMap((entity) => [...entity.optionLinks.values()]),
  ...profileLinkTables,
];

export function createFieldStores({ tables, entities, links, optionLinks }: FieldStoreParts) {
  const references = createReferences(tables, [], [applicationStageHistory.applicationId], optionLinks);
  return {
    references,
    customFields: createCustomFieldStore(entities, apiOptionListParts),
    userLists: createUserListStore({ palette, references, entities, linkTables: links.map(({ table }) => table), profileTables }),
  };
}
