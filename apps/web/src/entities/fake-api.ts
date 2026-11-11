import { type EntityRecord, emptyEntityValues, entityTitle, entityTypes } from "@jobtracker/shared";
import { type Mock, vi } from "vitest";
import { testId } from "../option-lists/fake-api";

type Fetch = (url: string, init?: RequestInit) => Promise<Response>;

interface FakeEntitiesApi {
  fetch: Mock<Fetch>;
  records: Record<string, EntityRecord[]>;
  writes: { method: string; url: string; body: unknown }[];
}

export function testRecord(n: number, values: EntityRecord["values"]): EntityRecord {
  return { id: testId(n), createdAt: "2026-11-11T09:00:00.000Z", updatedAt: "2026-11-11T09:00:00.000Z", values };
}

// A stand-in for the entity api: records by slug, writes recorded, reference counts by id. Other urls go to `fallback`.
export function fakeEntitiesApi(
  records: Record<string, EntityRecord[]>,
  fallback: Fetch,
  references: Record<string, number> = {},
): FakeEntitiesApi {
  const writes: FakeEntitiesApi["writes"] = [];
  let nextId = 500;
  let nextChange = 1;

  const fetch = vi.fn(async (url: string, init?: RequestInit) => {
    const match = url.match(/^\/api\/entities\/([^/]+)(?:\/([^/]+))?(\/references)?$/);
    if (!match) return fallback(url, init);
    const [, slug = "", id, referencesPath] = match;
    const method = init?.method ?? "GET";
    const list = records[slug] ?? [];
    const type = entityTypes.find((candidate) => candidate.slug === slug);
    if (!type) return Response.json({ message: `There is no entity type ${slug}.` }, { status: 404 });
    const singular = type.labels.singular;
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    const change = (verb: string, record: EntityRecord) => ({
      id: `change-${nextChange++}`,
      label: `${verb} ${singular} "${entityTitle(type, record.values)}"`,
    });
    if (method !== "GET") writes.push({ method, url, body });

    if (!id) {
      if (method === "GET") return Response.json(list);
      const values = { ...emptyEntityValues(type), ...body };
      const record = testRecord(nextId++, values);
      records[slug] = [...list, record];
      return Response.json({ data: record, change: change("Added", record) });
    }
    const record = list.find((candidate) => candidate.id === id);
    if (!record) return Response.json({ message: `There is no such ${singular}.` }, { status: 404 });
    if (referencesPath) return Response.json({ count: references[id] ?? 0 });
    if (method === "GET") return Response.json(record);
    if (method === "PATCH") {
      const updated = { ...record, values: { ...record.values, ...body } };
      records[slug] = list.map((candidate) => (candidate.id === id ? updated : candidate));
      return Response.json({ data: updated, change: change("Edited", updated) });
    }
    records[slug] = list.filter((candidate) => candidate.id !== id);
    return Response.json({ data: record, change: change("Deleted", record) });
  });

  return { fetch, records, writes };
}
