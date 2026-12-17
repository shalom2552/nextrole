import { copy, optionLists, paletteList } from "@nextrole/shared";
import { QueryClientProvider, useQuery } from "@tanstack/react-query";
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
    outcomes = await Promise.allSettled([result.current.update(idOf(0), { name: "Ash" }), result.current.update(idOf(1), { name: "Rose" }), result.current.update(idOf(2), { name: "Navy" })]);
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

test("moveTo shows the new order at once and saves it as one PUT, before or after the option moved over", async () => {
  let answer: () => void = () => {};
  let held = false;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      if (init?.method === "PUT" && !held) {
        held = true;
        await new Promise<void>((resolve) => {
          answer = resolve;
        });
      }
      return api.fetch(url, init);
    }),
  );
  const { result } = renderHook(() => useOptionListDraft(paletteList), { wrapper });
  await waitFor(() => expect(result.current.rows).toHaveLength(3));

  let moved: Promise<void> = Promise.resolve();
  act(() => {
    moved = result.current.moveTo(idOf(0), idOf(1));
  });
  expect(result.current.rows.map((row) => row.name)).toEqual(["Red", "Gray", "Blue"]);
  await waitFor(() => expect(held).toBe(true));
  expect(api.saves).toHaveLength(0);
  await act(async () => {
    answer();
    await moved;
  });
  expect(api.saves.map((save) => save.body.options.map((option) => option.name))).toEqual([["Red", "Gray", "Blue"]]);

  await act(() => result.current.moveTo(idOf(2), idOf(1)));
  expect(api.saves.map((save) => save.body.options.map((option) => option.name))).toEqual([
    ["Red", "Gray", "Blue"],
    ["Blue", "Red", "Gray"],
  ]);
  expect(result.current.rows.map((row) => row.name)).toEqual(["Blue", "Red", "Gray"]);
});

test("a save that only reorders refetches the list alone; a rename refetches everything", async () => {
  vi.stubGlobal("fetch", vi.fn(api.fetch));
  const reads = vi.fn(async () => []);
  const { result } = renderHook(
    () => {
      useQuery({ queryKey: ["entities", "applications"], queryFn: reads });
      return useOptionListDraft(paletteList);
    },
    { wrapper },
  );
  await waitFor(() => expect(result.current.rows).toHaveLength(3));
  await waitFor(() => expect(reads).toHaveBeenCalledOnce());

  await act(() => result.current.moveTo(idOf(0), idOf(2)));
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  expect(reads).toHaveBeenCalledOnce();

  await act(async () => {
    await result.current.update(idOf(0), { name: "Ash" });
  });
  await waitFor(() => expect(reads).toHaveBeenCalledTimes(2));
});

test("an added option shows as one row from the press to the saved one, never two", async () => {
  vi.stubGlobal("fetch", vi.fn(api.fetch));
  const shown: string[][] = [];
  const { result } = renderHook(
    () => {
      const draft = useOptionListDraft(paletteList);
      shown.push(draft.rows.map((row) => row.name));
      return draft;
    },
    { wrapper },
  );
  await waitFor(() => expect(result.current.rows).toHaveLength(3));
  shown.length = 0;

  await act(() => result.current.add("Teal"));

  expect(result.current.rows.map((row) => [row.name, row.adding])).toEqual([
    ["Gray", undefined],
    ["Red", undefined],
    ["Blue", undefined],
    ["Teal", undefined],
  ]);
  expect(new Set(shown.map((names) => names.join()))).toEqual(new Set(["Gray,Red,Blue,Teal"]));
});
