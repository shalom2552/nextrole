import { applicationType } from "@nextrole/shared";
import Fastify, { type FastifyServerOptions } from "fastify";
import type { PgTable } from "drizzle-orm/pg-core";
import type { Database } from "./db/database.js";
import { answerErrors } from "./errors.js";
import { journaledTables } from "./db/journaled-tables.js";
import { createJournal } from "./journal/journal.js";
import { journalRoutes } from "./journal/routes.js";
import { apiOptionListParts, optionListRegistrations } from "./option-lists/parts.js";
import { optionListRoutes } from "./option-lists/routes.js";
import { createOptionListStore, type OptionListRegistration } from "./option-lists/store.js";
import { palette } from "./option-lists/palette.js";
import { createUserListStore } from "./option-lists/user-lists.js";
import { userListOptions, userLists as userListTable } from "./option-lists/user-tables.js";
import { customFieldRoutes } from "./custom-fields/routes.js";
import { createCustomFieldStore } from "./custom-fields/store.js";
import { customFieldDefinitions } from "./custom-fields/table.js";
import { lockOrder } from "./db/lock-order.js";
import { createReferences } from "./db/references.js";
import { applicationStageHistory, entityRegistrations } from "./entities/parts.js";
import { entityRoutes } from "./entities/routes.js";
import { createRelations } from "./entities/relations.js";
import { dependentsOf, type EntityRegistration, registrationOf } from "./entities/registration.js";
import { createEntityStore } from "./entities/store.js";
import { createSubtitles } from "./entities/subtitles.js";
import { type LinkRegistration, linkRegistrations } from "./links/parts.js";
import { linkRoutes } from "./links/routes.js";
import { createLinkStore } from "./links/store.js";
import { mentionRoutes } from "./mentions/routes.js";
import { createMentionStore } from "./mentions/store.js";
import { searchRoutes } from "./search/routes.js";
import { secure } from "./security.js";
import { createSearchStore } from "./search/store.js";
import { settingsRoutes } from "./settings/routes.js";
import { createSettingsStore } from "./settings/store.js";
import { stageHistoryRoutes } from "./stage-history/routes.js";
import { createStageHistoryStore } from "./stage-history/store.js";
import { viewRoutes } from "./views/routes.js";
import { createViewStore, viewViolations } from "./views/store.js";

export interface AppParts {
  tables: readonly PgTable[];
  optionLists: readonly OptionListRegistration[];
  entities: readonly EntityRegistration[];
  links: readonly LinkRegistration[];
}

export const appParts: AppParts = {
  tables: journaledTables,
  optionLists: optionListRegistrations,
  entities: entityRegistrations,
  links: linkRegistrations,
};

export function buildApp(database: Database, options: FastifyServerOptions = {}, parts: AppParts = appParts, now: () => Date = () => new Date()) {
  const app = Fastify(options);
  answerErrors(app);
  secure(app);

  app.get("/api/health", async (_request, reply) => {
    if (await database.isUp()) {
      return { status: "ok", database: "up" };
    }
    return reply.code(503).send({ status: "error", database: "down" });
  });

  const settings = createSettingsStore(database.db);
  const relations = createRelations(parts.entities);
  const lockRank = lockOrder({
    definitions: customFieldDefinitions,
    userLists: userListTable,
    palette,
    options: [...parts.optionLists.map(({ table }) => table).filter((table) => table !== palette), userListOptions],
    records: parts.entities.map(({ table }) => table),
  });
  const journal = createJournal(database.db, { tables: parts.tables, named: relations.named, lockRank, violations: viewViolations });
  // An Application counts once for a Stage, whether it holds it now or only in its history.
  const references = createReferences(parts.tables, [], [applicationStageHistory.applicationId]);
  const stageHistory = createStageHistoryStore({ now, settings: settings.read });
  const optionLists = parts.optionLists.map((registration) => createOptionListStore(registration, { palette, references, entities: parts.entities }));
  const userLists = createUserListStore({ palette, references, entities: parts.entities });

  app.register(settingsRoutes(settings, journal));
  app.register(journalRoutes(journal));
  const entityParts = parts.entities.map((registration) => {
    const ownTables = new Set<PgTable>(registration.ownTables);
    const dependents = dependentsOf(parts.entities, registration.type.slug);
    const store = createEntityStore(registration, {
      lists: apiOptionListParts,
      references: createReferences(
        parts.tables.filter((table) => !ownTables.has(table)),
        dependents.map(({ column }) => column),
      ),
      relations,
      dependents,
      ...(registration.type.slug === applicationType.slug && { afterWrite: stageHistory.afterWrite }),
    });
    return { registration, store };
  });
  const entities = entityParts.map(({ store }) => store);
  const links = parts.links.map(({ link, table }) => createLinkStore(link, table, entities, { lists: apiOptionListParts }));

  app.register(customFieldRoutes(database.db, createCustomFieldStore(parts.entities, apiOptionListParts), userLists, journal));
  app.register(viewRoutes(database.db, createViewStore(), journal));
  app.register(optionListRoutes(database.db, optionLists, userLists, journal));
  app.register(entityRoutes(database.db, entities, journal));
  app.register(stageHistoryRoutes(database.db, stageHistory, registrationOf(entities, applicationType.slug), journal));
  for (const store of links) app.register(linkRoutes(database.db, store, journal));
  app.register(mentionRoutes(database.db, createMentionStore(entities, relations, createSubtitles({ lists: apiOptionListParts }))));
  app.register(searchRoutes(database.db, createSearchStore(entityParts, { lists: apiOptionListParts })));

  return app;
}
