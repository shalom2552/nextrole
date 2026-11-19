import {
  applicationStageField,
  changeLabel,
  quote,
  contactOrganizationsLink,
  links as registeredLinks,
  type LinkDefinition,
  type LinkOf,
  linkIdKey,
  linkNewKey,
  linkRoleWord,
  linkSideNames,
  linkSideType,
  otherLinkSide,
  type EntityRecord,
  type EntityReferences,
  type LinkRole,
  type EntityType,
  duplicateValues,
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
  parseStageHistoryEntry,
  type StageHistoryEntry,
  stageHistoryEntryName,
} from "@nextrole/shared";
import { type Mock, vi } from "vitest";
import { testId } from "../option-lists/fake-api";

type Fetch = (url: string, init?: RequestInit) => Promise<Response>;

interface FakeEntitiesApi {
  fetch: Mock<Fetch>;
  records: Record<string, EntityRecord[]>;
  links: LinkOf[];
  roles: LinkRole[];
  writes: { method: string; url: string; body: unknown }[];
  // Each Application's entries, newest first; one at its Stage and creation time until a write adds more.
  stageHistory: Record<string, StageHistoryEntry[]>;
  lists: Record<string, Option[]>;
}

type Records = Record<string, EntityRecord[]>;

type RecordsAndLists = Pick<FakeEntitiesApi, "records" | "lists">;

function subtitleIn({ lists }: RecordsAndLists, type: EntityType, record: EntityRecord | undefined): string | null {
  const subtitle = record && recordIdentity(type, record).subtitle;
  if (subtitle?.field.kind === "singleOption") return lists[subtitle.field.list]?.find((option) => option.id === subtitle.value)?.name ?? null;
  return subtitle?.field.kind === "text" && typeof subtitle.value === "string" ? subtitle.value : null;
}

// A record's one-line name with its title read as `titleIn` reads it (`recordIdentity`).
const oneLineIn = (world: RecordsAndLists, type: EntityType, record: EntityRecord) =>
  recordIdentity(type, { values: record.values, title: titleIn(world.records, type, record), subtitleText: subtitleIn(world, type, record) }).oneLine;

// A title held by a relation is read from the record it names, as the real api does.
function titleIn(records: Records, type: EntityType, record: EntityRecord): string {
  const field = titleFieldOf(type);
  if (field?.kind !== "relation") return entityTitle(type, record);
  const id = record.values[type.titleField];
  const target = entityTypeOf(field.target);
  const named = (records[field.target] ?? []).find((other) => other.id === id);
  return target && named ? titleIn(records, target, named) : "";
}

// The records a record's values name by id, the way the real api fills `related`.
function withRelated(record: EntityRecord, world: RecordsAndLists): EntityRecord {
  const { records } = world;
  const all = new Map(Object.entries(records).flatMap(([slug, list]) => list.map((other) => [other.id, { slug, record: other }] as const)));
  const related: NonNullable<EntityRecord["related"]> = {};
  for (const value of Object.values(record.values)) {
    for (const id of Array.isArray(value) ? value : [value]) {
      const found = typeof id === "string" ? all.get(id) : undefined;
      const type = found && entityTypeOf(found.slug);
      if (found && type) related[id as string] = relatedRecord(type, { ...found.record, title: titleIn(records, type, found.record), subtitleText: subtitleIn(world, type, found.record) });
    }
  }
  const { related: _, ...rest } = record;
  return Object.keys(related).length > 0 ? { ...rest, related } : rest;
}

// A reset field starts where a create starts it: a required option on its list's first `initial` option, read through
// the option lists api as the real api reads its table.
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
  return { id: testId(n), createdAt: "2026-11-11T09:00:00.000Z", updatedAt: "2026-11-11T09:00:00.000Z", values };
}

interface FakeEntitiesOptions {
  records: Records;
  fallback: Fetch;
  references?: Record<string, Partial<EntityReferences>>;
  // The link `links` and `roles` are for; every other registered link serves none.
  link?: LinkDefinition;
  links?: LinkOf[];
  roles?: LinkRole[];
  stageHistory?: Record<string, StageHistoryEntry[]>;
  lists?: Record<string, Option[]>;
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
}: FakeEntitiesOptions): FakeEntitiesApi {
  const api: FakeEntitiesApi = { fetch: vi.fn(), records, links, roles, writes: [], stageHistory, lists };
  const { writes } = api;
  const stores = new Map<string, LinkStore>([...registeredLinks, link].map((each) => [each.slug, each.slug === link.slug ? api : { links: [], roles: [] }]));
  let nextId = 500;
  let nextChange = 1;
  const nextChangeId = () => `change-${nextChange++}`;

  const fetch = vi.fn(async (url: string, init?: RequestInit) => {
    if (url.startsWith("/api/search?")) return search(api, new URLSearchParams(url.slice("/api/search?".length)));
    if (url.startsWith("/api/mentions?")) return Response.json([]);
    const linked = [link, ...registeredLinks].find((candidate) => candidate.slug === url.match(/^\/api\/links\/([^/?]+)/)?.[1]);
    if (linked) {
      return linkRoute(api, stores.get(linked.slug) as LinkStore, linked, url, init, () => nextId++, nextChangeId);
    }
    const history = url.match(/^\/api\/entities\/applications\/([^/]+)\/stage-history(?:\/([^/]+))?$/);
    if (history) return stageHistoryRoute(api, history[1] as string, history[2], init, () => nextId++, nextChangeId);
    const bulk = init?.method === "POST" && url.match(/^\/api\/entities\/([^/]+)\/(delete|references)$/);
    if (bulk) return bulkRoute(api, bulk[1] as string, bulk[2] as "delete" | "references", JSON.parse(String(init?.body)), references, nextChangeId);
    const match = url.match(/^\/api\/entities\/([^/]+)(?:\/([^/]+))?(\/references|\/duplicate)?$/);
    if (!match) return fallback(url, init);
    const [, slug = "", id, subPath] = match;
    const method = init?.method ?? "GET";
    const list = records[slug] ?? [];
    const type = entityTypeOf(slug);
    if (!type) return Response.json({ message: `There is no entity type ${slug}.` }, { status: 404 });
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    const change = (how: "added" | "edited" | "deleted" | "duplicated", record: EntityRecord) => ({
      id: nextChangeId(),
      label: changeLabel[how](type.labels.singular.toLowerCase(), oneLineIn(api, type, record)),
    });
    if (method !== "GET") writes.push({ method, url, body });

    if (!id) {
      if (method === "GET") return Response.json(list.map((item) => withRelated(item, api)));
      if (method === "PATCH") return bulkSet(api, type, body, () => nextId++, nextChangeId);
      const values = { ...emptyEntityValues(type), ...body };
      const record = testRecord(nextId++, values);
      records[slug] = [...list, record];
      return Response.json({ data: withRelated(record, api), change: change("added", record) });
    }
    const record = list.find((candidate) => candidate.id === id);
    if (!record) return Response.json({ message: `There is no such ${type.labels.singular}.` }, { status: 404 });
    if (subPath === "/duplicate") {
      if (!type.duplicate) return Response.json({ message: `${type.labels.plural} cannot be duplicated.` }, { status: 404 });
      const copy = testRecord(nextId++, { ...emptyEntityValues(type), ...(await startingValues(type, fallback)), ...duplicateValues(type, record.values) });
      records[slug] = [...list, copy];
      return Response.json({ data: withRelated(copy, api), change: change("duplicated", copy) });
    }
    if (subPath === "/references") return Response.json({ removedFrom: 0, deleted: [], ...references[id] } satisfies EntityReferences);
    if (method === "GET") return Response.json(withRelated(record, api));
    if (method === "PATCH") {
      const updated = { ...record, values: { ...record.values, ...body } };
      noteStage(api, type, record, body, () => nextId++);
      records[slug] = list.map((candidate) => (candidate.id === id ? updated : candidate));
      return Response.json({ data: withRelated(updated, api), change: change("edited", updated) });
    }
    records[slug] = list.filter((candidate) => candidate.id !== id);
    return Response.json({ data: record, change: change("deleted", record) });
  });

  api.fetch = fetch;
  return api;
}

// No grace window here: every Stage change adds an entry. The api's tests cover the window.
function noteStage(api: FakeEntitiesApi, type: EntityType, record: EntityRecord, values: EntityRecord["values"], nextNumber: () => number) {
  if (type !== applicationType || !("stage" in values) || values.stage === record.values.stage) return;
  historyOf(api, record).unshift({ id: testId(nextNumber()), stageId: String(values.stage), enteredAt: new Date().toISOString() });
}

// Ids no longer there are left out, as the api leaves them.
function bulkSet(api: FakeEntitiesApi, type: EntityType, { ids, values }: { ids: string[]; values: EntityRecord["values"] }, nextNumber: () => number, changeId: () => string): Response {
  const list = api.records[type.slug] ?? [];
  const written: EntityRecord[] = [];
  api.records[type.slug] = list.map((record) => {
    if (!ids.includes(record.id)) return record;
    noteStage(api, type, record, values, nextNumber);
    const updated = { ...record, values: { ...record.values, ...values } };
    written.push(updated);
    return updated;
  });
  return Response.json({ data: written.map((record) => withRelated(record, api)), change: written.length === 0 ? null : { id: changeId(), label: countedLabel(api, type, written, "edited") } });
}

function countedLabel(api: FakeEntitiesApi, type: EntityType, records: readonly EntityRecord[], how: "edited" | "deleted"): string {
  const [one] = records;
  if (records.length === 1 && one) return changeLabel[how](type.labels.singular.toLowerCase(), oneLineIn(api, type, one));
  return changeLabel[how === "edited" ? "editedCount" : "deletedCount"](records.length, type.labels.plural.toLowerCase());
}

// The references of a set add up each record's; a record linked to two of the set counts twice, as the api counts it.
function bulkRoute(
  api: FakeEntitiesApi,
  slug: string,
  route: "delete" | "references",
  { ids }: { ids: string[] },
  references: Record<string, Partial<EntityReferences>>,
  changeId: () => string,
): Response {
  const type = entityTypeOf(slug);
  if (!type) return Response.json({ message: `There is no entity type ${slug}.` }, { status: 404 });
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
  const list = api.records[slug] ?? [];
  const gone = list.filter((record) => ids.includes(record.id));
  api.records[slug] = list.filter((record) => !ids.includes(record.id));
  return Response.json({ data: gone, change: gone.length === 0 ? null : { id: changeId(), label: countedLabel(api, type, gone, "deleted") } });
}

function historyOf(api: FakeEntitiesApi, application: EntityRecord): StageHistoryEntry[] {
  api.stageHistory[application.id] ??= [{ id: `${application.id}-first`, stageId: String(application.values.stage), enteredAt: application.createdAt }];
  return api.stageHistory[application.id] as StageHistoryEntry[];
}

const newestFirst = (a: StageHistoryEntry, b: StageHistoryEntry) => b.enteredAt.localeCompare(a.enteredAt) || b.id.localeCompare(a.id);

function stageHistoryRoute(api: FakeEntitiesApi, applicationId: string, entryId: string | undefined, init: RequestInit | undefined, nextNumber: () => number, changeId: () => string): Response {
  const method = init?.method ?? "GET";
  const body = init?.body ? JSON.parse(String(init.body)) : undefined;
  const list = api.records[applicationType.slug] ?? [];
  const application = list.find((record) => record.id === applicationId);
  if (!application) return Response.json({ message: "There is no such Application." }, { status: 404 });
  const entries = historyOf(api, application);
  if (method === "GET") return Response.json(entries);
  api.writes.push({ method, url: `/api/entities/applications/${applicationId}/stage-history${entryId ? `/${entryId}` : ""}`, body });

  const entry = entries.find((candidate) => candidate.id === entryId);
  if (method !== "POST" && !entry) return Response.json({ message: "This Stage history entry was deleted. Reload the page." }, { status: 404 });
  if (method === "DELETE") {
    if (entries.length === 1) return Response.json({ message: "An Application always has a Stage, so its only Stage history entry can't be deleted." }, { status: 409 });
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
  // The real label names the Stage; the fake has no option names, so it gives the id.
  const name = oneLineIn(api, applicationType, synced);
  const entryName = { text: stageHistoryEntryName, user: false };
  const label =
    synced.values.stage !== application.values.stage
      ? changeLabel.nowIs({ text: applicationStageField.label, user: false }, name, String(synced.values.stage))
      : method === "PATCH"
        ? changeLabel.changed(entryName, name)
        : changeLabel.partOf(entryName, name, method === "POST" ? "added" : "deleted");
  return Response.json({ data: { entries, record: withRelated(synced, api) }, change: { id: changeId(), label } });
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
    return record ? titleIn(records, linkSideType(link, side), record) : "";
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
    const label = how === "role" ? changeLabel.linkChanged(linkRoleWord(link), from, to) : changeLabel[how](from, to);
    return { data: row, change: { id: changeId(), label } };
  };

  if (method === "GET") {
    const params = new URLSearchParams(url.slice(linksUrl.length + 1));
    const side = params.has(first) ? first : second;
    const other = otherLinkSide(link, side);
    const id = params.get(side) ?? "";
    if (!find(side, id)) return Response.json({ message: `There is no such ${linkSideType(link, side).labels.singular}.` }, { status: 404 });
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
      return Response.json({ message: `${quote(titleOf(first, idOf(row, first)))} is already linked to ${quote(titleOf(second, idOf(row, second)))}.` }, { status: 409 });
    }
    store.links.push(row);
    return Response.json(written("linked", { ...row, [first]: end(first, row), [second]: end(second, row) }));
  }

  const id = url.slice(linksUrl.length + 1);
  const row = store.links.find((candidate) => candidate.id === id);
  if (!row) return Response.json({ message: "There is no such link." }, { status: 404 });
  if (method === "PATCH") {
    if ("roleId" in body) row.role = roleOf(body.roleId);
    return Response.json(written("role", row));
  }
  store.links.splice(store.links.indexOf(row), 1);
  return Response.json(written("unlinked", row));
}

// Title only, exact match first, then by title; the real ranking is tested in the api.
function search(world: RecordsAndLists, params: URLSearchParams): Response {
  const { records } = world;
  const term = (params.get("q") ?? "").trim().toLowerCase();
  const named = (params.get("types") ?? "").split(",").filter((slug) => slug !== "");
  const types = entityTypes.filter((type) => type.capabilities.linkable && (named.length === 0 || named.includes(type.slug)));
  const hits = types.flatMap((type) =>
    (records[type.slug] ?? []).map((record) => ({ type: type.slug, record: withRelated(record, world), title: titleIn(records, type, record).toLowerCase() })),
  );
  const found = hits
    .filter((hit) => hit.title.includes(term))
    .sort((a, b) => Number(b.title === term) - Number(a.title === term) || a.title.localeCompare(b.title));
  const offset = Number(params.get("offset") ?? 0);
  const limit = Number(params.get("limit") ?? 20);
  return Response.json(found.slice(offset, offset + limit).map(({ type, record }) => ({ type, record })));
}
