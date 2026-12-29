import {
  changeLabel,
  copy,
  type CustomFieldDefinition,
  type CustomFieldDraft,
  type CustomFieldLoss,
  type CustomFieldSwitch,
  type CustomFieldSwitches,
  entityTypeOf,
  isBuiltInList,
  switchesOff,
  type UserOptionList,
} from "@nextrole/shared";
import { type Mock, vi } from "vitest";
import { testId } from "../option-lists/fake-api";

type Fetch = (url: string, init?: RequestInit) => Promise<Response>;

type TestCustomField = CustomFieldDefinition & { filled?: number };

const definitionOf = ({ filled: _, ...definition }: TestCustomField): CustomFieldDefinition => definition as CustomFieldDefinition;

interface FakeCustomFieldsApi {
  fetch: Mock<Fetch>;
  definitions: TestCustomField[];
  losses: (patch: Record<string, unknown>) => CustomFieldLoss[];
  refuse: { status: number; message: string } | null;
}

type CustomFieldInput = CustomFieldDefinition extends infer D ? (D extends unknown ? Omit<D, "id" | "position" | CustomFieldSwitch> & Partial<CustomFieldSwitches> : never) : never;

export function testCustomField(n: number, definition: CustomFieldInput): TestCustomField {
  return { id: testId(900 + n), position: n, ...switchesOff, ...definition } as TestCustomField;
}

export function fakeCustomFieldsApi(definitions: TestCustomField[], fallback: Fetch): FakeCustomFieldsApi {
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
    const ofType = (type: string | undefined) => api.definitions.filter((definition) => !type || definition.entityType === type);

    if (preview) {
      const { timeZone: _, ...patch } = body;
      return Response.json({ lost: api.losses(patch) });
    }
    if (method === "GET" && id === "filled") return Response.json(Object.fromEntries(ofType(entityType).map((definition) => [definition.id, definition.filled ?? 0])));
    if (method === "GET") return Response.json(ofType(entityType).map(definitionOf));
    if (method === "POST") {
      const created = { id: testId(nextId++), position: api.definitions.length, ...(body as CustomFieldDraft & { entityType: string }) } as TestCustomField;
      api.definitions = [...api.definitions, created];
      return Response.json({ data: definitionOf(created), change: change(changeLabel.added(copy.terms.field, created.label)) });
    }
    if (method === "PUT" && id === "order") {
      const ids = body.ids as string[];
      api.definitions = api.definitions.map((definition) => ({ ...definition, position: ids.includes(definition.id) ? ids.indexOf(definition.id) : definition.position }));
      const type = entityTypeOf(body.entityType);
      if (!type) return Response.json({ message: copy.server.pickRecordTypeError }, { status: 400 });
      const label = changeLabel.changedWhole({ text: copy.changes.typeFields(type.labels), user: false }, "reordered");
      return Response.json({ data: ofType(body.entityType).map(definitionOf), change: change(label) });
    }
    const current = api.definitions.find((definition) => definition.id === id);
    if (!current) return Response.json({ message: copy.server.fields.notFoundError }, { status: 404 });
    if (method === "PATCH") {
      if (api.refuse) return Response.json({ message: api.refuse.message }, { status: api.refuse.status });
      const { timeZone: _, lost: __, ...patch } = body;
      const asksUserList = typeof patch.list === "string" && !isBuiltInList(patch.list);
      const userLists = asksUserList ? ((await (await fallback("/api/option-lists")).json()) as UserOptionList[]) : [];
      const updated = { ...current, ...patch } as TestCustomField;
      const unlinked = (definition: TestCustomField): TestCustomField => {
        if (typeof patch.done !== "string" || definition.entityType !== current.entityType || definition.kind !== "list") return definition;
        const { done: _, ...rest } = definition;
        return rest;
      };
      api.definitions = api.definitions.map((definition) => (definition.id === id ? updated : unlinked(definition)));
      return Response.json({ data: definitionOf(updated), change: change(changeLabel.fieldPatched(current, updated, (id) => userLists.find((list) => list.id === id)?.title)) });
    }
    api.definitions = api.definitions.filter((definition) => definition.id !== id);
    return Response.json({ data: definitionOf(current), change: change(changeLabel.deleted(copy.terms.field, current.label)) });
  });
  return api;
}
