import {
  changeLabel,
  copy,
  type CustomFieldDefinition,
  type CustomFieldDraft,
  type CustomFieldLoss,
  entityTypeOf,
  isBuiltInList,
  type UserOptionList,
} from "@nextrole/shared";
import { type Mock, vi } from "vitest";
import { testId } from "../option-lists/fake-api";
import type { CustomFieldListing } from "./api";

type Fetch = (url: string, init?: RequestInit) => Promise<Response>;

interface FakeCustomFieldsApi {
  fetch: Mock<Fetch>;
  definitions: CustomFieldListing[];
  // What a preview answers, by the patch it is asked about.
  losses: (patch: Record<string, unknown>) => CustomFieldLoss[];
  // When set, the next PATCH is refused with this status and message.
  refuse: { status: number; message: string } | null;
}

type CustomFieldInput = CustomFieldDefinition extends infer D ? (D extends unknown ? Omit<D, "id" | "position" | "showInTable"> & { showInTable?: boolean } : never) : never;

export function testCustomField(n: number, definition: CustomFieldInput): CustomFieldListing {
  return { id: testId(900 + n), position: n, showInTable: false, filled: 0, ...definition } as CustomFieldListing;
}

export function fakeCustomFieldsApi(definitions: CustomFieldListing[], fallback: Fetch): FakeCustomFieldsApi {
  const api: FakeCustomFieldsApi = { fetch: vi.fn(), definitions, losses: () => [], refuse: null };
  let nextId = 950;
  let nextChange = 1;
  const change = (label: string) => ({ id: `field-change-${nextChange++}`, label });

  api.fetch = vi.fn(async (url: string, init?: RequestInit) => {
    const match = url.match(/^\/api\/custom-fields(?:\/([^/?]+))?(\/preview)?(?:\?entityType=(.+))?$/);
    if (!match) return fallback(url, init);
    const [, id, preview, entityType] = match;
    const method = init?.method ?? "GET";
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;

    if (preview) {
      const { timeZone: _, ...patch } = body;
      return Response.json({ lost: api.losses(patch) });
    }
    if (method === "GET") return Response.json(api.definitions.filter((definition) => !entityType || definition.entityType === entityType));
    if (method === "POST") {
      const created = { id: testId(nextId++), position: api.definitions.length, filled: 0, ...(body as CustomFieldDraft & { entityType: string }) } as CustomFieldListing;
      api.definitions = [...api.definitions, created];
      return Response.json({ data: created, change: change(changeLabel.added(copy.terms.field, created.label)) });
    }
    if (method === "PUT" && id === "order") {
      const ids = body.ids as string[];
      api.definitions = api.definitions.map((definition) => ({ ...definition, position: ids.includes(definition.id) ? ids.indexOf(definition.id) : definition.position }));
      const type = entityTypeOf(body.entityType);
      if (!type) return Response.json({ message: copy.server.pickRecordTypeError }, { status: 400 });
      const label = changeLabel.changedWhole({ text: copy.changes.typeFields(type.labels), user: false }, "reordered");
      return Response.json({ data: api.definitions.filter((definition) => definition.entityType === body.entityType), change: change(label) });
    }
    const current = api.definitions.find((definition) => definition.id === id);
    if (!current) return Response.json({ message: copy.server.fields.notFoundError }, { status: 404 });
    if (method === "PATCH") {
      if (api.refuse) return Response.json({ message: api.refuse.message }, { status: api.refuse.status });
      const { timeZone: _, lost: __, ...patch } = body;
      const asksUserList = typeof patch.list === "string" && !isBuiltInList(patch.list);
      const userLists = asksUserList ? ((await (await fallback("/api/option-lists")).json()) as UserOptionList[]) : [];
      const updated = { ...current, ...patch } as CustomFieldListing;
      api.definitions = api.definitions.map((definition) => (definition.id === id ? updated : definition));
      return Response.json({ data: updated, change: change(changeLabel.fieldPatched(current, updated, (id) => userLists.find((list) => list.id === id)?.title)) });
    }
    api.definitions = api.definitions.filter((definition) => definition.id !== id);
    return Response.json({ data: current, change: change(changeLabel.deleted(copy.terms.field, current.label)) });
  });
  return api;
}
