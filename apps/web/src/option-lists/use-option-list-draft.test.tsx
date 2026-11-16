import { optionLists, paletteList } from "@jobtracker/shared";
import { QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { createQueryClient } from "../api/query-client";
import { fakeOptionListsApi, testPalette } from "./fake-api";
import { useOptionListDraft } from "./use-option-list-draft";

let api: ReturnType<typeof fakeOptionListsApi>;
let puts: number;

beforeEach(() => {
  api = fakeOptionListsApi(optionLists, { palette: structuredClone(testPalette) });
  puts = 0;
  // The second save is refused, as the api refuses a list that changed since.
  vi.stubGlobal(
    "fetch",
    vi.fn((url: string, init?: RequestInit) => {
      if (init?.method === "PUT" && ++puts === 2) return Promise.resolve(Response.json({ message: "Palette changed since it was loaded." }, { status: 409 }));
      return api.fetch(url, init);
    }),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={createQueryClient()}>{children}</QueryClientProvider>;
}

const idOf = (index: number) => testPalette[index]?.id as string;

test("a save refused in the middle of the queue drops only its own edit, and the next builds on the saved list", async () => {
  const { result } = renderHook(() => useOptionListDraft(paletteList), { wrapper });
  await waitFor(() => expect(result.current.rows).toHaveLength(3));

  let outcomes: (string | null)[] = [];
  await act(async () => {
    outcomes = await Promise.all([
      result.current.update(idOf(0), { name: "Ash" }),
      result.current.update(idOf(1), { name: "Rose" }),
      result.current.update(idOf(2), { name: "Navy" }),
    ]);
  });

  expect(outcomes).toEqual([null, expect.any(String), null]);
  expect(result.current.rows.map((row) => row.name)).toEqual(["Ash", "Red", "Navy"]);
  expect(api.saves.map((save) => save.body.options.map((option) => option.name))).toEqual([
    ["Ash", "Red", "Blue"],
    ["Ash", "Red", "Navy"],
  ]);
});
