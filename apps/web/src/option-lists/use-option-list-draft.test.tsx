import { copy, optionLists, paletteList } from "@nextrole/shared";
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
      if (init?.method === "PUT" && ++puts === 2) return Promise.resolve(Response.json({ message: copy.server.optionLists.changedError(paletteList.title) }, { status: 409 }));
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

  let outcomes: PromiseSettledResult<string | null>[] = [];
  await act(async () => {
    outcomes = await Promise.allSettled([
      result.current.update(idOf(0), { name: "Ash" }),
      result.current.update(idOf(1), { name: "Rose" }),
      result.current.update(idOf(2), { name: "Navy" }),
    ]);
  });

  expect(outcomes.map((outcome) => outcome.status)).toEqual(["fulfilled", "rejected", "fulfilled"]);
  expect(result.current.rows.map((row) => row.name)).toEqual(["Ash", "Red", "Navy"]);
  expect(api.saves.map((save) => save.body.options.map((option) => option.name))).toEqual([
    ["Ash", "Red", "Blue"],
    ["Ash", "Red", "Navy"],
  ]);
});

test("a save whose refetch fails shows what it saved, and the next save builds on that", async () => {
  let saved = false;
  vi.stubGlobal(
    "fetch",
    vi.fn((url: string, init?: RequestInit) => {
      const method = init?.method ?? "GET";
      if (method === "PUT") saved = true;
      if (method === "GET" && saved) return Promise.resolve(Response.json({ message: "The server is busy." }, { status: 500 }));
      return api.fetch(url, init);
    }),
  );
  const { result } = renderHook(() => useOptionListDraft(paletteList), { wrapper });
  await waitFor(() => expect(result.current.rows).toHaveLength(3));

  await act(async () => {
    await result.current.update(idOf(0), { name: "Ash" });
  });
  expect(result.current.rows.map((row) => row.name)).toEqual(["Ash", "Red", "Blue"]);

  await act(async () => {
    await result.current.update(idOf(1), { name: "Rose" });
  });
  expect(result.current.rows.map((row) => row.name)).toEqual(["Ash", "Rose", "Blue"]);
  expect(api.lists.palette?.map((option) => option.name)).toEqual(["Ash", "Rose", "Blue"]);
});
