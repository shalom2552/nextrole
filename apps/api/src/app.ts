import { applicationType, interactionType, taskType } from "@nextrole/shared";
import Fastify, { type FastifyServerOptions } from "fastify";
import type { PgTable } from "drizzle-orm/pg-core";
import { archiveRoutes } from "./archive/routes.js";
import { blockAlertLoader } from "./calendar/block-alerts.js";
import { datedRoutes } from "./calendar/dated.js";
import { createExternalFetcher, type ExternalFetcher } from "./calendar/external-fetch.js";
import { externalCalendarRoutes } from "./calendar/external-routes.js";
import { createExternalCalendarStore } from "./calendar/external-store.js";
import { createExternalCalendarSyncer } from "./calendar/external-sync.js";
import { occurrenceRoutes } from "./calendar/occurrences.js";
import { routineRoutes } from "./calendar/routine.js";
import { todayRoutes } from "./calendar/today.js";
import { goalRoutes } from "./goals/routes.js";
import { createHandGoalStore } from "./goals/store.js";
import type { Database } from "./db/database.js";
import { compress } from "./compress.js";
import { answerErrors } from "./errors.js";
import { journaledTables } from "./db/journaled-tables.js";
import { createJournal } from "./journal/journal.js";
import { journalRoutes } from "./journal/routes.js";
import { apiOptionListParts, optionListRegistrations } from "./option-lists/parts.js";
import { optionListRoutes } from "./option-lists/routes.js";
import { createOptionListStore, type OptionListRegistration } from "./option-lists/store.js";
import { palette } from "./option-lists/palette.js";
import { userListOptions, userLists as userListTable } from "./option-lists/user-tables.js";
import { customFieldRoutes } from "./custom-fields/routes.js";
import { customFieldDefinitions } from "./custom-fields/table.js";
import { dashboardRoutes } from "./dashboard/routes.js";
import { dataRoutes } from "./data/routes.js";
import { createDataStore } from "./data/store.js";
import { createDashboardStore } from "./dashboard/store.js";
import { lockOrder } from "./db/lock-order.js";
import { createReferences } from "./db/references.js";
import { dependentRoutes } from "./entities/dependent-routes.js";
import { linkedTaskRoutes, openTaskRoutes } from "./tasks/routes.js";
import { doneOptionOnWrite } from "./tasks/done-option.js";
import { taskTicksOnWrite } from "./tasks/ticks.js";
import { applicationStageHistory, entityRegistrations } from "./entities/parts.js";
import { entityRoutes } from "./entities/routes.js";
import { createRelations } from "./entities/relations.js";
import { dependentsOf, type EntityRegistration, recordLockOrder, registrationOf } from "./entities/registration.js";
import { createEntityStore } from "./entities/store.js";
import { linksTo, sweepsOf } from "./entities/sweeps.js";
import { createFieldStores, multiPickLinks } from "./field-stores.js";
import { followUpRoutes } from "./interactions/follow-up-routes.js";
import { followUpsOnLog } from "./interactions/follow-ups.js";
import { recentInteractionRoutes, timelineRoutes } from "./interactions/routes.js";
import { stageCounts, waitingLoader } from "./interactions/waiting-list.js";
import { waitingRoutes } from "./interactions/waiting-routes.js";
import { createSubtitles } from "./entities/subtitles.js";
import { type LinkRegistration, linkRegistrations } from "./links/parts.js";
import { linkRoutes } from "./links/routes.js";
import { createLinkStore } from "./links/store.js";
import { mentionRoutes } from "./mentions/routes.js";
import { noteChoiceRoutes } from "./notes/choices.js";
import { reminderLoader, reminderRoutes } from "./notes/reminders.js";
import { notificationFacts } from "./notifications/facts.js";
import { createPushDispatcher } from "./notifications/push-dispatcher.js";
import { pushRoutes } from "./notifications/push-routes.js";
import { createWebPushSender, type PushSender } from "./notifications/push-sender.js";
import { createPushStore } from "./notifications/push-store.js";
import { notificationRoutes } from "./notifications/routes.js";
import { createNotificationStore } from "./notifications/store.js";
import { createMentionStore } from "./mentions/store.js";
import { profileRoutes } from "./profile/routes.js";
import { createProfileStore } from "./profile/store.js";
import { profileTables } from "./profile/table.js";
import { searchRoutes } from "./search/routes.js";
import { secure } from "./security.js";
import { createSearchStore } from "./search/store.js";
import { settingsRoutes } from "./settings/routes.js";
import { createSettingsStore } from "./settings/store.js";
import { stageHistoryRoutes } from "./stage-history/routes.js";
import { createStageHistoryStore } from "./stage-history/store.js";
import { viewCutRoutes } from "./views/cut.js";
import { viewRoutes } from "./views/routes.js";
import { createViewStore, viewViolations } from "./views/store.js";

interface AppParts {
  tables: readonly PgTable[];
  optionLists: readonly OptionListRegistration[];
  entities: readonly EntityRegistration[];
  links: readonly LinkRegistration[];
  optionLinks: readonly PgTable[];
}

export const appParts: AppParts = {
  tables: journaledTables,
  optionLists: optionListRegistrations,
  entities: entityRegistrations,
  links: linkRegistrations,
  optionLinks: multiPickLinks(entityRegistrations),
};

const readMethods = new Set(["GET", "HEAD", "OPTIONS"]);

export function buildApp(
  database: Database,
  options: FastifyServerOptions = {},
  parts: AppParts = appParts,
  now: () => Date = () => new Date(),
  pushSender: PushSender = createWebPushSender(),
  externalFetcher: ExternalFetcher = createExternalFetcher(),
) {
  const app = Fastify(options);
  answerErrors(app);
  secure(app);
  compress(app);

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
    records: recordLockOrder(parts.entities).map(({ table }) => table),
  });
  const journal = createJournal(database.db, { tables: parts.tables, named: relations.named, lockRank, violations: viewViolations });
  const { references, customFields, userLists } = createFieldStores(parts);
  const stageHistory = createStageHistoryStore({ now, settings: settings.read });
  const optionLists = parts.optionLists.map((registration) =>
    createOptionListStore(registration, { palette, references, entities: parts.entities, linkTables: parts.links.map(({ table }) => table), profileTables }),
  );

  app.register(settingsRoutes(settings, journal));
  app.register(journalRoutes(journal));
  const entityParts = parts.entities.map((registration) => {
    const dependents = dependentsOf(parts.entities, registration.type.slug);
    const sweeps = sweepsOf(parts.entities, registration.type.slug, dependents);
    const notCounted = new Set<PgTable>([...registration.ownTables, ...linksTo(sweeps, registration.type.slug)]);
    const store = createEntityStore(registration, {
      lists: apiOptionListParts,
      references: createReferences(
        parts.tables.filter((table) => !notCounted.has(table)),
        dependents.map(({ column }) => column),
      ),
      relations,
      dependents,
      sweeps,
      now,
      settings: settings.read,
      ...(registration.type.slug === applicationType.slug && { afterWrite: stageHistory.afterWrite }),
      ...(registration.type.slug === taskType.slug && { beforeWrite: taskTicksOnWrite(parts.entities, now), syncDone: doneOptionOnWrite(parts.entities, apiOptionListParts, settings.read, now) }),
    });
    return { registration, store };
  });
  const entities = entityParts.map(({ store }) => store);
  const links = parts.links.map(({ link, table }) => createLinkStore(link, table, entities, { lists: apiOptionListParts }));

  app.register(customFieldRoutes(database.db, customFields, userLists, journal));
  const views = createViewStore();
  app.register(viewRoutes(database.db, views, journal));
  app.register(dashboardRoutes(database.db, createDashboardStore(), journal));
  app.register(profileRoutes(database.db, createProfileStore(), journal));
  app.register(optionListRoutes(database.db, optionLists, userLists, journal));
  const followUps = followUpsOnLog(parts.entities, registrationOf(parts.entities, interactionType.slug), now);
  app.register(entityRoutes(database.db, entities, journal, { [interactionType.slug]: followUps }));
  app.register(followUpRoutes(entities, parts.entities, journal));
  app.register(viewCutRoutes(database.db, { views, stores: entities, registrations: parts.entities, now }));
  app.register(stageHistoryRoutes(database.db, stageHistory, registrationOf(entities, applicationType.slug), registrationOf(parts.entities, applicationType.slug), journal));
  app.register(timelineRoutes(database.db, parts.entities, entities));
  app.register(dependentRoutes(database.db, parts.entities, entities));
  app.register(linkedTaskRoutes(database.db, parts.entities, entities, relations.links));
  app.register(openTaskRoutes(database.db, parts.entities));
  app.register(goalRoutes(database.db, { registrations: parts.entities, history: applicationStageHistory, goals: createHandGoalStore(), journal, now }));
  app.register(recentInteractionRoutes(database.db, parts.entities, entities, now));
  app.register(noteChoiceRoutes(database.db, parts.entities, relations));
  app.register(archiveRoutes(database.db, parts.entities));
  for (const store of links) app.register(linkRoutes(database.db, store, parts.entities, journal));
  app.register(mentionRoutes(database.db, createMentionStore(entities, relations, createSubtitles({ lists: apiOptionListParts }))));
  app.register(searchRoutes(database.db, createSearchStore(entityParts, { lists: apiOptionListParts })));
  const waiting = waitingLoader({ entities: parts.entities, stores: entities });
  app.register(waitingRoutes(database.db, { list: waiting, stageCounts: stageCounts(parts.entities) }, settings.read, now));
  const reminders = reminderLoader(parts.entities);
  app.register(reminderRoutes(database.db, parts.entities));
  app.register(datedRoutes(database.db, { registrations: parts.entities, stores: entities, links: relations.links, now }));
  const externalCalendarStore = createExternalCalendarStore(database.db, externalFetcher, now, (host, events) => app.log.warn({ host, events }, "external calendar events skipped"));
  const externalCalendarSyncer = createExternalCalendarSyncer(database.db, externalCalendarStore, (error) => app.log.warn({ err: error }, "external calendar sync failed"));
  app.register(externalCalendarRoutes(externalCalendarStore));
  app.register(todayRoutes(database.db, { registrations: parts.entities, stores: entities, links: relations.links }));
  app.register(occurrenceRoutes(database.db, parts.entities, entities, journal, now));
  app.register(routineRoutes(database.db, parts.entities, entities, relations, journal, now));
  const facts = notificationFacts({ entities: parts.entities, waiting, reminders, blocks: blockAlertLoader(parts.entities), settings: settings.read });
  app.register(notificationRoutes(database.db, createNotificationStore(facts, now)));
  const pushStore = createPushStore(facts, pushSender, now);
  const pushDispatcher = createPushDispatcher(database.db, pushStore, pushSender, now, (error) => app.log.warn({ err: error }, "push dispatch failed"));
  app.decorate("pushDispatcher", pushDispatcher);
  app.register(pushRoutes(database.db, pushStore, pushDispatcher));
  app.addHook("onResponse", (request, reply, done) => {
    if (!readMethods.has(request.method) && reply.statusCode < 400) pushDispatcher.wake();
    done();
  });
  app.addHook("onListen", (done) => {
    pushDispatcher.start();
    externalCalendarSyncer.start();
    done();
  });
  app.addHook("onClose", (_instance, done) => {
    pushDispatcher.stop();
    externalCalendarSyncer.stop();
    done();
  });
  app.register(dataRoutes(createDataStore(database.db, { tables: parts.tables, entities: parts.entities, stores: entities, links, lockRank, now, afterImport: pushStore.markAllSeen })));

  return app;
}
