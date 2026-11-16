import { type Option, optionLists, stagesList } from "@nextrole/shared";
import { QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, renderHook, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { App } from "../App";
import { createQueryClient } from "../api/query-client";
import { useListChoices } from "./api";
import { fakeOptionListsApi, testId, testPalette } from "./fake-api";

const stage = (n: number, name: string, category: string): Option => ({
  id: testId(n),
  name,
  position: n - 60,
  color: testPalette[n % testPalette.length]?.id as string,
  extras: { category },
});

const stages = [stage(60, "Wishlist", "open"), stage(61, "Offer", "active"), stage(62, "Rejected", "lost")];

let api: ReturnType<typeof fakeOptionListsApi>;

beforeEach(() => {
  api = fakeOptionListsApi(optionLists, { palette: structuredClone(testPalette), stages: structuredClone(stages) }, { [testId(61)]: 2 });
  vi.stubGlobal("fetch", api.fetch);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
  window.history.replaceState(null, "", "/");
});

async function openStages() {
  window.history.replaceState(null, "", "/fields/stages");
  render(<App />);
  const section = await screen.findByRole("region", { name: "Stages" });
  await within(section).findAllByRole("textbox", { name: "Name" });
  return section;
}

test("the Stages section lists every Stage under one Category header, with no second title", async () => {
  const section = await openStages();

  expect(within(section).getAllByRole("textbox", { name: "Name" }).map((box) => (box as HTMLTextAreaElement).value)).toEqual(["Wishlist", "Offer", "Rejected"]);
  expect(within(section).getAllByText("Category", { exact: true })).toHaveLength(1);
  expect(within(section).getAllByRole("heading", { name: "Stages" })).toHaveLength(1);
});

test("each Stage's category is a menu named for its Stage, not a row of choices", async () => {
  const section = await openStages();

  const menu = within(section).getByRole("combobox", { name: "Category: Offer" });
  expect(menu.textContent).toBe("Active");
  expect(within(section).queryByRole("radiogroup")).toBeNull();
});

test("picking Won saves that Stage's category at once, with no toast", async () => {
  const section = await openStages();

  fireEvent.click(within(section).getByRole("combobox", { name: "Category: Offer" }));
  fireEvent.click(await screen.findByRole("option", { name: "Won" }));

  await waitFor(() => expect(api.saves).toHaveLength(1));
  expect(api.saves[0]).toMatchObject({ slug: "stages", body: { deleted: [] } });
  expect(api.saves[0]?.body.options[1]).toMatchObject({ id: testId(61), name: "Offer", extras: { category: "won" } });
  await waitFor(() => expect(within(section).getByRole("combobox", { name: "Category: Offer" }).textContent).toBe("Won"));
  expect(document.querySelector("[data-sonner-toast]")).toBeNull();
});

test("a touch on a category's choice never starts the row's long press, whose menu would open after", async () => {
  const section = await openStages();

  fireEvent.click(within(section).getByRole("combobox", { name: "Category: Offer" }));
  const won = await screen.findByRole("option", { name: "Won" });
  vi.useFakeTimers({ shouldAdvanceTime: true });
  fireEvent.pointerDown(won, { pointerType: "touch" });
  fireEvent.click(won);

  await waitFor(() => expect(api.saves).toHaveLength(1));
  // Past the long press's 700ms.
  act(() => vi.advanceTimersByTime(900));
  expect(screen.queryByRole("menu")).toBeNull();
});

test("deleting a Stage that records hold asks where they move, with no Clear", async () => {
  const section = await openStages();

  fireEvent.click(within(section).getByRole("button", { name: "Delete Offer" }));
  const dialog = await screen.findByRole("alertdialog", { name: "Delete “Offer”?" });
  fireEvent.click(within(dialog).getByRole("combobox", { name: "Replacement" }));

  expect((await screen.findAllByRole("option")).map((option) => option.textContent)).toEqual(["Wishlist", "Rejected"]);
  expect(api.saves).toEqual([]);
});

test("Stages is not a list a custom field can pick, nor is the Palette", async () => {
  const { result } = renderHook(() => useListChoices(), {
    wrapper: ({ children }) => <QueryClientProvider client={createQueryClient()}>{children}</QueryClientProvider>,
  });

  await waitFor(() => expect(result.current.userLists.isSuccess).toBe(true));
  const offered = result.current.choices.map((choice) => choice.value);
  expect(offered).not.toContain(stagesList.slug);
  expect(offered).not.toContain("palette");
  expect(offered).toContain("locations");
});
