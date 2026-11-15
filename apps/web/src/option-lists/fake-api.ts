import { type Option, type OptionListDefinition, type OptionListSave, optionListColorKey, type UserOptionList, userListDefinition } from "@jobtracker/shared";
import { type Mock, vi } from "vitest";

export function testId(n: number): string {
  return `0190a1b2-0000-7000-8000-${String(n).padStart(12, "0")}`;
}

export const testPalette: Option[] = ["Gray", "Red", "Blue"].map((name, index) => ({
  id: testId(index + 1),
  name,
  position: index,
  color: ["#6b7280", "#ef4444", "#3b82f6"][index] as string,
  extras: {},
}));

interface FakeOptionListsApi {
  fetch: Mock<(url: string, init?: RequestInit) => Promise<Response>>;
  lists: Record<string, Option[]>;
  saves: { slug: string; body: OptionListSave }[];
  settings: Record<string, unknown>;
  userLists: UserOptionList[];
  // When set, the next list delete is refused with this message.
  refuseDelete: string | null;
}

export function fakeOptionListsApi(
  definitions: readonly OptionListDefinition[],
  lists: Record<string, Option[]>,
  usages: Record<string, number> = {},
  clearable = false,
): FakeOptionListsApi {
  const saves: FakeOptionListsApi["saves"] = [];
  let nextId = 100;
  let nextChange = 1;
  const change = (label: string) => ({ id: `change-${nextChange++}`, label });
  const settings: Record<string, unknown> = Object.fromEntries(
    definitions.filter((list) => list.color === "palette").map((list) => [optionListColorKey(list.slug), true]),
  );

  const userLists: UserOptionList[] = [];
  const refusal: { refuseDelete: string | null } = { refuseDelete: null };

  const fetch = vi.fn(async (url: string, init?: RequestInit) => {
    const method = init?.method ?? "GET";
    if (url === "/api/settings") {
      if (method === "PATCH") Object.assign(settings, JSON.parse(String(init?.body)));
      return Response.json(method === "PATCH" ? { data: settings, change: change("Changed setting") } : settings);
    }
    const usageMatch = url.match(/^\/api\/option-lists\/([^/]+)\/([^/]+)\/usages$/);
    if (method === "GET" && usageMatch) return Response.json({ count: usages[usageMatch[2] as string] ?? 0, clearable });

    if (url === "/api/option-lists" && method === "GET") return Response.json(userLists);
    if (url === "/api/option-lists" && method === "POST") {
      const { title } = JSON.parse(String(init?.body));
      if ([...definitions, ...userLists.map(userListDefinition)].some((list) => list.title.toLowerCase() === title.toLowerCase())) {
        return Response.json({ message: "A list with this name exists." }, { status: 409 });
      }
      const created: UserOptionList = { id: testId(nextId++), title, colored: false };
      userLists.push(created);
      lists[created.id] = [];
      return Response.json({ data: created, change: change(`Added list “${title}”`) });
    }

    const listMatch = url.match(/^\/api\/option-lists\/([^/]+)$/);
    const userList = userLists.find((list) => list.id === listMatch?.[1]);
    if (userList && method === "PATCH") {
      Object.assign(userList, JSON.parse(String(init?.body)));
      return Response.json({ data: userList, change: change(`Edited list “${userList.title}”`) });
    }
    if (userList && method === "DELETE") {
      if (refusal.refuseDelete) return Response.json({ message: refusal.refuseDelete }, { status: 409 });
      userLists.splice(userLists.indexOf(userList), 1);
      return Response.json({ data: userList, change: change(`Deleted list “${userList.title}”`) });
    }
    const definition = userList ? userListDefinition(userList) : definitions.find((list) => list.slug === listMatch?.[1]);
    if (!listMatch || !definition) return Response.json({ message: "not found" }, { status: 404 });
    const slug = definition.slug;
    const current = lists[slug] ?? [];

    if (method === "GET") return Response.json(current);
    if (method === "POST") {
      const { name } = JSON.parse(String(init?.body));
      const palette = lists.palette ?? [];
      const option: Option = {
        id: testId(nextId++),
        name,
        position: current.length,
        color: palette[current.length % palette.length]?.id ?? "",
        extras: {},
      };
      lists[slug] = [...current, option];
      return Response.json({ data: option, change: change(`Added “${name}”`) });
    }
    if (method === "PUT") {
      const body = JSON.parse(String(init?.body)) as OptionListSave;
      saves.push({ slug, body });
      const deleted = current.find((option) => body.deleted.length === 1 && option.id === body.deleted[0]);
      lists[slug] = body.options.map((draft, position) => ({
        id: draft.id ?? testId(nextId++),
        name: draft.name,
        position,
        color: draft.color,
        extras: draft.extras,
      }));
      const label = deleted ? `Deleted “${deleted.name}”` : `Edited ${definition.title}`;
      return Response.json({ data: lists[slug], change: change(label) });
    }
    return Response.json({ message: "not found" }, { status: 404 });
  });

  return {
    fetch,
    lists,
    saves,
    settings,
    userLists,
    get refuseDelete() {
      return refusal.refuseDelete;
    },
    set refuseDelete(message: string | null) {
      refusal.refuseDelete = message;
    },
  };
}
