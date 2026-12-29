import { changeToast, copy, count, defineOptionList, defineSettings, type Option, type OptionListDefinition, type OptionUsers, paletteList } from "@nextrole/shared";
import { type QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from "@tanstack/react-router";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import { customFieldsOf } from "../api/keys";
import { createQueryClient } from "../api/query-client";
import { testCustomField } from "../custom-fields/fake-api";
import { UndoProvider } from "../undo/undo";
import { fakeOptionListsApi, testId, testPalette } from "./fake-api";
import { listEditView } from "./ListEditView";
import { OptionListEditor } from "./OptionListEditor";
import { ResponsiveDialog } from "../components/ResponsiveDialog";
import { Page, PageSection } from "../components/Page";

const workModes = defineOptionList({
  slug: "work-modes",
  title: "Work modes",
  hint: "Where the work happens.",
  labels: { title: { one: "Work mode", many: "Work modes" }, sentence: { one: "work mode", many: "work modes" } },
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

function renderEditor(client: QueryClient = createQueryClient(), definition: OptionListDefinition = workModes) {
  const router = createRouter({
    routeTree: createRootRoute({
      component: () => (
        <Page title="Lists" layout="collection">
          <PageSection id={definition.slug} title={definition.title}>
            <OptionListEditor definition={definition} />
          </PageSection>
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
  return screen.findByRole("region", { name: definition.title });
}

test("an extra's label shows once, as its column's header, not on every row", async () => {
  const card = await renderEditor();
  await within(card).findAllByRole("textbox", { name: copy.optionLists.name });

  expect(within(card).getAllByText("On site")).toHaveLength(1);
});

test("the rows' card has no title of its own, as its section's title names the list", async () => {
  const section = await renderEditor();
  await within(section).findAllByRole("textbox", { name: copy.optionLists.name });

  expect(
    within(section)
      .getAllByRole("heading")
      .map((heading) => heading.textContent),
  ).toEqual(["Work modes"]);
  expect(section.querySelectorAll("[data-slot=card]")).toHaveLength(1);
});

test("a row's move handle sits before its name, delete stays last", async () => {
  const card = await renderEditor();
  const name = (await within(card).findAllByRole("textbox", { name: copy.optionLists.name }))[0] as HTMLElement;
  const handle = within(card).getByRole("button", { name: copy.common.components.sortable.move("Remote") });
  const remove = within(card).getByRole("button", { name: copy.common.components.rowDelete.label("Remote") });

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

test("a list shows no color controls and no color switch", async () => {
  const card = await renderEditor();
  await within(card).findAllByRole("textbox", { name: copy.optionLists.name });

  expect(within(card).queryByRole("switch", { name: copy.terms.color.title.one })).toBeNull();
  expect(within(card).queryByRole("button", { name: copy.optionLists.colors.colorOf("Remote") })).toBeNull();
  expect(previews(card)).toBe(0);
});

test("a name being typed stays, with the rows, when a refetch of the list fails", async () => {
  const client = createQueryClient();
  const card = await renderEditor(client);
  const name = (await within(card).findAllByRole("textbox", { name: copy.optionLists.name }))[0] as HTMLInputElement;
  fireEvent.change(name, { target: { value: "Remote first" } });

  api.fetch.mockImplementation(async () => Response.json({ message: copy.common.unexpectedError }, { status: 500 }));
  await act(() => client.refetchQueries());
  await waitFor(() => expect(within(screen.getByRole("banner")).getByRole("status").textContent).not.toBe(""));

  expect(within(card).queryByRole("alert")).toBeNull();
  expect(within(card).getAllByRole("textbox", { name: copy.optionLists.name })[0]).toBe(name);
  expect(name.value).toBe("Remote first");
});

test("a list with no options shows its empty state, with no column headers over nothing", async () => {
  api.lists["work-modes"] = [];
  const card = await renderEditor();

  await within(card).findByText(copy.optionLists.options.emptyTitle(workModes.labels));
  expect(within(card).queryByText("On site")).toBeNull();
});

test("deleting the last option puts focus in the add box", async () => {
  api.lists["work-modes"] = [structuredClone(modes[0]) as Option];
  const card = await renderEditor();

  fireEvent.click(await within(card).findByRole("button", { name: copy.common.components.rowDelete.label("Remote") }));

  await within(card).findByText(copy.optionLists.options.emptyTitle(workModes.labels));
  await waitFor(() => expect(document.activeElement).toBe(within(card).getByRole("textbox", { name: copy.optionLists.options.addLabel(workModes.labels) })));
});

test("deleting the last option on a touch device keeps focus off the add box", async () => {
  const matchMedia = window.matchMedia;
  vi.spyOn(window, "matchMedia").mockImplementation((query) => {
    const list = matchMedia(query);
    return query === "(any-hover: hover)" ? { ...list, matches: false } : list;
  });
  api.lists["work-modes"] = [structuredClone(modes[0]) as Option];
  const card = await renderEditor();

  fireEvent.click(await within(card).findByRole("button", { name: copy.common.components.rowDelete.label("Remote") }));

  await within(card).findByText(copy.optionLists.options.emptyTitle(workModes.labels));
  await waitFor(() => expect(card.contains(document.activeElement)).toBe(true));
  expect(document.activeElement).not.toBe(within(card).getByRole("textbox", { name: copy.optionLists.options.addLabel(workModes.labels) }));
  expect((document.activeElement as HTMLElement).tagName).not.toBe("TEXTAREA");
});

test("moving a row by keyboard announces its name and place, never its id", async () => {
  const card = await renderEditor();
  await within(card).findAllByRole("textbox", { name: copy.optionLists.name });
  const rect = vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    const index = this.tagName === "LI" ? [...(this.parentElement?.children ?? [])].indexOf(this) : 0;
    return { x: 0, y: index * 40, top: index * 40, bottom: index * 40 + 40, left: 0, right: 200, width: 200, height: 40, toJSON: () => ({}) };
  });
  const handle = within(card).getByRole("button", { name: copy.common.components.sortable.move("Remote") });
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
  expect(said[0]).toContain(copy.common.components.sortable.position(1, 2));
  expect(said[1]).toContain(copy.common.components.sortable.position(2, 2));
  expect(said[2]).toContain(copy.common.components.sortable.position(2, 2));
  expect(said.join(" ")).not.toContain(testId(10));
});

test("a column header is plain text with no tip, its description read with each row's control", async () => {
  const card = await renderEditor();
  await within(card).findAllByRole("textbox", { name: copy.optionLists.name });

  expect(within(card).queryByRole("button", { name: "On site" })).toBeNull();
  const described = within(card).getByRole("switch", { name: "On site: Remote" }).getAttribute("aria-describedby")?.split(" ") ?? [];
  const description = workModes.extras.onSite?.description;
  expect(description).toBeTruthy();
  expect(described.map((id) => document.getElementById(id)?.textContent)).toContain(description);
});

async function renderPalette(usages: Record<string, number | OptionUsers> = {}, clearable = false) {
  api = fakeOptionListsApi([paletteList], { palette: structuredClone(testPalette) }, usages, clearable);
  vi.stubGlobal("fetch", api.fetch);
  const card = await renderEditor(createQueryClient(), paletteList);
  await within(card).findAllByRole("textbox", { name: copy.optionLists.name });
  return card;
}

const names = (card: HTMLElement) =>
  within(card)
    .getAllByRole("textbox", { name: copy.optionLists.name })
    .map((input) => (input as HTMLTextAreaElement).value);

const nameBox = (card: HTMLElement, index: number) => within(card).getAllByRole("textbox", { name: copy.optionLists.name })[index] as HTMLTextAreaElement;

function rename(card: HTMLElement, index: number, name: string) {
  const box = nameBox(card, index);
  box.focus();
  fireEvent.change(box, { target: { value: name } });
  fireEvent.keyDown(box, { key: "Enter" });
}

const rowDelete = (card: HTMLElement, name: string) => within(card).getByRole("button", { name: copy.common.components.rowDelete.label(name) });
const addBox = (card: HTMLElement) => within(card).getByRole("textbox", { name: copy.optionLists.options.addLabel(paletteList.labels) });
const toastOf = async (label: string) => (await screen.findByText(label)).closest("li") as HTMLElement;

test("a rename saves on Enter, as one save of the whole list, with no Save button", async () => {
  const palette = await renderPalette();
  expect(within(palette).queryByRole("button", { name: copy.common.save })).toBeNull();

  rename(palette, 1, "Crimson");

  await waitFor(() => expect(api.saves).toHaveLength(1));
  expect(api.saves).toEqual([
    {
      slug: "palette",
      body: {
        options: [
          { id: testPalette[0]?.id, name: "Gray", color: "#6b7280", extras: {} },
          { id: testPalette[1]?.id, name: "Crimson", color: "#ef4444", extras: {} },
          { id: testPalette[2]?.id, name: "Blue", color: "#3b82f6", extras: {} },
        ],
        deleted: [],
        replacements: {},
      },
    },
  ]);
  await waitFor(() => expect(names(palette)).toEqual(["Gray", "Crimson", "Blue"]));
  expect(document.querySelector("[data-sonner-toast]")).toBeNull();
});

test("a name the list refuses keeps focus in the box with why, saves nothing, and Escape puts it back", async () => {
  const palette = await renderPalette();
  const box = nameBox(palette, 1);

  for (const refused of [" ", "gray"]) {
    rename(palette, 1, refused);
    expect(document.activeElement).toBe(box);
    expect(within(palette).getByRole("alert").textContent).not.toBe("");
  }
  const error = within(palette).getByRole("alert");
  expect(error.textContent).toContain("“gray”");
  expect(box.getAttribute("aria-describedby")).toBe(error.id);
  expect(api.saves).toEqual([]);
  fireEvent.keyDown(box, { key: "Escape" });
  expect(names(palette)).toEqual(["Gray", "Red", "Blue"]);
});

test("a color saves when the picker closes on it", async () => {
  const palette = await renderPalette();

  fireEvent.change(within(palette).getByLabelText(copy.optionLists.colors.colorOf("Red")), { target: { value: "#dc2626" } });

  await waitFor(() => expect(api.saves).toHaveLength(1));
  expect(api.saves[0]?.body.options[1]).toEqual({ id: testPalette[1]?.id, name: "Red", color: "#dc2626", extras: {} });
});

test("the add input adds an option on Enter and empties for the next", async () => {
  const palette = await renderPalette();
  const add = addBox(palette);
  expect(add.getAttribute("placeholder")).toBe(copy.optionLists.options.addLabel(paletteList.labels));

  fireEvent.change(add, { target: { value: "Sand" } });
  fireEvent.keyDown(add, { key: "Enter" });

  await toastOf(changeToast({ kind: "added", thing: paletteList.labels }) as string);
  expect(add).toHaveProperty("value", "");
  await waitFor(() => expect(names(palette)).toEqual(["Gray", "Red", "Blue", "Sand"]));
});

test("the add input refuses a name already in the list, says why and keeps focus, sending nothing", async () => {
  const palette = await renderPalette();
  const add = addBox(palette);

  add.focus();
  fireEvent.change(add, { target: { value: "red" } });
  fireEvent.keyDown(add, { key: "Enter" });

  expect(await within(palette).findByRole("alert")).toBeDefined();
  expect(document.activeElement).toBe(add);
  expect(add).toHaveProperty("value", "red");
  expect(names(palette)).toEqual(["Gray", "Red", "Blue"]);
  expect(api.fetch.mock.calls.some(([, init]) => init?.method === "POST")).toBe(false);
});

test("a name another tab added since is refused by the api, and the input keeps it", async () => {
  const palette = await renderPalette();
  api.lists.palette?.push({ id: testId(50), name: "Sand", position: 3, color: "#c2b280", extras: {} });
  const add = addBox(palette);

  fireEvent.change(add, { target: { value: "sand" } });
  fireEvent.keyDown(add, { key: "Enter" });

  expect(await within(palette).findByRole("alert")).toBeDefined();
  expect(api.fetch.mock.calls.some(([, init]) => init?.method === "POST")).toBe(true);
  expect(add).toHaveProperty("value", "sand");
});

test("an unused option is deleted at once, and its toast names it and offers Undo", async () => {
  const palette = await renderPalette();

  fireEvent.click(rowDelete(palette, "Red"));

  const toast = await toastOf(changeToast({ kind: "deleted", thing: paletteList.labels }) as string);
  expect(within(toast).getByRole("button", { name: copy.common.undo })).toBeDefined();
  expect(api.saves[0]?.body).toMatchObject({ deleted: [testPalette[1]?.id], replacements: {} });
  expect(api.saves[0]?.body.options.map((option) => option.name)).toEqual(["Gray", "Blue"]);
  await waitFor(() => expect(names(palette)).toEqual(["Gray", "Blue"]));
});

test("deleting a row puts focus on the row now in its place, else the one before, not on the page", async () => {
  const palette = await renderPalette();

  fireEvent.click(rowDelete(palette, "Red"));
  await waitFor(() => expect(document.activeElement).toBe(rowDelete(palette, "Blue")));

  fireEvent.click(rowDelete(palette, "Blue"));
  await waitFor(() => expect(document.activeElement).toBe(rowDelete(palette, "Gray")));
});

test("deleting an option in use on a required list asks what replaces it, offers no Clear, then deletes it and focuses the row in its place", async () => {
  const palette = await renderPalette({ [testPalette[0]?.id as string]: 3 });

  fireEvent.click(rowDelete(palette, "Gray"));
  const dialog = await screen.findByRole("alertdialog", { name: copy.optionLists.deleteOption.confirmTitle("Gray") });
  expect(within(dialog).getByText(new RegExp(count(3, copy.terms.record.sentence)))).toBeDefined();
  expect(within(dialog).getByRole("button", { name: copy.common.delete })).toHaveProperty("disabled", true);
  expect(api.saves).toEqual([]);
  fireEvent.click(within(dialog).getByRole("combobox", { name: copy.optionLists.deleteOption.replacementLabel }));
  const blue = await screen.findByRole("option", { name: "Blue" });
  expect(screen.queryByRole("option", { name: copy.optionLists.deleteOption.clear({ records: 3, links: 0 }) })).toBeNull();
  fireEvent.click(blue);
  fireEvent.click(within(dialog).getByRole("button", { name: copy.common.delete }));

  await toastOf(changeToast({ kind: "deleted", thing: paletteList.labels }) as string);
  expect(api.saves[0]?.body).toMatchObject({
    options: [{ name: "Red" }, { name: "Blue" }],
    deleted: [testPalette[0]?.id],
    replacements: { [testPalette[0]?.id as string]: testPalette[2]?.id },
  });
  await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
  await waitFor(() => expect(document.activeElement).toBe(rowDelete(palette, "Red")));
});

test("deleting an option in use on a list that may be empty can clear it instead", async () => {
  const palette = await renderPalette({ [testPalette[0]?.id as string]: 3 }, true);

  fireEvent.click(rowDelete(palette, "Gray"));
  const dialog = await screen.findByRole("alertdialog", { name: copy.optionLists.deleteOption.confirmTitle("Gray") });
  fireEvent.click(within(dialog).getByRole("combobox", { name: copy.optionLists.deleteOption.replacementLabel }));
  fireEvent.click(await screen.findByRole("option", { name: copy.optionLists.deleteOption.clear({ records: 3, links: 0 }) }));
  fireEvent.click(within(dialog).getByRole("button", { name: copy.common.delete }));

  await toastOf(changeToast({ kind: "deleted", thing: paletteList.labels }) as string);
  expect(api.saves[0]?.body).toMatchObject({ deleted: [testPalette[0]?.id], replacements: {}, cleared: [testPalette[0]?.id] });
});

test("deleting an option only the Profile picks asks first and offers to clear it from the Profile", async () => {
  const users = { records: 0, links: 0, history: 0, profile: true };
  const palette = await renderPalette({ [testPalette[0]?.id as string]: users }, true);

  fireEvent.click(rowDelete(palette, "Gray"));
  const dialog = await screen.findByRole("alertdialog", { name: copy.optionLists.deleteOption.confirmTitle("Gray") });
  expect(api.saves).toEqual([]);
  fireEvent.click(within(dialog).getByRole("combobox", { name: copy.optionLists.deleteOption.replacementLabel }));
  fireEvent.click(await screen.findByRole("option", { name: copy.optionLists.deleteOption.clear(users) }));
  fireEvent.click(within(dialog).getByRole("button", { name: copy.common.delete }));

  await toastOf(changeToast({ kind: "deleted", thing: paletteList.labels }) as string);
  expect(api.saves[0]?.body).toMatchObject({ deleted: [testPalette[0]?.id], cleared: [testPalette[0]?.id] });
});

test("quick edits save one after another, each on the list the one before left", async () => {
  const palette = await renderPalette();

  rename(palette, 1, "Crimson");
  fireEvent.click(rowDelete(palette, "Blue"));

  await waitFor(() => expect(api.saves).toHaveLength(2));
  expect(api.saves.map((save) => save.body.options.map((option) => option.name))).toEqual([
    ["Gray", "Crimson", "Blue"],
    ["Gray", "Crimson"],
  ]);
  await waitFor(() => expect(names(palette)).toEqual(["Gray", "Crimson"]));
});

test("a row's menu (long press, or right click) holds its color and Delete", async () => {
  const palette = await renderPalette();
  const row = nameBox(palette, 1).closest("li") as HTMLElement;

  fireEvent.contextMenu(row);
  const menu = await screen.findByRole("menu");
  expect(
    within(menu)
      .getAllByRole("menuitem")
      .map((item) => item.textContent),
  ).toEqual([copy.optionLists.colors.change, copy.common.delete]);
  fireEvent.click(within(menu).getByRole("menuitem", { name: copy.common.delete }));

  await toastOf(changeToast({ kind: "deleted", thing: paletteList.labels }) as string);
  expect(api.saves[0]?.body).toMatchObject({ deleted: [testPalette[1]?.id] });
});

test("the row's menu stays out of the way while its name is being typed", async () => {
  const palette = await renderPalette();
  const box = nameBox(palette, 1);

  act(() => box.focus());
  fireEvent.contextMenu(box);

  expect(screen.queryByRole("menu")).toBeNull();
});

test("on a phone, in the list's sheet, the replacement list opens above the delete dialog and the sheet keeps its own view", async () => {
  const desktopWidth = window.innerWidth;
  window.innerWidth = 500;
  try {
    api = fakeOptionListsApi([paletteList], { palette: structuredClone(testPalette) }, { [testPalette[0]?.id as string]: 3 });
    vi.stubGlobal("fetch", api.fetch);
    const router = createRouter({
      routeTree: createRootRoute({
        component: () => (
          <ResponsiveDialog open onOpenChange={() => {}} title={paletteList.title}>
            {listEditView(paletteList).content}
          </ResponsiveDialog>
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
    const sheet = await screen.findByRole("dialog", { name: paletteList.title });
    fireEvent.click(await within(sheet).findByRole("button", { name: copy.common.components.rowDelete.label("Gray") }));
    const dialog = await screen.findByRole("alertdialog", { name: copy.optionLists.deleteOption.confirmTitle("Gray") });

    fireEvent.click(within(dialog).getByRole("combobox", { name: copy.optionLists.deleteOption.replacementLabel }));
    const blue = await screen.findByRole("option", { name: "Blue" });
    expect(sheet.contains(blue)).toBe(false);
    expect(sheet.querySelector("h2")?.textContent).toBe(paletteList.title);
    fireEvent.click(blue);
    fireEvent.click(within(dialog).getByRole("button", { name: copy.common.delete }));

    await waitFor(() => expect(api.saves[0]?.body).toMatchObject({ deleted: [testPalette[0]?.id], replacements: { [testPalette[0]?.id as string]: testPalette[2]?.id } }));
  } finally {
    window.innerWidth = desktopWidth;
  }
});

test("deleting the option a Tasks field marks done with says that field stops marking done", async () => {
  api = fakeOptionListsApi([paletteList, workModes], { palette: structuredClone(testPalette), "work-modes": structuredClone(modes) }, { [testId(10)]: 2, [testId(11)]: 1 }, true);
  vi.stubGlobal("fetch", api.fetch);
  const client = createQueryClient();
  client.setQueryData(customFieldsOf("tasks"), [testCustomField(5, { entityType: "tasks", label: "Progress", kind: "list", list: workModes.slug, several: false, done: testId(10) })]);
  const card = await renderEditor(client);
  await within(card).findAllByRole("textbox", { name: copy.optionLists.name });

  fireEvent.click(rowDelete(card, "Remote"));

  const dialog = await screen.findByRole("alertdialog", { name: copy.optionLists.deleteOption.confirmTitle("Remote") });
  expect(within(dialog).getByText(new RegExp(copy.optionLists.deleteOption.endsDone("Progress")))).toBeDefined();
  fireEvent.click(within(dialog).getByRole("button", { name: copy.common.cancel }));

  fireEvent.click(rowDelete(card, "Office"));
  const other = await screen.findByRole("alertdialog", { name: copy.optionLists.deleteOption.confirmTitle("Office") });
  expect(within(other).queryByText(new RegExp(copy.optionLists.deleteOption.endsDone("Progress")))).toBeNull();
});
