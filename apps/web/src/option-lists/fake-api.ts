import {
  changeLabel,
  copy,
  extrasDefaults,
  listName,
  listTitleTaken,
  nextColor,
  optionNameTaken,
  parseOptionCreate,
  type Option,
  type OptionListDefinition,
  type OptionListSave,
  type OptionUsers,
  type SettingKey,
  type Settings,
  settingDefinitions,
  settingsPairErrors,
  type UserOptionList,
  userListDefinition,
} from "@nextrole/shared";
import { type Mock, vi } from "vitest";
import { noNotifications } from "../notifications/fake-api";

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
  refuseDelete: string | null;
}

export function fakeOptionListsApi(
  definitions: readonly OptionListDefinition[],
  lists: Record<string, Option[]>,
  usages: Record<string, number | OptionUsers> = {},
  clearable = false,
): FakeOptionListsApi {
  const saves: FakeOptionListsApi["saves"] = [];
  let nextId = 100;
  let nextChange = 1;
  const change = (label: string) => ({ id: `change-${nextChange++}`, label });
  const settings: Record<string, unknown> = {};

  const userLists: UserOptionList[] = [];
  const refusal: { refuseDelete: string | null } = { refuseDelete: null };

  const fetch = vi.fn(async (url: string, init?: RequestInit) => {
    const method = init?.method ?? "GET";
    if (url.startsWith("/api/notifications?")) return Response.json(noNotifications);
    if (url === "/api/settings") {
      if (method !== "PATCH") return Response.json(settings);
      const patch = JSON.parse(String(init?.body));
      const errors = settingsPairErrors({ ...settings, ...patch } as Settings, Object.keys(patch));
      const [message] = Object.values(errors);
      if (message) return Response.json({ message, errors }, { status: 400 });
      Object.assign(settings, patch);
      const labels = (Object.keys(patch) as SettingKey[]).map((key) => settingDefinitions[key].label);
      return Response.json({ data: settings, change: change(changeLabel.changedWhole({ text: labels.join(", "), user: false }, "changed")) });
    }
    const usageMatch = url.match(/^\/api\/option-lists\/([^/]+)\/([^/]+)\/usages$/);
    if (method === "GET" && usageMatch) {
      const users = usages[usageMatch[2] as string] ?? 0;
      return Response.json({ ...(typeof users === "number" ? { records: users, links: 0, history: 0, profile: false } : users), clearable });
    }

    if (url === "/api/option-lists" && method === "GET") return Response.json(userLists);
    if (url === "/api/option-lists" && method === "POST") {
      const { title } = JSON.parse(String(init?.body));
      if ([...definitions, ...userLists.map(userListDefinition)].some((list) => list.title.toLowerCase() === title.toLowerCase())) {
        return Response.json({ message: listTitleTaken, errors: { title: listTitleTaken } }, { status: 409 });
      }
      const created: UserOptionList = { id: testId(nextId++), title, colored: false };
      userLists.push(created);
      lists[created.id] = [];
      return Response.json({ data: created, change: change(changeLabel.added(copy.terms.list, title)) });
    }

    const listMatch = url.match(/^\/api\/option-lists\/([^/]+)$/);
    const userList = userLists.find((list) => list.id === listMatch?.[1]);
    if (userList && method === "PATCH") {
      const patch = JSON.parse(String(init?.body));
      const label = changeLabel.listPatched(userList, patch);
      Object.assign(userList, patch);
      return Response.json({ data: userList, change: change(label) });
    }
    if (userList && method === "DELETE") {
      if (refusal.refuseDelete) return Response.json({ message: refusal.refuseDelete }, { status: 409 });
      userLists.splice(userLists.indexOf(userList), 1);
      return Response.json({ data: userList, change: change(changeLabel.deleted(copy.terms.list, userList.title)) });
    }
    const definition = userList ? userListDefinition(userList) : definitions.find((list) => list.slug === listMatch?.[1]);
    if (!listMatch || !definition) return Response.json({ message: copy.common.notFoundError }, { status: 404 });
    const slug = definition.slug;
    const current = lists[slug] ?? [];

    if (method === "GET") return Response.json(current.toSorted((a, b) => a.position - b.position));
    if (method === "POST") {
      const created = parseOptionCreate(definition, JSON.parse(String(init?.body)));
      if (!created.ok) return Response.json({ message: created.message }, { status: 400 });
      const { name, color, extras = extrasDefaults(definition) } = created.value;
      if (current.some((option) => option.name.toLowerCase() === name.toLowerCase())) {
        return Response.json({ message: optionNameTaken(definition, name) }, { status: 409 });
      }
      const option: Option = {
        id: testId(nextId++),
        name,
        position: current.length,
        color:
          color ??
          nextColor(
            (lists.palette ?? []).map((one) => one.id),
            current.map((one) => one.color),
          ) ??
          "",
        extras,
      };
      lists[slug] = [...current, option];
      return Response.json({ data: option, change: change(changeLabel.addedTo(name, listName(definition))) });
    }
    if (method === "PUT") {
      const body = JSON.parse(String(init?.body)) as OptionListSave;
      saves.push({ slug, body });
      const label = changeLabel.optionsSaved(definition, current, body);
      lists[slug] = body.options.map((draft, position) => ({
        id: draft.id ?? testId(nextId++),
        name: draft.name,
        position,
        color: draft.color,
        extras: draft.extras,
      }));

      return Response.json({ data: lists[slug], change: change(label) });
    }
    return Response.json({ message: copy.common.notFoundError }, { status: 404 });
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
