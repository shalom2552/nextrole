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
}

export function createFieldStores({ tables, entities, links }: FieldStoreParts) {
  const optionLinks = [...entities.flatMap((entity) => [...entity.optionLinks.values()]), ...profileLinkTables];
  const references = createReferences(tables, [], [applicationStageHistory.applicationId], optionLinks);
  return {
    references,
    customFields: createCustomFieldStore(entities, apiOptionListParts),
    userLists: createUserListStore({ palette, references, entities, linkTables: links.map(({ table }) => table), profileTables }),
  };
}
