import { type Option, optionLists, organizationType } from "@jobtracker/shared";
import { renderHook, waitFor } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { fakeCustomFieldsApi, testCustomField } from "../custom-fields/fake-api";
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

  // The search cache is keyed by the context and the fields, so they must survive a render.
  rerender();
  expect(result.current.data?.context).toBe(data?.context);
  expect(result.current.data?.fields).toBe(data?.fields);
});
