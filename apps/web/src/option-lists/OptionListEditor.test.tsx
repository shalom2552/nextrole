import { defineOptionList, defineSettings, type Option, paletteList } from "@jobtracker/shared";
import { type QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from "@tanstack/react-router";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import { createQueryClient } from "../api/query-client";
import { UndoProvider } from "../undo/undo";
import { fakeOptionListsApi, testId, testPalette } from "./fake-api";
import { OptionListEditor } from "./OptionListEditor";
import { Page } from "../components/Page";

const workModes = defineOptionList({
  slug: "work-modes",
  title: "Work modes",
  hint: "Where the work happens.",
  labels: { singular: "Work mode", plural: "Work modes" },
  color: "palette",
  extras: defineSettings({ onSite: { kind: "boolean", label: "On site", description: "Work happens at the office.", default: false } }),
});

const modes: Option[] = [
  { id: testId(10), name: "Remote", position: 0, color: testPalette[0]?.id as string, extras: { onSite: false } },
  { id: testId(11), name: "Office", position: 1, color: testPalette[1]?.id as string, extras: { onSite: true } },
];

let api: ReturnType<typeof fakeOptionListsApi>;

beforeEach(() => {
  api = fakeOptionListsApi([paletteList, workModes], {
    palette: structuredClone(testPalette),
    "work-modes": structuredClone(modes),
  });
  vi.stubGlobal("fetch", api.fetch);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function renderEditor(client: QueryClient = createQueryClient()) {
  const router = createRouter({
    routeTree: createRootRoute({
      component: () => (
        <Page title="Lists" layout="collection">
          <OptionListEditor definition={workModes} />
        </Page>
      ),
    }),
    history: createMemoryHistory(),
  });
  render(
    <QueryClientProvider client={client}>
      <UndoProvider>
        <TooltipProvider>
          <RouterProvider router={router} />
        </TooltipProvider>
      </UndoProvider>
    </QueryClientProvider>,
  );
  return screen.findByRole("region", { name: "Work modes" });
}

test("an extra's label shows once, as its column's header, not on every row", async () => {
  const card = await renderEditor();
  await within(card).findAllByRole("textbox", { name: "Name" });

  expect(within(card).getAllByText("On site")).toHaveLength(1);
});

test("the card's header shows the list's hint after its title", async () => {
  const card = await renderEditor();

  const title = within(card).getByRole("heading", { name: "Work modes" });
  const hint = within(card).getByText("Where the work happens.");
  expect(title.compareDocumentPosition(hint) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
});

test("a row's move handle sits before its name, delete stays last", async () => {
  const card = await renderEditor();
  const name = (await within(card).findAllByRole("textbox", { name: "Name" }))[0] as HTMLElement;
  const handle = within(card).getByRole("button", { name: "Move Remote" });
  const remove = within(card).getByRole("button", { name: "Delete Remote" });

  expect(handle.compareDocumentPosition(name) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(name.compareDocumentPosition(remove) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
});

test("an extra's choice saves at once", async () => {
  const card = await renderEditor();

  fireEvent.click(await within(card).findByRole("switch", { name: "On site: Remote" }));

  await waitFor(() => expect(api.saves).toHaveLength(1));
  expect(api.saves[0]?.body.options[0]).toEqual({ id: testId(10), name: "Remote", color: testPalette[0]?.id, extras: { onSite: true } });
});

function previews(card: HTMLElement): number {
  return [...card.querySelectorAll("li span[aria-hidden=true]")].filter((badge) => badge.textContent === "Remote").length;
}

test("a list shows no color controls and no Color switch", async () => {
  const card = await renderEditor();
  await within(card).findAllByRole("textbox", { name: "Name" });

  expect(within(card).queryByRole("switch", { name: "Color" })).toBeNull();
  expect(within(card).queryByRole("button", { name: "Color of Remote" })).toBeNull();
  expect(previews(card)).toBe(0);
});

test("a name being typed stays, with the rows, when a refetch of the list fails", async () => {
  const client = createQueryClient();
  const card = await renderEditor(client);
  const name = (await within(card).findAllByRole("textbox", { name: "Name" }))[0] as HTMLInputElement;
  fireEvent.change(name, { target: { value: "Remote first" } });

  api.fetch.mockImplementation(async () => Response.json({ message: "Something went wrong. Try again." }, { status: 500 }));
  await act(() => client.refetchQueries());
  // The page bar says so once the failure has reached the screen.
  await waitFor(() => expect(within(screen.getByRole("banner")).getByRole("status").textContent).not.toBe(""));

  expect(within(card).queryByRole("alert")).toBeNull();
  expect(within(card).getAllByRole("textbox", { name: "Name" })[0]).toBe(name);
  expect(name.value).toBe("Remote first");
});
