import {
  type ArchiveCounts,
  archiveCountsPath,
  holdsDayTime,
  noteText,
  type NoteChoices,
  noteChoicesMax,
  noteChoicesShown,
  noteBodyOf,
  pinnedFirst,
  reminderOrder,
  type ReminderState,
  applicationStageField,
  appliedAt,
  applicationAppliedField,
  changeLabel,
  copy,
  contactOrganizationsLink,
  links as registeredLinks,
  type LinkDefinition,
  type LinkOf,
  linkIdKey,
  linkNewKey,
  linkSideNames,
  linkSideType,
  otherLinkSide,
  type EntityRecord,
  type EntityReferences,
  type LinkRole,
  type EntityType,
  type EntityValues,
  type RelatedRecord,
  duplicateValues,
  hasStartingValue,
  isEmptyValue,
  isRecord,
  leavesNoneOf,
  linkRuleErrors,
  parseEntityValues,
  withImplied,
  type DoneField,
  doneOptionSync,
  doneRule,
  rolledOnDone,
  startingValue,
  emptyEntityValues,
  entityTitle,
  entityTypeOf,
  titleFieldOf,
  entityTypes,
  initialListOf,
  initialOption,
  type Option,
  recordIdentity,
  relatedRecord,
  applicationType,
  interactionType,
  isDated,
  isDoneReminder,
  isRequiredField,
  noteType,
  readNoteColor,
  readReminder,
  parseStageHistoryEntry,
  type StageHistoryEntry,
  type ClearedFollowUp,
  type FollowUp,
  loggedFollowUpTarget,
  parseLoggedFollowUp,
  clearsFollowUp,
  dayTimeAt,
  followUpField,
  hasHappened,
  settingDefinitions,
  type ThreadInteraction,
  waitingField,
  waitingState,
  currentNotifications,
  deriveNotifications,
  messageIds,
  type NotificationFacts,
  type NotificationRef,
  type NotificationState,
  notificationList,
  sameNotification,
  readFollowUp,
  type RecentInteractions,
  type RemindersCut,
  remindersPath,
  showMax,
  stageOf,
  taskType,
  happensAt,
  waitingRows,
  settingDefaults,
  type Dashboard,
  subjectName,
  recordKey,
  type ThreadOutlook,
  type WaitingFacts,
  type WeekStart,
  type WaitingInput,
  type WaitingSubjectType,
  waitingNotices,
  countByStage,
  type StageCounts,
  followUpsPath,
  followUpTypes,
  type FollowUpWritten,
  parseFollowUpsSet,
  emptyProfile,
  nameRank,
  isArchived,
  datedFieldsOf,
  type DatedFields,
  type DatedLinked,
  idsOf,
  linkableTypeOf,
  linkHolder,
  readRecordLinks,
  type UnnamedDatedItem,
  datedItemsOf,
  datedOrder,
  datedPath,
  dayOf,
  resolveEntityType,
  type TodayCut,
  todayCut,
  blockAlertsOf,
  blockType,
  todayPath,
  openTasksCut,
  openTasksPath,
  endBeforeStartErrors,
  searchTypes,
  withParts,
  isOccurrenceRefusal,
  isOccurrenceScope,
  occurrenceWrite,
} from "@nextrole/shared";
import { type Mock, vi } from "vitest";
import { stageCountsPath } from "../applications/stage-counts-api";
import { dashboardPath } from "../dashboard/api";
import { type FakeDashboardApi, fakeDashboardApi } from "../dashboard/fake-api";
import { profilePath } from "../profile/api";
import { newestFirst as newestInteractionFirst, recentInteractionsPath, waitingPath } from "../interactions/api";
import { noteChoicesPath } from "../notes/api";
import { testId } from "../option-lists/fake-api";
import { syncedOnto } from "../api/done-sync";
import { browserTimeZone } from "../api/client";

type Fetch = (url: string, init?: RequestInit) => Promise<Response>;

interface FakeEntitiesApi {
  fetch: Mock<Fetch>;
  records: Record<string, EntityRecord[]>;
  links: LinkOf[];
  roles: LinkRole[];
  writes: { method: string; url: string; body: unknown }[];
  stageHistory: Record<string, StageHistoryEntry[]>;
  lists: Record<string, Option[]>;
  settings: Record<string, unknown>;
  notificationStates: NotificationState[];
  dashboard: FakeDashboardApi;
  doneField?: DoneField;
}

type Records = Record<string, EntityRecord[]>;

type RecordsAndLists = Pick<FakeEntitiesApi, "records" | "lists" | "stageHistory" | "settings">;

function subtitleIn({ lists }: RecordsAndLists, type: EntityType, record: EntityRecord | undefined): string | null {
  const subtitle = record && recordIdentity(type, record).subtitle;
  if (subtitle?.field.kind === "singleOption") return lists[subtitle.field.list]?.find((option) => option.id === subtitle.value)?.name ?? null;
  return subtitle?.field.kind === "text" && typeof subtitle.value === "string" ? subtitle.value : null;
}

const oneLineIn = (world: RecordsAndLists, type: EntityType, record: EntityRecord) =>
  recordIdentity(type, { values: record.values, title: titleIn(world, type, record), subtitleText: subtitleIn(world, type, record) }).oneLine;

function titleIn(world: RecordsAndLists, type: EntityType, record: EntityRecord): string {
  const field = titleFieldOf(type);
  if (field?.computed) return entityTitle(type, { values: record.values, related: relatedIn(world, record.values) });
  if (field?.kind !== "relation") return entityTitle(type, record);
  const id = record.values[type.titleField];
  const target = entityTypeOf(field.target);
  const named = (world.records[field.target] ?? []).find((other) => other.id === id);
  return target && named ? titleIn(world, target, named) : "";
}

function relatedIn(world: RecordsAndLists, values: EntityValues): Record<string, RelatedRecord> {
  const all = new Map(Object.entries(world.records).flatMap(([slug, list]) => list.map((other) => [other.id, { slug, record: other }] as const)));
  const related: Record<string, RelatedRecord> = {};
  for (const value of Object.values(values)) {
    for (const id of idsOf(value)) {
      const found = all.get(id);
      const type = found && entityTypeOf(found.slug);
      if (found && type) related[id] = relatedRecord(type, { ...found.record, title: titleIn(world, type, found.record), subtitleText: subtitleIn(world, type, found.record) });
    }
  }
  return related;
}

function threadOf(world: RecordsAndLists, slug: string, id: string, leaveOut?: string): ThreadOutlook {
  const now = new Date();
  const thread = (world.records.interactions ?? []).flatMap(({ id: interactionId, values }): ThreadInteraction[] => {
    const linked = interactionId !== leaveOut && Array.isArray(values[slug]) && (values[slug] as unknown[]).includes(id);
    return linked ? [{ id: interactionId, occurredAt: String(values.occurredAt) }] : [];
  });
  const newestFirst = (a: ThreadInteraction, b: ThreadInteraction) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt) || (a.id < b.id ? 1 : -1);
  const happened = thread.filter((interaction) => hasHappened(interaction.occurredAt, now));
  const planned = thread.filter((interaction) => !happened.includes(interaction)).toSorted((a, b) => Date.parse(a.occurredAt) - Date.parse(b.occurredAt));
  return { last: happened.toSorted(newestFirst)[0] ?? null, planned: planned.length > 0, nextPlanned: planned[0]?.occurredAt ?? null };
}

function waitingFactsIn(world: RecordsAndLists, slug: string, record: EntityRecord, now: Date): WaitingFacts {
  const at = dayTimeAt(record.values[followUpField.key]);
  const quietDays = world.settings.quietDays;
  return {
    now,
    quietDays: typeof quietDays === "number" ? quietDays : settingDefinitions.quietDays.default,
    ...threadOf(world, slug, record.id),
    followUp: at ? { at } : null,
    ...(slug === applicationType.slug && {
      stage: { stageId: record.values[applicationStageField.key], entries: historyOf(world, record), stages: world.lists[applicationStageField.list] ?? [] },
    }),
  };
}

const lastContactIn = (world: RecordsAndLists, slug: string, id: string, leaveOut?: string) => threadOf(world, slug, id, leaveOut).last?.occurredAt ?? null;

const readers: Record<string, (world: RecordsAndLists, slug: string, record: EntityRecord) => string | null> = {
  lastContact: (world, slug, record) => lastContactIn(world, slug, record.id),
  [applicationAppliedField.key]: (world, _slug, record) => appliedAt(historyOf(world, record), world.lists[applicationStageField.list] ?? []),
  [waitingField.key]: (world, slug, record) => waitingState(waitingFactsIn(world, slug, record, new Date())),
};

const followUpThreads = interactionType.fields.filter((field) => field.kind === "relation" && field.several && entityTypeOf(field.target)?.fields.some((target) => target.key === followUpField.key));

function clearFollowUps(world: RecordsAndLists, interaction: EntityRecord, followUp: FollowUp | null): ClearedFollowUp[] {
  const now = new Date();
  const target = followUp ? loggedFollowUpTarget(interaction.values) : null;
  if (target) {
    const updatedAt = now.toISOString();
    world.records[target.type] = (world.records[target.type] ?? []).map((record) =>
      target.ids.includes(record.id) ? { ...record, updatedAt, values: { ...record.values, [followUpField.key]: followUp } } : record,
    );
  }
  return followUpThreads.flatMap((field) => {
    const slug = field.kind === "relation" ? field.target : "";
    const ids = (interaction.values[field.key] as string[]).filter((id) => target?.type !== slug || !target.ids.includes(id));
    const cleared = (world.records[slug] ?? []).filter(
      (record) =>
        ids.includes(record.id) &&
        dayTimeAt(record.values[followUpField.key]) !== null &&
        clearsFollowUp(String(interaction.values.occurredAt), now, lastContactIn(world, slug, record.id, interaction.id)),
    );
    const updatedAt = new Date().toISOString();
    world.records[slug] = (world.records[slug] ?? []).map((record) => (cleared.includes(record) ? { ...record, updatedAt, values: { ...record.values, [followUpField.key]: null } } : record));
    return cleared
      .toSorted((a, b) => (a.id < b.id ? -1 : 1))
      .map((record) => ({ type: slug as ClearedFollowUp["type"], id: record.id, followUp: record.values[followUpField.key] as ClearedFollowUp["followUp"] }));
  });
}

function withRelated(record: EntityRecord, world: RecordsAndLists, type?: EntityType): EntityRecord {
  const related = relatedIn(world, record.values);
  const computed = Object.fromEntries(
    (type?.fields ?? []).flatMap((field) => {
      if (!field.computed) return [];
      const derive = type?.derived?.[field.key];
      const read = readers[field.key];
      if (!derive && !read) throw new Error(`${type?.slug}.${field.key} is computed by nothing`);
      return [[field.key, derive ? derive({ values: record.values, related }) : read?.(world, type?.slug ?? "", record)]];
    }),
  );
  const { related: _, ...rest } = record;
  const values = { ...rest.values, ...computed };
  return Object.keys(related).length > 0 ? { ...rest, values, related } : { ...rest, values };
}

function settled(world: RecordsAndLists, type: EntityType, values: EntityValues, now?: Date): EntityValues {
  const result = { ...values };
  for (const field of type.fields) {
    if (field.computed) result[field.key] = null;
    else if (now && hasStartingValue(field) && isEmptyValue(result[field.key])) result[field.key] = startingValue(field, now);
    else if (field.kind === "relation" && field.several && Array.isArray(result[field.key])) {
      const target = entityTypeOf(field.target) as EntityType;
      const nameOf = (id: string) => {
        const record = (world.records[field.target] ?? []).find((candidate) => candidate.id === id);
        return record ? titleIn(world, target, record) : "";
      };
      result[field.key] = [...(result[field.key] as string[])].sort((a, b) => nameOf(a).localeCompare(nameOf(b)));
    }
  }
  return result;
}

function backwards(type: EntityType, values: EntityValues): Response | null {
  const errors = endBeforeStartErrors(type, values);
  const [message] = Object.values(errors);
  return message ? Response.json({ message, errors }, { status: 400 }) : null;
}

function unlinked(type: EntityType, values: EntityValues, sent?: EntityValues): Response | null {
  const rule = type.atLeastOne;
  if (!rule || !leavesNoneOf(type, values)) return null;
  return Response.json({ message: rule.message, errors: linkRuleErrors(type, values, sent) }, { status: 400 });
}

function refusedOrSent(type: EntityType, body: unknown, mode: "create" | "update"): EntityValues | Response {
  const sent = isRecord(body) ? body : {};
  const builtIn = Object.fromEntries(Object.entries(sent).filter(([key]) => type.fields.some((field) => field.key === key)));
  const result = parseEntityValues(type, builtIn, mode);
  if (!result.ok) return Response.json({ message: result.message, errors: result.errors }, { status: 400 });
  const parsed = type.fields.filter((field) => holdsDayTime(field) && Object.hasOwn(builtIn, field.key));
  return withImplied(type, { ...sent, ...Object.fromEntries(parsed.map((field) => [field.key, result.value[field.key]])) });
}

async function startingValues(type: EntityType, lists: Fetch): Promise<EntityRecord["values"]> {
  const values: EntityRecord["values"] = {};
  for (const field of type.fields) {
    const definition = initialListOf(field);
    if (!definition) continue;
    const options: Option[] = await (await lists(`/api/option-lists/${definition.slug}`)).json();
    values[field.key] = initialOption(definition, options)?.id ?? null;
  }
  return values;
}

export function testRecord(n: number, values: EntityRecord["values"]): EntityRecord {
  return { id: testId(n), createdAt: "2026-11-11T09:00:00.000Z", updatedAt: "2026-11-11T09:00:00.000Z", archivedAt: null, values };
}

interface FakeEntitiesOptions {
  records: Records;
  fallback: Fetch;
  references?: Record<string, Partial<EntityReferences>>;
  link?: LinkDefinition;
  links?: LinkOf[];
  roles?: LinkRole[];
  stageHistory?: Record<string, StageHistoryEntry[]>;
  lists?: Record<string, Option[]>;
  settings?: Record<string, unknown>;
  dashboard?: Dashboard | null;
  doneField?: DoneField;
}

export function fakeEntitiesApi({
  records,
  fallback,
  references = {},
  link = contactOrganizationsLink,
  links = [],
  roles = [],
  stageHistory = {},
  lists = {},
  settings = {},
  dashboard = null,
  doneField,
}: FakeEntitiesOptions): FakeEntitiesApi {
  const api: FakeEntitiesApi = {
    fetch: vi.fn(),
    records,
    links,
    roles,
    writes: [],
    stageHistory,
    lists,
    settings,
    notificationStates: [],
    dashboard: fakeDashboardApi(dashboard),
    ...(doneField && { doneField }),
  };
  const { writes } = api;
  const stores = new Map<string, LinkStore>([...registeredLinks, link].map((each) => [each.slug, each.slug === link.slug ? api : { links: [], roles: [] }]));
  let nextId = 500;
  let nextChange = 1;
  const nextChangeId = () => `change-${nextChange++}`;

  const fetch = vi.fn(async (url: string, init?: RequestInit) => {
    if (url.startsWith("/api/search?")) return search(api, new URLSearchParams(url.slice("/api/search?".length)));
    if (url.startsWith("/api/mentions?")) return Response.json([]);
    if (url.startsWith("/api/notifications")) return notificationsRoute(api, url, init);
    if (url === dashboardPath) return api.dashboard.fetch(url, init);
    if (url === profilePath) return Response.json(emptyProfile);
    if (url === waitingPath) return Response.json(waitingRows(notificationFactsIn(api, new Date()).waiting));
    if (url === recentInteractionsPath) return recentInteractionsRoute(api);
    if (url.startsWith(`${remindersPath}?`)) return remindersRoute(api, new URLSearchParams(url.slice(remindersPath.length + 1)));
    if (url.startsWith(`${datedPath}?`)) return datedRoute(api, new URLSearchParams(url.slice(datedPath.length + 1)));
    if (url.startsWith(`${todayPath}?`)) return todayRoute(api, new URLSearchParams(url.slice(todayPath.length + 1)));
    if (url.startsWith(`${noteChoicesPath}?`)) return noteChoicesRoute(api, new URLSearchParams(url.slice(noteChoicesPath.length + 1)));
    if (url.startsWith(`${openTasksPath}?`)) return openTasksRoute(api, new URLSearchParams(url.slice(openTasksPath.length + 1)));
    if (url === stageCountsPath) return stageCountsRoute(api);
    if (url === archiveCountsPath) return archiveCountsRoute(api);
    const archivedList = (init?.method ?? "GET") === "GET" && url.match(/^\/api\/entities\/([^/?]+)\?archived=(true|false)$/);
    if (archivedList) return listRoute(api, archivedList[1] as string, archivedList[2] === "true");
    if (url === followUpsPath && init?.method === "PATCH") {
      const body = JSON.parse(String(init.body));
      writes.push({ method: "PATCH", url, body });
      return followUpsRoute(api, body, nextChangeId);
    }
    const linked = [link, ...registeredLinks].find((candidate) => candidate.slug === url.match(/^\/api\/links\/([^/?]+)/)?.[1]);
    if (linked) {
      return linkRoute(api, stores.get(linked.slug) as LinkStore, linked, url, init, () => nextId++, nextChangeId);
    }
    const history = url.match(/^\/api\/entities\/applications\/([^/]+)\/stage-history(?:\/([^/]+))?$/);
    if (history) return stageHistoryRoute(api, history[1] as string, history[2], init, () => nextId++, nextChangeId);
    const timeline = (init?.method ?? "GET") === "GET" && url.match(/^\/api\/entities\/([^/]+)\/([^/]+)\/interactions$/);
    if (timeline && timelineLinks.some((field) => linksTo(field, timeline[1] as string))) return timelineRoute(api, timeline[1] as string, timeline[2] as string);
    const linkedTasks = (init?.method ?? "GET") === "GET" && url.match(/^\/api\/entities\/([^/]+)\/([^/]+)\/tasks$/);
    if (linkedTasks && linkableTypeOf(linkedTasks[1])) return linkedTasksRoute(api, linkedTasks[1] as string, linkedTasks[2] as string);
    const owned = (init?.method ?? "GET") === "GET" && url.match(/^\/api\/entities\/([^/]+)\/([^/]+)\/([^/]+)$/);
    const dependents = owned && dependentsOf(owned[1] as string).find(({ dependent }) => dependent.slug === owned[3]);
    if (owned && dependents) return dependentsRoute(api, owned[1] as string, owned[2] as string, dependents);
    const archiving = init?.method === "POST" && url.match(/^\/api\/entities\/([^/]+)(?:\/([^/]+))?\/(archive|restore)$/);
    if (archiving) {
      const [, slug = "", id, route] = archiving;
      const ids = id ? [id] : (JSON.parse(String(init?.body)) as { ids: string[] }).ids;
      writes.push({ method: "POST", url, body: id ? undefined : { ids } });
      return archiveRoute(api, slug, ids, route === "archive", id !== undefined, nextChangeId);
    }
    const bulk = init?.method === "POST" && url.match(/^\/api\/entities\/([^/]+)\/(delete|references)$/);
    if (bulk) return bulkRoute(api, bulk[1] as string, bulk[2] as "delete" | "references", JSON.parse(String(init?.body)), references, nextChangeId);
    const day = url.match(/^\/api\/entities\/([^/]+)\/([^/]+)\/days\/([^/?]+)(?:\?(.*))?$/);
    if (day) {
      const [, slug = "", id = "", on = "", query = ""] = day;
      const body = init?.body ? JSON.parse(String(init.body)) : undefined;
      writes.push({ method: init?.method ?? "GET", url, body });
      return occurrenceRoute(api, slug, id, on, init?.method === "PATCH" ? body : Object.fromEntries(new URLSearchParams(query)), init?.method === "PATCH", () => nextId++, nextChangeId);
    }
    const match = url.match(/^\/api\/entities\/([^/]+)(?:\/([^/]+))?(\/references|\/duplicate)?$/);
    if (!match) return fallback(url, init);
    const [, slug = "", id, subPath] = match;
    const method = init?.method ?? "GET";
    const list = records[slug] ?? [];
    const type = entityTypeOf(slug);
    if (!type) return Response.json({ message: copy.server.records.noTypeError(slug) }, { status: 404 });
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    const change = (how: "added" | "edited" | "deleted" | "duplicated", record: EntityRecord) => ({
      id: nextChangeId(),
      label: changeLabel[how](type.labels, oneLineIn(api, type, record)),
    });
    if (method !== "GET") writes.push({ method, url, body });

    if (!id) {
      if (method === "GET") return listRoute(api, slug, false);
      if (method === "PATCH") return bulkSet(api, type, body, () => nextId++, nextChangeId);
      const logs = type === interactionType;
      const { [followUpField.key]: given, ...rest } = logs ? (body ?? {}) : {};
      const followUp = parseLoggedFollowUp(given);
      if (!followUp.ok) return Response.json({ message: followUp.message, errors: followUp.errors }, { status: 400 });
      const sent = refusedOrSent(type, logs ? rest : body, "create");
      if (sent instanceof Response) return sent;
      const values = settled(api, type, { ...emptyEntityValues(type), ...sent }, new Date());
      const refused = unlinked(type, values) ?? backwards(type, values);
      if (refused) return refused;
      const record = testRecord(nextId++, values);
      records[slug] = [...list, record];
      const logged = type === interactionType && { clearedFollowUps: clearFollowUps(api, record, followUp.value) };
      return Response.json({ data: withRelated(record, api, type), change: change("added", record), ...logged });
    }
    const record = list.find((candidate) => candidate.id === id);
    if (!record) return Response.json({ message: copy.server.records.noRecordError(type.labels) }, { status: 404 });
    if (subPath === "/duplicate") {
      if (!type.duplicate) return Response.json({ message: copy.server.records.noDuplicateError(type.labels) }, { status: 404 });
      const duplicated = testRecord(nextId++, { ...emptyEntityValues(type), ...(await startingValues(type, fallback)), ...duplicateValues(type, record.values) });
      records[slug] = [...list, duplicated];
      return Response.json({ data: withRelated(duplicated, api, type), change: change("duplicated", duplicated) });
    }
    if (subPath === "/references") return Response.json({ removedFrom: 0, deleted: [], ...references[id] } satisfies EntityReferences);
    if (method === "GET") return Response.json(withRelated(record, api, type));
    if (method === "PATCH") {
      const sent = refusedOrSent(type, body, "update");
      if (sent instanceof Response) return sent;
      const updated = { ...record, updatedAt: new Date().toISOString(), values: settled(api, type, writtenOnto(api, type, record.values, sent)) };
      const refused = unlinked(type, updated.values, sent) ?? backwards(type, updated.values);
      if (refused) return refused;
      noteStage(api, type, record, body, () => nextId++);
      records[slug] = list.map((candidate) => (candidate.id === id ? updated : candidate));
      return Response.json({ data: withRelated(updated, api, type), change: change("edited", updated) });
    }
    removeRecords(api, type, [id]);
    return Response.json({ data: record, change: change("deleted", record) });
  });

  api.fetch = fetch;
  return api;
}

const weekStartSent = (value: unknown): WeekStart => (value === "sunday" || value === "monday" ? value : settingDefaults.weekStart);

function occurrenceRoute(world: RecordsAndLists, slug: string, id: string, day: string, sent: unknown, changing: boolean, newId: () => number, changeId: () => string): Response {
  const type = entityTypeOf(slug);
  const list = world.records[slug] ?? [];
  const found = list.find((record) => record.id === id);
  if (!type?.series || !found) return Response.json({ message: copy.server.notFoundError }, { status: 404 });
  const { scope, timeZone, weekStart, values, whole } = isRecord(sent) ? sent : {};
  if (!isOccurrenceScope(scope)) return Response.json({ message: copy.server.occurrences.scopeError }, { status: 400 });
  if (typeof timeZone !== "string") return Response.json({ message: copy.server.noTimeZoneError }, { status: 400 });
  const { link, day: dayKey } = type.series;
  const linked = found.values[link];
  const series = typeof linked !== "string" ? found : found.values[dayKey] === day ? list.find((record) => record.id === linked) : undefined;
  if (!series) return Response.json({ message: copy.server.occurrences.notOccurrenceError }, { status: 400 });
  const part = series === found ? (list.find((record) => record.values[link] === series.id && record.values[dayKey] === day) ?? null) : found;
  const edits = changing ? refusedOrSent(type, values, "update") : null;
  if (edits instanceof Response) return edits;
  const wholeEdits = changing && whole !== undefined ? refusedOrSent(type, whole, "update") : undefined;
  if (wholeEdits instanceof Response) return wholeEdits;
  const planned = occurrenceWrite(type, { series, part, day, today: dayOf(new Date(), timeZone), timeZone, weekStart: weekStartSent(weekStart) }, scope, edits, wholeEdits);
  if (isOccurrenceRefusal(planned)) return Response.json({ message: planned.message }, { status: planned.status });
  const label = changeLabel.occurrence(type.labels, oneLineIn(world, type, scope === "day" ? (part ?? series) : series), day, scope, changing ? "changed" : "deleted");
  const updatedAt = new Date().toISOString();
  const put = (record: EntityRecord, values: EntityValues) => ({ ...record, updatedAt, values: settled(world, type, { ...record.values, ...values }) });
  let data = series;
  if (planned.kind === "part") {
    data = part ? put(part, planned.values) : testRecord(newId(), settled(world, type, { ...emptyEntityValues(type), ...planned.values }));
    const nextSeries = planned.series ? put(series, planned.series) : series;
    world.records[slug] = [...list.filter((record) => record.id !== data.id).map((record) => (record.id === series.id ? nextSeries : record)), data];
  } else if (planned.kind === "none") {
    data = part ?? series;
  } else if (planned.kind === "clear") {
    data = put(found === series ? (part ?? series) : found, planned.values);
    world.records[slug] = list.filter((record) => record.id !== data.id);
  } else if (planned.kind === "detach") {
    const skip = part ? put(part, planned.skip) : testRecord(newId(), settled(world, type, { ...emptyEntityValues(type), ...planned.skip }));
    data = testRecord(newId(), settled(world, type, { ...emptyEntityValues(type), ...planned.own }));
    world.records[slug] = [...list.filter((record) => record.id !== skip.id), skip, data];
  } else if (planned.kind === "delete") {
    world.records[slug] = list.filter((record) => record.id !== series.id && record.values[link] !== series.id);
  } else if (planned.kind === "series") {
    data = put(series, planned.series);
    const written = data;
    world.records[slug] = list.flatMap((record) => {
      if (record.id === series.id) return [written];
      if (record.values[link] !== series.id) return [record];
      const values = planned.part(record.values);
      return values === null ? [] : [Object.keys(values).length > 0 ? put(record, values) : record];
    });
  } else {
    const ended = put(series, planned.series);
    const next = planned.next && testRecord(newId(), settled(world, type, { ...emptyEntityValues(type), ...planned.next }));
    const kept = list.filter((record) => record.values[link] !== series.id || String(record.values[dayKey]) < planned.from);
    world.records[slug] = [...kept.map((record) => (record.id === series.id ? ended : record)), ...(next ? [next] : [])];
    data = next ?? ended;
  }
  return Response.json({ data: withRelated(data, world, type), change: { id: changeId(), label } });
}

function listRoute(world: RecordsAndLists, slug: string, archived: boolean): Response {
  const type = entityTypeOf(slug);
  if (!type) return Response.json({ message: copy.server.records.noTypeError(slug) }, { status: 404 });
  const found = (world.records[slug] ?? []).filter((record) => isArchived(record) === archived);
  return Response.json(found.map((record) => withRelated(record, world, type)));
}

function archiveCountsRoute(world: RecordsAndLists): Response {
  const archived = Object.fromEntries(entityTypes.map((type) => [type.slug, (world.records[type.slug] ?? []).filter(isArchived).length]));
  return Response.json(archived as ArchiveCounts);
}

function archiveIn(world: RecordsAndLists, type: EntityType, ids: readonly string[], archived: boolean, changeId: () => string) {
  const at = new Date().toISOString();
  const written: EntityRecord[] = [];
  world.records[type.slug] = (world.records[type.slug] ?? []).map((candidate) => {
    if (!ids.includes(candidate.id) || isArchived(candidate) === archived) return candidate;
    const changed = { ...candidate, updatedAt: at, archivedAt: archived ? at : null };
    written.push(changed);
    return changed;
  });
  const [only] = written;
  const label =
    written.length === 1 && only
      ? changeLabel[archived ? "archived" : "restored"](type.labels, oneLineIn(world, type, only))
      : changeLabel[archived ? "archivedCount" : "restoredCount"](written.length, type.labels);
  return { written, change: written.length === 0 ? null : { id: changeId(), label } };
}

function archiveRoute(world: RecordsAndLists, slug: string, ids: readonly string[], archived: boolean, one: boolean, changeId: () => string): Response {
  const type = entityTypeOf(slug);
  if (!type) return Response.json({ message: copy.server.records.noTypeError(slug) }, { status: 404 });
  const record = one ? (world.records[slug] ?? []).find((candidate) => candidate.id === ids[0]) : undefined;
  if (one && !record) return Response.json({ message: copy.server.records.noRecordError(type.labels) }, { status: 404 });
  const { written, change } = archiveIn(world, type, ids, archived, changeId);
  const data = one ? (written[0] ?? record) : written;
  return Response.json({ data: Array.isArray(data) ? data.map((each) => withRelated(each, world, type)) : withRelated(data as EntityRecord, world, type), change });
}

const waitingTypes: WaitingSubjectType[] = ["contacts", "applications"];

function waitingInputIn(world: RecordsAndLists, slug: WaitingSubjectType, record: EntityRecord, now: Date): WaitingInput {
  return {
    type: slug,
    id: record.id,
    facts: waitingFactsIn(world, slug, record, now),
    followUp: readFollowUp(record.values[followUpField.key]),
    nextPlanned: threadOf(world, slug, record.id).nextPlanned,
  };
}

function identityIn(world: RecordsAndLists, slug: string, record: EntityRecord) {
  const type = entityTypeOf(slug) as EntityType;
  return { title: titleIn(world, type, record), oneLine: oneLineIn(world, type, record) };
}

function notificationFactsIn(world: RecordsAndLists, now: Date): NotificationFacts {
  const inputs = waitingTypes.flatMap((slug) => (world.records[slug] ?? []).map((record) => waitingInputIn(world, slug, record, now)));
  const { notices, next } = waitingNotices(inputs);
  const named = (slug: string, id: string) => identityIn(world, slug, (world.records[slug] ?? []).find((candidate) => candidate.id === id) as EntityRecord);
  const interactions = world.records[interactionType.slug] ?? [];
  return {
    waiting: {
      subjects: notices.map((notice) => ({ ...notice, name: subjectName(notice.type, named(notice.type, notice.id)) })),
      messages: Object.fromEntries(messageIds(notices).map((id) => [id, named(interactionType.slug, id).title])),
      next,
    },
    planned: interactions.map((record) => ({ id: record.id, name: titleIn(world, interactionType, record), occurredAt: String(record.values.occurredAt), updatedAt: record.updatedAt })),
    reminders: entityTypes.flatMap((type) =>
      type.fields.flatMap((field) =>
        field.kind === "reminder" && field.rings !== undefined
          ? (world.records[type.slug] ?? []).flatMap((record) => {
              const reminder = readReminder(record.values[field.key]);
              if (!reminder || isArchived(record) || type.done?.is(record.values) || (field.rings === "timed" && !reminder.timed)) return [];
              return [{ type: type.slug, id: record.id, title: titleIn(world, type, record), ...reminder }];
            })
          : [],
      ),
    ),
    blocks: blockAlertsOf((world.records[blockType.slug] ?? []).filter((record) => !isArchived(record))),
  };
}

function notificationsRoute(api: FakeEntitiesApi, url: string, init: RequestInit | undefined): Response {
  const now = new Date();
  const body = init?.body ? JSON.parse(String(init.body)) : undefined;
  const query = new URLSearchParams(url.split("?")[1]);
  const zone = body?.timeZone ?? query.get("timeZone");
  const facts = notificationFactsIn(api, now);
  const derive = () => deriveNotifications(facts, { now, zone, settings: { ...settingDefaults, ...api.settings } }, api.notificationStates);
  const marked: NotificationRef[] = [];
  if (init?.method === "POST") {
    api.writes.push({ method: "POST", url, body });
    let left: NotificationRef[] = body.all ? currentNotifications(derive().derived, api.notificationStates) : body.items;
    for (let before = Number.POSITIVE_INFINITY; left.length > 0 && left.length < before; ) {
      before = left.length;
      const { derived } = derive();
      left = left.filter((ref) => {
        if (!derived.some((notification) => sameNotification(notification, ref))) return true;
        const kept = api.notificationStates.find((state) => sameNotification(state, ref));
        const state = { key: ref.key, cause: ref.cause, read: body.read ?? kept?.read ?? false, dismissed: body.dismissed ?? kept?.dismissed ?? false };
        if (state.read === (kept?.read ?? false) && state.dismissed === (kept?.dismissed ?? false)) return false;
        api.notificationStates = [...api.notificationStates.filter((other) => other.key !== ref.key), state];
        marked.push({ key: ref.key, cause: ref.cause });
        return false;
      });
    }
  }
  const { derived, next } = derive();
  const list = notificationList(derived, next, api.notificationStates, query.get("unread") === "true");
  return Response.json(init?.method === "POST" ? { data: list, change: null, marked } : list);
}

const linksTo = (field: EntityType["fields"][number], slug: string) => field.kind === "relation" && field.target === slug;

const timelineLinks = interactionType.fields.filter((field) => field.kind === "relation" && field.several);

function dependentsOf(slug: string) {
  return entityTypes.flatMap((dependent) => dependent.fields.filter((field) => linksTo(field, slug) && isRequiredField(dependent, field)).map((field) => ({ dependent, field })));
}

function removeRecords(world: RecordsAndLists, type: EntityType, ids: readonly string[]): EntityRecord[] {
  const going = new Map<string, Set<string>>([[type.slug, new Set(ids)]]);
  for (const { dependent, field } of dependentsOf(type.slug)) {
    const owned = (world.records[dependent.slug] ?? []).filter((record) => ids.includes(record.values[field.key] as string)).map((record) => record.id);
    going.set(dependent.slug, new Set([...(going.get(dependent.slug) ?? []), ...owned]));
  }
  const gone = (world.records[type.slug] ?? []).filter((record) => ids.includes(record.id));
  for (const [slug, removed] of going) world.records[slug] = (world.records[slug] ?? []).filter((record) => !removed.has(record.id));
  const removedIds = new Set([...going.values()].flatMap((removed) => [...removed]));
  for (const holder of entityTypes) {
    const linkKeys = holder.fields.filter((field) => field.kind === "recordLinks").map((field) => field.key);
    if (linkKeys.length === 0) continue;
    world.records[holder.slug] = (world.records[holder.slug] ?? []).map((record) => {
      if (!linkKeys.some((key) => readRecordLinks(record.values[key]).some((link) => removedIds.has(link.id)))) return record;
      return { ...record, values: { ...record.values, ...Object.fromEntries(linkKeys.map((key) => [key, readRecordLinks(record.values[key]).filter((link) => !removedIds.has(link.id))])) } };
    });
  }
  const types: readonly EntityType[] = entityTypes;
  for (const swept of types) {
    const links = swept.fields.flatMap((field) => {
      const removed = field.kind === "relation" && swept.atLeastOne?.keys.includes(field.key) ? going.get(field.target) : undefined;
      return removed ? [{ key: field.key, removed }] : [];
    });
    if (links.length === 0) continue;
    world.records[swept.slug] = (world.records[swept.slug] ?? []).flatMap((record) => {
      const values = { ...record.values };
      for (const { key, removed } of links) if (Array.isArray(values[key])) values[key] = (values[key] as string[]).filter((id) => !removed.has(id));
      return leavesNoneOf(swept, values) ? [] : [{ ...record, values }];
    });
  }
  return gone;
}

function timelineRoute(world: RecordsAndLists, slug: string, id: string): Response {
  const type = entityTypeOf(slug) as EntityType;
  const links = timelineLinks;
  if (!(world.records[slug] ?? []).some((record) => record.id === id)) return Response.json({ message: copy.server.records.noRecordError(type.labels) }, { status: 404 });
  const targets = new Set([`${slug}:${id}`]);
  for (const { dependent, field } of dependentsOf(slug)) {
    for (const record of world.records[dependent.slug] ?? []) if (record.values[field.key] === id) targets.add(`${dependent.slug}:${record.id}`);
  }
  const linked = (record: EntityRecord) =>
    links.some((field) => field.kind === "relation" && Array.isArray(record.values[field.key]) && (record.values[field.key] as string[]).some((target) => targets.has(`${field.target}:${target}`)));
  const found = (world.records.interactions ?? []).filter(linked).toSorted(newestInteractionFirst);
  return Response.json(found.map((record) => withRelated(record, world, interactionType)));
}

function dependentsRoute(world: RecordsAndLists, slug: string, id: string, { dependent, field }: ReturnType<typeof dependentsOf>[number]): Response {
  const type = entityTypeOf(slug) as EntityType;
  if (!(world.records[slug] ?? []).some((record) => record.id === id)) return Response.json({ message: copy.server.records.noRecordError(type.labels) }, { status: 404 });
  const found = (world.records[dependent.slug] ?? []).filter((record) => record.values[field.key] === id);
  return Response.json(found.map((record) => withRelated(record, world, dependent)));
}

function linkedTasksRoute(world: RecordsAndLists, slug: string, id: string): Response {
  const type = entityTypeOf(slug) as EntityType;
  if (!(world.records[slug] ?? []).some((record) => record.id === id)) return Response.json({ message: copy.server.records.noRecordError(type.labels) }, { status: 404 });
  const fields = taskType.fields.filter((candidate) => candidate.kind === "recordLinks");
  const holds = (record: EntityRecord) => fields.some((field) => readRecordLinks(record.values[field.key]).some((link) => link.type === slug && link.id === id));
  const found = (world.records[taskType.slug] ?? []).filter((record) => record.archivedAt === null && holds(record));
  return Response.json(found.map((record) => withRelated(record, world, taskType)));
}

function openTasksRoute(world: RecordsAndLists, params: URLSearchParams): Response {
  const open = (world.records[taskType.slug] ?? []).filter((record) => !isArchived(record) && record.values.state === "open");
  const tasks = open.map((record) => ({ id: record.id, title: String(record.values.title ?? ""), due: readReminder(record.values.day), made: record.createdAt }));
  return Response.json(openTasksCut(tasks, params.get("timeZone") ?? "UTC"));
}

function stageCountsRoute(world: RecordsAndLists): Response {
  const now = new Date();
  const applications = (world.records[applicationType.slug] ?? []).map((record) => ({ record, input: waitingInputIn(world, "applications", record, now) }));
  const { next } = waitingNotices(applications.map(({ input }) => input));
  const counts = countByStage(applications.map(({ record, input }) => ({ stage: stageOf(record.values), waiting: waitingState(input.facts) })));
  return Response.json({ counts, next } satisfies StageCounts);
}

function noteChoicesRoute(world: RecordsAndLists, params: URLSearchParams): Response {
  const term = (params.get("search") ?? "").trim().toLowerCase();
  const limit = Math.min(Number(params.get("limit") ?? noteChoicesShown), noteChoicesMax);
  const found = (world.records.notes ?? []).filter((record) => term === "" || `${record.values.title}\n${noteText(record.values.body)}`.toLowerCase().includes(term));
  const open = found.filter((record) => isDated(record.values) && !isDoneReminder(record.values));
  const others = found
    .filter((record) => !open.includes(record))
    .toSorted((a, b) => Number(isDoneReminder(a.values)) - Number(isDoneReminder(b.values)) || pinnedFirst(a.values, b.values) || b.updatedAt.localeCompare(a.updatedAt) || b.id.localeCompare(a.id));
  const notes = [...open.slice(0, noteChoicesMax), ...others.slice(0, limit)].map((record) => ({
    id: record.id,
    title: String(record.values.title),
    reminder: readReminder(record.values.reminder),
    state: (record.values.state ?? ("open" satisfies ReminderState)) as ReminderState,
    color: readNoteColor(record.values.color),
    body: noteBodyOf(record.values.body),
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  }));
  return Response.json({ notes, total: found.length } satisfies NoteChoices);
}

function remindersRoute(world: RecordsAndLists, params: URLSearchParams): Response {
  const made = new Map((world.records[noteType.slug] ?? []).map((record) => [record.id, record.createdAt]));
  const order = reminderOrder(params.get("timeZone") ?? undefined);
  const open = notificationFactsIn(world, new Date())
    .reminders.filter((reminder) => reminder.type === noteType.slug)
    .toSorted((a, b) => order({ ...a, made: made.get(a.id) }, { ...b, made: made.get(b.id) }));
  return Response.json({ reminders: open.slice(0, showMax), total: open.length } satisfies RemindersCut);
}

function recentInteractionsRoute(world: RecordsAndLists): Response {
  const now = new Date();
  const all = world.records.interactions ?? [];
  const found = all
    .filter((record) => hasHappened(String(record.values.occurredAt), now))
    .toSorted(newestInteractionFirst)
    .slice(0, showMax);
  const soonest = all
    .map((record) => String(record.values.occurredAt))
    .filter((at) => !hasHappened(at, now))
    .toSorted()[0];
  return Response.json({ interactions: found.map((record) => withRelated(record, world, interactionType)), next: soonest ? happensAt(soonest) : null } satisfies RecentInteractions);
}

function writtenOnto(api: FakeEntitiesApi, type: EntityType, before: EntityValues, sent: EntityValues): EntityValues {
  const field = api.doneField;
  const sync = field?.entityType === type.slug ? doneOptionSync(field, sent, "update") : null;
  if (!sync) return { ...before, ...sent };
  const timeZone = browserTimeZone();
  const rolled = field && sync.rolls ? rolledOnDone(field, readReminder(before[doneRule(type).due]), dayOf(new Date(), timeZone), timeZone, weekStartSent(api.settings.weekStart)) : null;
  return syncedOnto(before, rolled ? { values: { ...sync.values, ...rolled } } : sync);
}

function noteStage(api: FakeEntitiesApi, type: EntityType, record: EntityRecord, values: EntityRecord["values"], nextNumber: () => number) {
  if (type !== applicationType || !("stage" in values) || values.stage === record.values.stage) return;
  historyOf(api, record).unshift({ id: testId(nextNumber()), stageId: String(values.stage), enteredAt: new Date().toISOString() });
}

function bulkSet(api: FakeEntitiesApi, type: EntityType, { ids, values: body }: { ids: string[]; values: unknown }, nextNumber: () => number, changeId: () => string): Response {
  const values = refusedOrSent(type, body, "update");
  if (values instanceof Response) return values;
  const list = api.records[type.slug] ?? [];
  const updates = new Map(list.filter((record) => ids.includes(record.id)).map((record) => [record.id, { ...record, values: settled(api, type, writtenOnto(api, type, record.values, values)) }]));
  for (const updated of updates.values()) {
    const refused = unlinked(type, updated.values, values);
    if (refused) return refused;
  }
  const written: EntityRecord[] = [];
  api.records[type.slug] = list.map((record) => {
    const updated = updates.get(record.id);
    if (!updated) return record;
    noteStage(api, type, record, values, nextNumber);
    written.push(updated);
    return updated;
  });
  return Response.json({ data: written.map((record) => withRelated(record, api, type)), change: written.length === 0 ? null : { id: changeId(), label: setLabel(api, type, written, values) } });
}

function followUpsRoute(api: FakeEntitiesApi, body: unknown, changeId: () => string): Response {
  const parsed = parseFollowUpsSet(body);
  if (!parsed.ok) return Response.json("errors" in parsed ? { message: parsed.message, errors: parsed.errors } : { message: parsed.message }, { status: 400 });
  const { records, followUp } = parsed.value;
  const written: FollowUpWritten[] = [];
  let changed = false;
  for (const slug of followUpTypes) {
    const type = entityTypeOf(slug) as EntityType;
    const ids = new Set(records.flatMap((record) => (record.type === slug ? [record.id] : [])));
    if (ids.size === 0) continue;
    api.records[slug] = (api.records[slug] ?? []).map((record) => {
      if (!ids.has(record.id)) return record;
      changed ||= JSON.stringify(record.values[followUpField.key] ?? null) !== JSON.stringify(followUp);
      const updated = { ...record, values: { ...record.values, [followUpField.key]: followUp } };
      written.push({ type: slug, record: withRelated(updated, api, type) });
      return updated;
    });
  }
  const names = new Map(written.map(({ type, record }) => [recordKey({ type, id: record.id }), subjectName(type as WaitingSubjectType, identityIn(api, type, record))]));
  const label = changeLabel.followUpsSet(
    records.flatMap((ref) => names.get(recordKey(ref)) ?? []),
    followUp === null,
  );
  return Response.json({ data: written, change: changed ? { id: changeId(), label } : null });
}

function setLabel(api: FakeEntitiesApi, type: EntityType, written: readonly EntityRecord[], values: EntityValues): string {
  const [one] = written;
  const said = written.length === 1 && one ? type.editLabel?.(values, oneLineIn(api, type, one), one.values) : type.bulkLabel?.(values, written.length);
  return said ?? countedLabel(api, type, written, "edited");
}

function countedLabel(api: FakeEntitiesApi, type: EntityType, records: readonly EntityRecord[], how: "edited" | "deleted"): string {
  const [one] = records;
  if (records.length === 1 && one) return changeLabel[how](type.labels, oneLineIn(api, type, one));
  return changeLabel[how === "edited" ? "editedCount" : "deletedCount"](records.length, type.labels);
}

function bulkRoute(
  api: FakeEntitiesApi,
  slug: string,
  route: "delete" | "references",
  { ids }: { ids: string[] },
  references: Record<string, Partial<EntityReferences>>,
  changeId: () => string,
): Response {
  const type = entityTypeOf(slug);
  if (!type) return Response.json({ message: copy.server.records.noTypeError(slug) }, { status: 404 });
  if (route === "references") {
    const deleted = new Map<string, number>();
    let removedFrom = 0;
    for (const id of ids) {
      removedFrom += references[id]?.removedFrom ?? 0;
      for (const { type: going, count } of references[id]?.deleted ?? []) deleted.set(going, (deleted.get(going) ?? 0) + count);
    }
    return Response.json({ removedFrom, deleted: [...deleted].map(([going, count]) => ({ type: going, count })) } as EntityReferences);
  }
  api.writes.push({ method: "POST", url: `/api/entities/${slug}/delete`, body: { ids } });
  const gone = removeRecords(api, type, ids);
  return Response.json({ data: gone, change: gone.length === 0 ? null : { id: changeId(), label: countedLabel(api, type, gone, "deleted") } });
}

function historyOf(api: Pick<FakeEntitiesApi, "stageHistory">, application: EntityRecord): StageHistoryEntry[] {
  api.stageHistory[application.id] ??= [{ id: `${application.id}-first`, stageId: String(application.values.stage), enteredAt: application.createdAt }];
  return api.stageHistory[application.id] as StageHistoryEntry[];
}

const newestFirst = (a: StageHistoryEntry, b: StageHistoryEntry) => b.enteredAt.localeCompare(a.enteredAt) || b.id.localeCompare(a.id);

function stageHistoryRoute(api: FakeEntitiesApi, applicationId: string, entryId: string | undefined, init: RequestInit | undefined, nextNumber: () => number, changeId: () => string): Response {
  const method = init?.method ?? "GET";
  const body = init?.body ? JSON.parse(String(init.body)) : undefined;
  const list = api.records[applicationType.slug] ?? [];
  const application = list.find((record) => record.id === applicationId);
  if (!application) return Response.json({ message: copy.server.records.noRecordError(copy.terms.application) }, { status: 404 });
  const entries = historyOf(api, application);
  if (method === "GET") return Response.json(entries);
  api.writes.push({ method, url: `/api/entities/applications/${applicationId}/stage-history${entryId ? `/${entryId}` : ""}`, body });

  const entry = entries.find((candidate) => candidate.id === entryId);
  if (method !== "POST" && !entry) return Response.json({ message: copy.server.stageHistory.entryGoneError }, { status: 404 });
  if (method === "DELETE") {
    if (entries.length === 1) return Response.json({ message: copy.server.stageHistory.lastEntryError }, { status: 409 });
    entries.splice(entries.indexOf(entry as StageHistoryEntry), 1);
  } else {
    const parsed = method === "POST" ? parseStageHistoryEntry(body, "create", new Date()) : parseStageHistoryEntry(body, "update", new Date());
    if (!parsed.ok) return Response.json({ message: parsed.message, errors: parsed.errors }, { status: 400 });
    if (entry) Object.assign(entry, parsed.value);
    else entries.push({ id: testId(nextNumber()), ...(parsed.value as Omit<StageHistoryEntry, "id">) });
  }
  entries.sort(newestFirst);
  const synced = { ...application, values: { ...application.values, stage: entries[0]?.stageId ?? null } };
  api.records[applicationType.slug] = list.map((record) => (record.id === applicationId ? synced : record));
  const name = oneLineIn(api, applicationType, synced);
  const entryName = { text: copy.terms.stageHistoryEntry.title.one, user: false };
  const label =
    synced.values.stage !== application.values.stage
      ? changeLabel.nowIs({ text: applicationStageField.label, user: false }, name, String(synced.values.stage))
      : method === "PATCH"
        ? changeLabel.changed(entryName, name)
        : changeLabel.partOf(entryName, name, method === "POST" ? "added" : "deleted");
  return Response.json({ data: { entries, record: withRelated(synced, api, applicationType) }, change: { id: changeId(), label } });
}

type LinkStore = Pick<FakeEntitiesApi, "links" | "roles">;

function linkRoute(api: FakeEntitiesApi, store: LinkStore, link: LinkDefinition, url: string, init: RequestInit | undefined, nextNumber: () => number, changeId: () => string): Response {
  const { records } = api;
  const linksUrl = `/api/links/${link.slug}`;
  const [first, second] = linkSideNames(link);
  const method = init?.method ?? "GET";
  const body = init?.body ? JSON.parse(String(init.body)) : undefined;
  const idOf = (row: LinkOf, side: string) => row[linkIdKey(side)] as string;
  const find = (side: string, id: string) => (records[linkSideType(link, side).slug] ?? []).find((record) => record.id === id);
  const titleOf = (side: string, id: string) => {
    const record = find(side, id);
    return record ? titleIn(api, linkSideType(link, side), record) : "";
  };
  const oneLineOf = (side: string, id: string) => {
    const record = find(side, id);
    return record ? oneLineIn(api, linkSideType(link, side), record) : "";
  };
  const end = (side: string, row: LinkOf) => {
    const id = idOf(row, side);
    const record = find(side, id);
    return { id, title: titleOf(side, id), oneLine: oneLineOf(side, id), subtitle: subtitleIn(api, linkSideType(link, side), record), values: record?.values ?? {} };
  };
  const roleOf = (id: string | null | undefined) => store.roles.find((role) => role.id === id) ?? null;
  const written = <T extends LinkOf>(how: "linked" | "unlinked" | "role", row: T) => {
    const [from, to] = [oneLineOf(first, idOf(row, first)), oneLineOf(second, idOf(row, second))];
    const label = how === "role" ? changeLabel.linkChanged(link.roleList.labels, from, to) : changeLabel[how](from, to);
    return { data: row, change: { id: changeId(), label } };
  };

  if (method === "GET") {
    const params = new URLSearchParams(url.slice(linksUrl.length + 1));
    const side = params.has(first) ? first : second;
    const other = otherLinkSide(link, side);
    const id = params.get(side) ?? "";
    if (!find(side, id)) return Response.json({ message: copy.server.records.noRecordError(linkSideType(link, side).labels) }, { status: 404 });
    const rows = store.links
      .filter((row) => idOf(row, side) === id)
      .map((row) => ({ ...row, other: end(other, row) }))
      .sort((a, b) => a.other.title.localeCompare(b.other.title));
    return Response.json(rows);
  }

  api.writes.push({ method, url, body });
  if (method === "POST") {
    const sideId = (side: string) => {
      const created = body[linkNewKey(side)];
      if (!created) return body[linkIdKey(side)] as string;
      const type = linkSideType(link, side);
      const record = testRecord(nextNumber(), { ...emptyEntityValues(type), [type.titleField]: created.name });
      records[type.slug] = [...(records[type.slug] ?? []), record];
      return record.id;
    };
    const row = { id: testId(nextNumber()), [linkIdKey(first)]: sideId(first), [linkIdKey(second)]: sideId(second), role: roleOf(body.roleId) } as LinkOf;
    if (store.links.some((other) => idOf(other, first) === idOf(row, first) && idOf(other, second) === idOf(row, second))) {
      return Response.json({ message: copy.server.links.alreadyLinkedError }, { status: 409 });
    }
    store.links.push(row);
    return Response.json(written("linked", { ...row, [first]: end(first, row), [second]: end(second, row) }));
  }

  const id = url.slice(linksUrl.length + 1);
  const row = store.links.find((candidate) => candidate.id === id);
  if (!row) return Response.json({ message: copy.server.links.noLinkError }, { status: 404 });
  if (method === "PATCH") {
    if ("roleId" in body) row.role = roleOf(body.roleId);
    return Response.json(written("role", row));
  }
  store.links.splice(store.links.indexOf(row), 1);
  return Response.json(written("unlinked", row));
}

function datedRoute(world: RecordsAndLists, params: URLSearchParams): Response {
  const range = { from: params.get("from") ?? "", to: params.get("to") ?? "", timeZone: params.get("timeZone") ?? "UTC", weekStart: weekStartSent(params.get("weekStart")) };
  const today = dayOf(new Date(), range.timeZone);
  const named = entityTypes.flatMap((type) => {
    const fields = datedFieldsOf(resolveEntityType(type, []));
    const records = (world.records[type.slug] ?? []).filter((record) => !isArchived(record));
    return withParts(
      fields,
      records,
      records.flatMap((record) =>
        datedItemsOf(fields, record, range, today).map((item) => ({ ...item, title: oneLineIn(world, type, record), made: record.createdAt, ...linkedIn(world, fields, records, item) })),
      ),
    );
  });
  return Response.json({ items: named.toSorted(datedOrder) });
}

function linkedIn(world: RecordsAndLists, fields: DatedFields, holders: readonly EntityRecord[], item: Pick<UnnamedDatedItem, "id" | "series" | "routine">): { linked?: DatedLinked } {
  const holderId = linkHolder(fields, item);
  const holder = holders.find((record) => record.id === holderId);
  const [first, ...more] = holder && fields.links ? readRecordLinks(holder.values[fields.links.key]) : [];
  const type = first && linkableTypeOf(first.type);
  const record = type && (world.records[type.slug] ?? []).find((candidate) => candidate.id === first.id);
  return type && record ? { linked: { title: oneLineIn(world, type, record), more: more.length } } : {};
}

function todayRoute(world: RecordsAndLists, params: URLSearchParams): Response {
  const today = params.get("today") ?? "";
  const span = { from: today, to: today, timeZone: params.get("timeZone") ?? "UTC", weekStart: weekStartSent(params.get("weekStart")) };
  const fields = datedFieldsOf(resolveEntityType(blockType, []));
  const records = (world.records[blockType.slug] ?? []).filter((record) => !isArchived(record));
  const found = withParts(
    fields,
    records,
    records.flatMap((record) => datedItemsOf(fields, record, span, today).map((item) => ({ ...item, made: record.createdAt }))),
  );
  const { items, total } = todayCut(found, Number(params.get("show")), span.timeZone);
  const titled = items.flatMap((item) => {
    const record = records.find((candidate) => candidate.id === item.id);
    return record ? [{ ...item, title: oneLineIn(world, blockType, record), ...linkedIn(world, fields, records, item) }] : [];
  });
  return Response.json({ items: titled, total } satisfies TodayCut);
}

function search(world: RecordsAndLists, params: URLSearchParams): Response {
  const { records } = world;
  const term = (params.get("q") ?? "").trim().toLowerCase();
  const named = (params.get("types") ?? "").split(",").filter((slug) => slug !== "");
  const types = searchTypes.filter((type) => (named.length === 0 ? type.capabilities.linkable : named.includes(type.slug)));
  const hits = types.flatMap((type) =>
    (records[type.slug] ?? []).flatMap((record) => {
      const title = titleIn(world, type, record).toLowerCase();
      const rank = nameRank(title, term);
      return rank === null ? [] : [{ type: type.slug, record: withRelated(record, world, type), title, rank }];
    }),
  );
  const found = hits.sort((a, b) => a.rank - b.rank || a.title.localeCompare(b.title));
  const offset = Number(params.get("offset") ?? 0);
  const limit = Number(params.get("limit") ?? 20);
  return Response.json(found.slice(offset, offset + limit).map(({ type, record }) => ({ type, record, named: true })));
}
