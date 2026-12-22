import { applicationType, copy, count, emptyEntityValues, list, type Option, optionLists, stagesList } from "@nextrole/shared";
import { QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from "@tanstack/react-router";
import { act, fireEvent, render, renderHook, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import { App } from "../App";
import { createQueryClient } from "../api/query-client";
import { Page } from "../components/Page";
import { stageCountsPath } from "../applications/stage-counts-api";
import { fakeEntitiesApi, testRecord } from "../entities/fake-api";
import { useListChoices } from "./api";
import { UndoProvider } from "../undo/undo";
import { fakeOptionListsApi, testId, testPalette } from "./fake-api";
import { StagesSection } from "./StagesSection";

const stage = (n: number, name: string, category: string): Option => ({
  id: testId(n),
  name,
  position: n - 60,
  color: testPalette[n % testPalette.length]?.id as string,
  extras: { category },
});

const stages = [stage(60, "Wishlist", "open"), stage(61, "Offer", "active"), stage(62, "Rejected", "lost")];

const application = (n: number, stageId: string) => testRecord(n, { ...emptyEntityValues(applicationType), stage: stageId });
const applications = [application(1, testId(61)), application(2, testId(61)), application(3, testId(60))];

let api: ReturnType<typeof fakeOptionListsApi>;

beforeEach(() => {
  api = fakeOptionListsApi(optionLists, { palette: structuredClone(testPalette), stages: structuredClone(stages) }, { [testId(61)]: 2 });
  vi.stubGlobal("fetch", fakeEntitiesApi({ records: { applications: structuredClone(applications) }, fallback: api.fetch }).fetch);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
  window.history.replaceState(null, "", "/");
});

async function stagesShown() {
  const section = await screen.findByRole("region", { name: copy.optionLists.stages.title });
  await within(section).findAllByRole("textbox", { name: copy.optionLists.name });
  return section;
}

function openStages() {
  const router = createRouter({
    routeTree: createRootRoute({
      component: () => (
        <Page title={copy.optionLists.page.title} layout="collection">
          <StagesSection />
        </Page>
      ),
    }),
    history: createMemoryHistory(),
  });
  render(
    <QueryClientProvider client={createQueryClient()}>
      <UndoProvider>
        <TooltipProvider>
          <RouterProvider router={router} />
        </TooltipProvider>
      </UndoProvider>
    </QueryClientProvider>,
  );
  return stagesShown();
}

test("the Stages address lists every Stage under one Category header, with no second title, each category a menu named for its Stage", async () => {
  window.history.replaceState(null, "", "/fields/stages");
  render(<App />);
  const section = await stagesShown();

  expect(
    within(section)
      .getAllByRole("textbox", { name: copy.optionLists.name })
      .map((box) => (box as HTMLTextAreaElement).value),
  ).toEqual(["Wishlist", "Offer", "Rejected"]);
  expect(within(section).getAllByText(copy.optionLists.stages.categoryLabel, { exact: true })).toHaveLength(1);
  expect(within(section).getAllByRole("heading", { name: copy.optionLists.stages.title })).toHaveLength(1);
  const { sentence } = copy.optionLists.fixed.stageCategories;
  expect(within(section).getByText(copy.optionLists.stages.description(list([sentence.open, sentence.active, sentence.won, sentence.lost], "or")))).toBeDefined();
  const menu = within(section).getByRole("combobox", { name: `${copy.optionLists.stages.categoryLabel}: Offer` });
  expect(menu.textContent).toBe(copy.optionLists.fixed.stageCategories.active);
  expect(within(section).queryByRole("radiogroup")).toBeNull();
});

test("a touch on a category saves that Stage's category at once, with no toast, and never starts the row's long press, whose menu would open after", async () => {
  const section = await openStages();

  fireEvent.click(within(section).getByRole("combobox", { name: `${copy.optionLists.stages.categoryLabel}: Offer` }));
  const won = await screen.findByRole("option", { name: copy.optionLists.fixed.stageCategories.won });
  vi.useFakeTimers({ shouldAdvanceTime: true, toFake: ["setTimeout", "clearTimeout"] });
  fireEvent.pointerDown(won, { pointerType: "touch" });
  fireEvent.click(won);

  await waitFor(() => expect(api.saves).toHaveLength(1));
  expect(api.saves[0]).toMatchObject({ slug: "stages", body: { deleted: [] } });
  expect(api.saves[0]?.body.options[1]).toMatchObject({ id: testId(61), name: "Offer", extras: { category: "won" } });
  await waitFor(() => expect(within(section).getByRole("combobox", { name: `${copy.optionLists.stages.categoryLabel}: Offer` }).textContent).toBe(copy.optionLists.fixed.stageCategories.won));
  expect(document.querySelector("[data-sonner-toast]")).toBeNull();
  act(() => vi.advanceTimersByTime(900));
  expect(screen.queryByRole("menu")).toBeNull();
});

test("deleting a Stage that records hold asks where they move, with no Clear", async () => {
  const section = await openStages();

  fireEvent.click(within(section).getByRole("button", { name: copy.common.components.rowDelete.label("Offer") }));
  const dialog = await screen.findByRole("alertdialog", { name: copy.optionLists.deleteOption.confirmTitle("Offer") });
  fireEvent.click(within(dialog).getByRole("combobox", { name: copy.optionLists.deleteOption.replacementLabel }));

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

test("each Stage shows how many Applications sit in it, on a phone too, and no row repeats its name in a badge", async () => {
  const section = await openStages();

  expect(within(section).getAllByText(copy.terms.application.title.many, { exact: true })).toHaveLength(1);
  const rows = [...section.querySelectorAll<HTMLElement>("[data-slot=option-row]")];
  await waitFor(() =>
    expect(rows.map((row) => row.querySelector("[data-slot=option-count]")?.textContent)).toEqual([
      count(1, copy.terms.application.sentence),
      count(2, copy.terms.application.sentence),
      count(0, copy.terms.application.sentence),
    ]),
  );
  expect(rows[0]?.querySelector("[data-slot=option-count]")?.parentElement?.className).not.toContain("max-sm:hidden");
  expect(
    within(rows[0] as HTMLElement)
      .queryAllByText("Wishlist")
      .filter((element) => element.tagName !== "TEXTAREA"),
  ).toEqual([]);
});

test("the counts come from the Stage counts, each Application in its current Stage, and the Applications list is never read", async () => {
  const fetch = fakeEntitiesApi({
    records: { applications: [...structuredClone(applications), testRecord(4, { ...emptyEntityValues(applicationType), stage: testId(62) })] },
    fallback: api.fetch,
  }).fetch;
  vi.stubGlobal("fetch", fetch);
  const section = await openStages();

  const rows = [...section.querySelectorAll<HTMLElement>("[data-slot=option-row]")];
  await waitFor(() =>
    expect(rows.map((row) => row.querySelector("[data-slot=option-count]")?.textContent)).toEqual([
      count(1, copy.terms.application.sentence),
      count(2, copy.terms.application.sentence),
      count(1, copy.terms.application.sentence),
    ]),
  );
  const reads = fetch.mock.calls.map(([url]) => url);
  expect(reads).toContain(stageCountsPath);
  expect(reads).not.toContain("/api/entities/applications");
});

test("when the counts fail to load, the card says so under its rows, with Retry", async () => {
  const entities = fakeEntitiesApi({ records: { applications: structuredClone(applications) }, fallback: api.fetch }).fetch;
  vi.stubGlobal("fetch", (input: string, init?: RequestInit) => (input === stageCountsPath ? Promise.resolve(Response.json({ error: "Nope" }, { status: 400 })) : entities(input, init)));
  const section = await openStages();

  const alert = await within(section).findByRole("alert");
  const card = section.querySelector("[data-slot=card]") as HTMLElement;
  expect(card.contains(alert)).toBe(true);
  expect(within(alert).getByRole("button", { name: copy.common.retry })).toBeDefined();
});
