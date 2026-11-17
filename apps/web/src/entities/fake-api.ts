import {
  changeLabel,
  quote,
  type ContactOrganizationLink,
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
} from "@nextrole/shared";
import { type Mock, vi } from "vitest";
import { testId } from "../option-lists/fake-api";

type Fetch = (url: string, init?: RequestInit) => Promise<Response>;

interface FakeEntitiesApi {
  fetch: Mock<Fetch>;
  records: Record<string, EntityRecord[]>;
  links: ContactOrganizationLink[];
  roles: LinkRole[];
  writes: { method: string; url: string; body: unknown }[];
}

type Records = Record<string, EntityRecord[]>;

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
function withRelated(record: EntityRecord, records: Records): EntityRecord {
  const all = new Map(Object.entries(records).flatMap(([slug, list]) => list.map((other) => [other.id, { slug, record: other }] as const)));
  const related: NonNullable<EntityRecord["related"]> = {};
  for (const value of Object.values(record.values)) {
    for (const id of Array.isArray(value) ? value : [value]) {
      const found = typeof id === "string" ? all.get(id) : undefined;
      const type = found && entityTypeOf(found.slug);
      if (found && type) related[id as string] = { id: found.record.id, title: titleIn(records, type, found.record) };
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
  links?: ContactOrganizationLink[];
  roles?: LinkRole[];
}

export function fakeEntitiesApi({ records, fallback, references = {}, links = [], roles = [] }: FakeEntitiesOptions): FakeEntitiesApi {
  const api: FakeEntitiesApi = { fetch: vi.fn(), records, links, roles, writes: [] };
  const { writes } = api;
  let nextId = 500;
  let nextChange = 1;
  const nextChangeId = () => `change-${nextChange++}`;

  const fetch = vi.fn(async (url: string, init?: RequestInit) => {
    if (url.startsWith("/api/search?")) return search(records, new URLSearchParams(url.slice("/api/search?".length)));
    if (url.startsWith("/api/mentions?")) return Response.json([]);
    if (url.startsWith(linksUrl)) return linkRoute(api, url, init, () => nextId++, nextChangeId);
    const match = url.match(/^\/api\/entities\/([^/]+)(?:\/([^/]+))?(\/references|\/duplicate)?$/);
    if (!match) return fallback(url, init);
    const [, slug = "", id, subPath] = match;
    const method = init?.method ?? "GET";
    const list = records[slug] ?? [];
    const type = entityTypeOf(slug);
    if (!type) return Response.json({ message: `There is no entity type ${slug}.` }, { status: 404 });
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    const change = (how: "added" | "edited" | "deleted", record: EntityRecord) => ({
      id: nextChangeId(),
      label: changeLabel[how](type.labels.singular.toLowerCase(), titleIn(records, type, record)),
    });
    if (method !== "GET") writes.push({ method, url, body });

    if (!id) {
      if (method === "GET") return Response.json(list.map((item) => withRelated(item, records)));
      const values = { ...emptyEntityValues(type), ...body };
      const record = testRecord(nextId++, values);
      records[slug] = [...list, record];
      return Response.json({ data: withRelated(record, records), change: change("added", record) });
    }
    const record = list.find((candidate) => candidate.id === id);
    if (!record) return Response.json({ message: `There is no such ${type.labels.singular}.` }, { status: 404 });
    if (subPath === "/duplicate") {
      if (!type.duplicate) return Response.json({ message: `${type.labels.plural} cannot be duplicated.` }, { status: 404 });
      const copy = testRecord(nextId++, { ...emptyEntityValues(type), ...(await startingValues(type, fallback)), ...duplicateValues(type, record.values) });
      records[slug] = [...list, copy];
      return Response.json({ data: withRelated(copy, records), change: change("added", copy) });
    }
    if (subPath === "/references") return Response.json({ removedFrom: 0, deleted: [], ...references[id] } satisfies EntityReferences);
    if (method === "GET") return Response.json(withRelated(record, records));
    if (method === "PATCH") {
      const updated = { ...record, values: { ...record.values, ...body } };
      records[slug] = list.map((candidate) => (candidate.id === id ? updated : candidate));
      return Response.json({ data: withRelated(updated, records), change: change("edited", updated) });
    }
    records[slug] = list.filter((candidate) => candidate.id !== id);
    return Response.json({ data: record, change: change("deleted", record) });
  });

  api.fetch = fetch;
  return api;
}

const linksUrl = "/api/links/contact-organizations";
const linkSides = { contact: "contacts", organization: "organizations" } as const;
type LinkSideName = keyof typeof linkSides;

const sideType = (side: LinkSideName) => entityTypeOf(linkSides[side]) as EntityType;

// Rows carry no subtitle; the real one is tested in the api.
function linkRoute(api: FakeEntitiesApi, url: string, init: RequestInit | undefined, nextNumber: () => number, changeId: () => string): Response {
  const { records } = api;
  const method = init?.method ?? "GET";
  const body = init?.body ? JSON.parse(String(init.body)) : undefined;
  const find = (side: LinkSideName, id: string) => (records[linkSides[side]] ?? []).find((record) => record.id === id);
  const titleOf = (side: LinkSideName, id: string) => {
    const record = find(side, id);
    return record ? titleIn(records, sideType(side), record) : "";
  };
  const roleOf = (id: string | null | undefined) => api.roles.find((role) => role.id === id) ?? null;
  const written = <T extends ContactOrganizationLink>(how: "linked" | "unlinked" | "role", link: T) => {
    const [contact, organization] = [titleOf("contact", link.contactId), titleOf("organization", link.organizationId)];
    const label = how === "role" ? changeLabel.linkChanged("role", contact, organization) : changeLabel[how](contact, organization);
    return { data: link, change: { id: changeId(), label } };
  };

  if (method === "GET") {
    const params = new URLSearchParams(url.slice(linksUrl.length + 1));
    const side: LinkSideName = params.has("contact") ? "contact" : "organization";
    const other: LinkSideName = side === "contact" ? "organization" : "contact";
    const id = params.get(side) ?? "";
    if (!find(side, id)) return Response.json({ message: `There is no such ${sideType(side).labels.singular}.` }, { status: 404 });
    const rows = api.links
      .filter((link) => (side === "contact" ? link.contactId : link.organizationId) === id)
      .map((link) => {
        const otherId = other === "contact" ? link.contactId : link.organizationId;
        return { ...link, other: { id: otherId, title: titleOf(other, otherId), subtitle: null } };
      })
      .sort((a, b) => a.other.title.localeCompare(b.other.title));
    return Response.json(rows);
  }

  api.writes.push({ method, url, body });
  if (method === "POST") {
    const sideId = (side: LinkSideName) => {
      const created = body[side === "contact" ? "newContact" : "newOrganization"];
      if (!created) return body[`${side}Id`] as string;
      const type = sideType(side);
      const record = testRecord(nextNumber(), { ...emptyEntityValues(type), [type.titleField]: created.name });
      records[type.slug] = [...(records[type.slug] ?? []), record];
      return record.id;
    };
    const link = { id: testId(nextNumber()), contactId: sideId("contact"), organizationId: sideId("organization"), role: roleOf(body.roleId) };
    if (api.links.some((other) => other.contactId === link.contactId && other.organizationId === link.organizationId)) {
      return Response.json({ message: `${quote(titleOf("contact", link.contactId))} is already linked to ${quote(titleOf("organization", link.organizationId))}.` }, { status: 409 });
    }
    api.links.push(link);
    const end = (side: LinkSideName, endId: string) => ({ id: endId, title: titleOf(side, endId), subtitle: null });
    return Response.json(written("linked", { ...link, contact: end("contact", link.contactId), organization: end("organization", link.organizationId) }));
  }

  const id = url.slice(linksUrl.length + 1);
  const link = api.links.find((candidate) => candidate.id === id);
  if (!link) return Response.json({ message: "There is no such link." }, { status: 404 });
  if (method === "PATCH") {
    if ("roleId" in body) link.role = roleOf(body.roleId);
    return Response.json(written("role", link));
  }
  api.links.splice(api.links.indexOf(link), 1);
  return Response.json(written("unlinked", link));
}

// Title only, exact match first, then by title; the real ranking is tested in the api.
function search(records: Records, params: URLSearchParams): Response {
  const term = (params.get("q") ?? "").trim().toLowerCase();
  const named = (params.get("types") ?? "").split(",").filter((slug) => slug !== "");
  const types = entityTypes.filter((type) => type.capabilities.linkable && (named.length === 0 || named.includes(type.slug)));
  const hits = types.flatMap((type) =>
    (records[type.slug] ?? []).map((record) => ({ type: type.slug, record: withRelated(record, records), title: titleIn(records, type, record).toLowerCase() })),
  );
  const found = hits
    .filter((hit) => hit.title.includes(term))
    .sort((a, b) => Number(b.title === term) - Number(a.title === term) || a.title.localeCompare(b.title));
  const offset = Number(params.get("offset") ?? 0);
  const limit = Number(params.get("limit") ?? 20);
  return Response.json(found.slice(offset, offset + limit).map(({ type, record }) => ({ type, record })));
}
