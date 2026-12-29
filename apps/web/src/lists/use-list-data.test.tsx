import { type Option, optionLists, organizationType } from "@nextrole/shared";
import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { fakeCustomFieldsApi, testCustomField } from "../custom-fields/fake-api";
import { useArchiveEntity } from "../entities/api";
import { fakeEntitiesApi, testRecord } from "../entities/fake-api";
import { fakeOptionListsApi, testId } from "../option-lists/fake-api";
import { WithQueries } from "../test-queries";
import { useListData } from "./use-list-data";

afterEach(() => {
  vi.unstubAllGlobals();
});

const option = (n: number, name: string): Option => ({ id: testId(n), name, position: n, color: "#6b7280", extras: {} });

const modeList = testId(77);
const modeUrl = `/api/option-lists/${modeList}`;
const mode = testCustomField(1, { entityType: "organizations", label: "Mode", kind: "list", list: modeList, several: false });

function stubApi() {
  const lists = fakeOptionListsApi(optionLists, { "organization-kinds": [option(1, "Employer")], locations: [option(2, "Berlin")] });
  const entities = fakeEntitiesApi({ records: { organizations: [testRecord(10, { name: "Acme" })] }, fallback: lists.fetch });
  const fields = fakeCustomFieldsApi([mode], entities.fetch);
  let release = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  const fetch = vi.fn(async (url: string, init?: RequestInit) => {
    if (url !== modeUrl) return fields.fetch(url, init);
    await held;
    return Response.json([option(3, "Remote")]);
  });
  vi.stubGlobal("fetch", fetch);
  return { fetch, release };
}

test("data waits for every option list the fields name, custom ones too", async () => {
  const { fetch, release } = stubApi();
  const { result, rerender } = renderHook(() => useListData(organizationType), { wrapper: WithQueries });

  await waitFor(() => expect(fetch).toHaveBeenCalledWith(modeUrl, expect.anything()));
  expect(result.current.data).toBeUndefined();

  release();
  await waitFor(() => expect(result.current.data).toBeDefined());
  const data = result.current.data;
  expect(data?.records.map((record) => record.values.name)).toEqual(["Acme"]);
  expect(data?.fields.map((field) => field.key)).toContain(mode.id);
  expect(data?.context.options("organization-kinds").map((item) => item.name)).toEqual(["Employer"]);
  expect(data?.context.options(modeList).map((item) => item.name)).toEqual(["Remote"]);

  rerender();
  expect(result.current.data?.context).toBe(data?.context);
  expect(result.current.data?.fields).toBe(data?.fields);
});

test("with Show Archived off the archived list is not asked for; on, the list holds live and archived records", async () => {
  const lists = fakeOptionListsApi(optionLists, { "organization-kinds": [], locations: [] });
  const old = { ...testRecord(11, { name: "Bolt" }), archivedAt: "2026-11-20T09:00:00.000Z" };
  const entities = fakeEntitiesApi({ records: { organizations: [testRecord(10, { name: "Acme" }), old] }, fallback: lists.fetch });
  vi.stubGlobal("fetch", fakeCustomFieldsApi([], entities.fetch).fetch);
  const asked = () => entities.fetch.mock.calls.map(([url]) => url);
  const { result, rerender } = renderHook(({ shown }) => useListData(organizationType, shown), { wrapper: WithQueries, initialProps: { shown: false } });

  await waitFor(() => expect(result.current.data).toBeDefined());
  expect(result.current.data?.records.map((record) => record.values.name)).toEqual(["Acme"]);
  expect(asked()).not.toContain("/api/entities/organizations?archived=true");

  rerender({ shown: true });
  await waitFor(() => expect(result.current.data?.records.map((record) => record.values.name)).toEqual(["Acme", "Bolt"]));
  expect(asked()).toContain("/api/entities/organizations?archived=true");
});

test("with Show Archived on a record being restored stays in the list while the write runs", async () => {
  const lists = fakeOptionListsApi(optionLists, { "organization-kinds": [], locations: [] });
  const old = { ...testRecord(11, { name: "Bolt" }), archivedAt: "2026-11-20T09:00:00.000Z" };
  const entities = fakeEntitiesApi({ records: { organizations: [testRecord(10, { name: "Acme" }), old] }, fallback: lists.fetch });
  const rest = fakeCustomFieldsApi([], entities.fetch).fetch;
  vi.stubGlobal("fetch", (url: string, init?: RequestInit) => (url.endsWith("/restore") ? new Promise(() => {}) : rest(url, init)));
  const { result } = renderHook(() => ({ list: useListData(organizationType, true), restore: useArchiveEntity(organizationType, false) }), { wrapper: WithQueries });
  await waitFor(() => expect(result.current.list.data?.records).toHaveLength(2));

  act(() => result.current.restore.mutate({ id: old.id, name: "Bolt" }));
  await waitFor(() => expect(result.current.restore.isPending).toBe(true));

  expect(result.current.list.data?.records.map((record) => record.values.name)).toEqual(["Acme", "Bolt"]);
});
