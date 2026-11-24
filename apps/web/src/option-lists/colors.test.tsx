import { locationsList, optionLists, organizationKindsList, type Option } from "@nextrole/shared";
import { renderHook, waitFor } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { WithQueries } from "../test-queries";
import { useOptionColors } from "./colors";
import { fakeOptionListsApi, testId, testPalette } from "./fake-api";

afterEach(() => {
  vi.unstubAllGlobals();
});

test("an option's color is its hex where its list shows colors, and none where it shows plain text", async () => {
  vi.stubGlobal("fetch", async () => Response.json([]));
  const { result } = renderHook(useOptionColors, { wrapper: WithQueries });

  await waitFor(() => expect(result.current("palette", "#3b82f6")).toBe("#3b82f6"));
  expect(result.current("0190a1b2-0000-7000-8000-000000000100", "red")).toBeUndefined();
});

test("a list with its Color switch on gives its options' hexes, a user list by its own switch and a built-in list by its setting; with it off, none", async () => {
  const api = fakeOptionListsApi(optionLists, { palette: structuredClone(testPalette) });
  const sizes = { id: testId(80), title: "Sizes", colored: true };
  const moods = { id: testId(81), title: "Moods", colored: false };
  api.userLists.push(sizes, moods);
  api.settings.organizationKindsColor = true;
  vi.stubGlobal("fetch", api.fetch);
  const [, red] = testPalette as [Option, Option];
  const { result } = renderHook(useOptionColors, { wrapper: WithQueries });

  await waitFor(() => expect(result.current(sizes.id, red.id)).toBe(red.color));
  await waitFor(() => expect(result.current(organizationKindsList.slug, red.id)).toBe(red.color));
  expect(result.current(moods.id, red.id)).toBeUndefined();
  expect(result.current(locationsList.slug, red.id)).toBeUndefined();
});
