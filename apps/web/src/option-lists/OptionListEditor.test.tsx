import { defineOptionList, defineSettings, type Option, paletteList } from "@nextrole/shared";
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
  vi.restoreAllMocks();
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

test("a list with no options shows its empty state, with no column headers over nothing", async () => {
  api.lists["work-modes"] = [];
  const card = await renderEditor();

  await within(card).findByText("No work modes yet");
  expect(within(card).queryByText("On site")).toBeNull();
});

test("deleting the last option puts focus in the add box", async () => {
  api.lists["work-modes"] = [structuredClone(modes[0]) as Option];
  const card = await renderEditor();

  fireEvent.click(await within(card).findByRole("button", { name: "Delete Remote" }));

  await within(card).findByText("No work modes yet");
  await waitFor(() => expect(document.activeElement).toBe(within(card).getByRole("textbox", { name: "New work mode" })));
});

test("deleting the last option on a touch device keeps focus off the add box", async () => {
  const matchMedia = window.matchMedia;
  vi.spyOn(window, "matchMedia").mockImplementation((query) => {
    const list = matchMedia(query);
    return query === "(any-hover: hover)" ? { ...list, matches: false } : list;
  });
  api.lists["work-modes"] = [structuredClone(modes[0]) as Option];
  const card = await renderEditor();

  fireEvent.click(await within(card).findByRole("button", { name: "Delete Remote" }));

  await within(card).findByText("No work modes yet");
  await waitFor(() => expect(card.contains(document.activeElement)).toBe(true));
  expect(document.activeElement).not.toBe(within(card).getByRole("textbox", { name: "New work mode" }));
  expect((document.activeElement as HTMLElement).tagName).not.toBe("TEXTAREA");
});

test("Enter on a name the list refuses keeps focus in the box, with why", async () => {
  const card = await renderEditor();
  const name = (await within(card).findAllByRole("textbox", { name: "Name" }))[1] as HTMLTextAreaElement;

  for (const refused of ["remote", " "]) {
    name.focus();
    fireEvent.change(name, { target: { value: refused } });
    fireEvent.keyDown(name, { key: "Enter" });

    expect(document.activeElement).toBe(name);
    expect(within(card).getByRole("alert").textContent).not.toBe("");
  }
  expect(api.saves).toEqual([]);
});

test("Enter on a new option the list refuses keeps focus in the add box", async () => {
  const card = await renderEditor();
  await within(card).findAllByRole("textbox", { name: "Name" });
  const add = within(card).getByRole("textbox", { name: "New work mode" });

  add.focus();
  fireEvent.change(add, { target: { value: "Remote" } });
  fireEvent.keyDown(add, { key: "Enter" });

  await within(card).findByRole("alert");
  expect(document.activeElement).toBe(add);
});

test("moving a row by keyboard announces its name and place, never its id", async () => {
  const card = await renderEditor();
  await within(card).findAllByRole("textbox", { name: "Name" });
  // jsdom has no layout: each row gets a 40px slot so the keyboard drag has somewhere to move.
  const rect = vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    const index = this.tagName === "LI" ? [...(this.parentElement?.children ?? [])].indexOf(this) : 0;
    return { x: 0, y: index * 40, top: index * 40, bottom: index * 40 + 40, left: 0, right: 200, width: 200, height: 40, toJSON: () => ({}) };
  });
  const handle = within(card).getByRole("button", { name: "Move Remote" });
  handle.focus();
  const said: string[] = [];
  const press = async (code: string) => {
    fireEvent.keyDown(handle, { code });
    await new Promise((resolve) => setTimeout(resolve, 20));
    said.push(document.querySelector("[id^='DndLiveRegion']")?.textContent ?? "");
  };
  await press("Space");
  await press("ArrowDown");
  await press("Space");
  rect.mockRestore();

  expect(said[0]).toContain("Remote");
  expect(said[0]).toContain("1 of 2");
  expect(said[1]).toContain("2 of 2");
  expect(said[2]).toContain("2 of 2");
  expect(said.join(" ")).not.toContain(testId(10));
});

test("where the device cannot hover, a column header is plain text, not a button that opens a tip", async () => {
  const matchMedia = window.matchMedia;
  vi.spyOn(window, "matchMedia").mockImplementation((query) => {
    const list = matchMedia(query);
    return query === "(any-hover: hover)" ? { ...list, matches: false } : list;
  });
  const card = await renderEditor();
  await within(card).findAllByRole("textbox", { name: "Name" });

  expect(within(card).queryByRole("button", { name: "On site" })).toBeNull();
  expect(within(card).getByText("On site")).toBeTruthy();
  expect(within(card).getByRole("switch", { name: "On site: Remote" }).getAttribute("aria-describedby")).toBeTruthy();
});

test("where the device hovers, a column header with a description is a button for its tip", async () => {
  const card = await renderEditor();

  expect(await within(card).findByRole("button", { name: "On site" })).toBeTruthy();
});
