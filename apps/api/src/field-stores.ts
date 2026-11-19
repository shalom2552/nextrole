import type { PgTable } from "drizzle-orm/pg-core";
import { createCustomFieldStore } from "./custom-fields/store.js";
import { createReferences } from "./db/references.js";
import { applicationStageHistory } from "./entities/parts.js";
import type { EntityRegistration } from "./entities/registration.js";
import type { LinkRegistration } from "./links/parts.js";
import { apiOptionListParts } from "./option-lists/parts.js";
import { palette } from "./option-lists/palette.js";
import { createUserListStore } from "./option-lists/user-lists.js";

export interface FieldStoreParts {
  tables: readonly PgTable[];
  entities: readonly EntityRegistration[];
  links: readonly LinkRegistration[];
}

export function createFieldStores({ tables, entities, links }: FieldStoreParts) {
  // An Application counts once for a Stage, whether it holds it now or only in its history.
  const references = createReferences(tables, [], [applicationStageHistory.applicationId]);
  return {
    references,
    customFields: createCustomFieldStore(entities, apiOptionListParts),
    userLists: createUserListStore({ palette, references, entities, linkTables: links.map(({ table }) => table) }),
  };
}
