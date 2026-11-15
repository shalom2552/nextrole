import { contactType, organizationType } from "@jobtracker/shared";
import Fastify, { type FastifyServerOptions } from "fastify";
import type { PgTable } from "drizzle-orm/pg-core";
import type { Database } from "./db/database.js";
import { answerErrors, schemaErrorFormatter } from "./errors.js";
import { journaledTables } from "./db/journaled-tables.js";
import { createJournal } from "./journal/journal.js";
import { journalRoutes } from "./journal/routes.js";
import { apiOptionListParts, optionListRegistrations } from "./option-lists/parts.js";
import { optionListRoutes } from "./option-lists/routes.js";
import { createOptionListStore, type OptionListRegistration } from "./option-lists/store.js";
import { palette } from "./option-lists/palette.js";
import { createUserListStore } from "./option-lists/user-lists.js";
import { customFieldRoutes } from "./custom-fields/routes.js";
import { createCustomFieldStore } from "./custom-fields/store.js";
import { createReferences } from "./db/references.js";
import { entityRegistrations } from "./entities/parts.js";
import { entityRoutes } from "./entities/routes.js";
import { createRelations } from "./entities/relations.js";
import type { EntityRegistration } from "./entities/registration.js";
import { createEntityStore } from "./entities/store.js";
import { contactOrganizationLinkRoutes } from "./links/contact-organizations/routes.js";
import { createContactOrganizationLinkStore } from "./links/contact-organizations/store.js";
import { mentionRoutes } from "./mentions/routes.js";
import { createMentionStore } from "./mentions/store.js";
import { searchRoutes } from "./search/routes.js";
import { secure } from "./security.js";
import { createSearchStore } from "./search/store.js";
import { settingsRoutes } from "./settings/routes.js";
import { createSettingsStore } from "./settings/store.js";

export interface AppParts {
  tables: readonly PgTable[];
  optionLists: readonly OptionListRegistration[];
  entities: readonly EntityRegistration[];
}

export const appParts: AppParts = {
  tables: journaledTables,
  optionLists: optionListRegistrations,
  entities: entityRegistrations,
};

export function buildApp(database: Database, options: FastifyServerOptions = {}, parts: AppParts = appParts) {
  const app = Fastify({ schemaErrorFormatter, ...options });
  answerErrors(app);
  secure(app);

  app.get("/api/health", async (_request, reply) => {
    if (await database.isUp()) {
      return { status: "ok", database: "up" };
    }
    return reply.code(503).send({ status: "error", database: "down" });
  });

  const settings = createSettingsStore(database.db);
  const journal = createJournal(database.db, { tables: parts.tables });
  const references = createReferences(parts.tables);
  const optionLists = parts.optionLists.map((registration) => createOptionListStore(registration, { palette, references, entities: parts.entities }));
  const userLists = createUserListStore({ palette, references, entities: parts.entities });

  app.register(settingsRoutes(settings, journal));
  app.register(journalRoutes(journal));
  const relations = createRelations(parts.entities);
  const entityParts = parts.entities.map((registration) => {
    const ownTables = new Set<PgTable>(registration.ownTables);
    const store = createEntityStore(registration, {
      lists: apiOptionListParts,
      references: createReferences(parts.tables.filter((table) => !ownTables.has(table))),
      relations,
    });
    return { registration, store };
  });
  const entities = entityParts.map(({ store }) => store);
  const entityStore = (slug: string) => {
    const found = entities.find((store) => store.type.slug === slug);
    if (!found) throw new Error(`no entity store for ${slug}`);
    return found;
  };
  const contactOrganizationLinks = createContactOrganizationLinkStore(
    { contact: entityStore(contactType.slug), organization: entityStore(organizationType.slug) },
    { lists: apiOptionListParts },
  );

  app.register(customFieldRoutes(database.db, createCustomFieldStore(parts.entities, apiOptionListParts), userLists, journal));
  app.register(optionListRoutes(database.db, optionLists, userLists, journal));
  app.register(entityRoutes(database.db, entities, journal));
  app.register(contactOrganizationLinkRoutes(database.db, contactOrganizationLinks, journal));
  app.register(mentionRoutes(database.db, createMentionStore(entities)));
  app.register(searchRoutes(database.db, createSearchStore(entityParts, { lists: apiOptionListParts })));

  return app;
}
