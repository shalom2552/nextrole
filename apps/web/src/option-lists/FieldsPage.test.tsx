import { changeLabel, copy, count, customFieldSettingLabels, listName, locationsList, organizationKindsList, optionLists, paletteList, stagesList } from "@nextrole/shared";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { App } from "../App";
import { fakeOptionListsApi, testId, testPalette } from "./fake-api";

const locationsRow = new RegExp(`^${locationsList.title}`);
const stagesRow = new RegExp(`^${stagesList.title}`);
const paletteRow = new RegExp(`^${paletteList.title}`);

let api: ReturnType<typeof fakeOptionListsApi>;

beforeEach(() => {
  const organizationKinds = ["Employer", "Course"].map((name, index) => ({
    id: testId(20 + index),
    name,
    position: index,
    color: testPalette[index]?.id as string,
    extras: {},
  }));
  api = fakeOptionListsApi(
    optionLists,
    { palette: structuredClone(testPalette), "organization-kinds": organizationKinds, locations: [] },
    { [testPalette[0]?.id as string]: 3 },
  );
  vi.stubGlobal("fetch", api.fetch);
});

afterEach(() => {
  vi.unstubAllGlobals();
  window.history.replaceState(null, "", "/");
});

async function openFields() {
  render(<App />);
  fireEvent.click(await screen.findByRole("link", { name: copy.terms.fieldsAndLists.title }));
  return screen.findByRole("navigation", { name: copy.optionLists.page.navLabel });
}

async function openColors() {
  const tabs = await openFields();
  fireEvent.click(within(tabs).getByRole("link", { name: copy.optionLists.sections.colors }));
  await screen.findByDisplayValue("Gray");
  return screen.getByRole("region", { name: copy.optionLists.sections.colors });
}

const names = (card: HTMLElement) =>
  within(card)
    .getAllByRole("textbox", { name: copy.optionLists.name })
    .map((input) => (input as HTMLTextAreaElement).value);

test("Fields & Lists has Fields, Stages, Lists, Colors and Built-In, and opens Fields on the first record type", async () => {
  const tabs = await openFields();

  expect(screen.getByRole("heading", { level: 1, name: copy.terms.fieldsAndLists.title })).toBeDefined();
  expect(window.location.pathname).toBe("/fields/organizations");
  expect(within(tabs).getAllByRole("link").map((link) => link.textContent)).toEqual([copy.optionLists.sections.fields, copy.optionLists.sections.stages, copy.optionLists.sections.lists, copy.optionLists.sections.colors, copy.optionLists.sections.builtIn]);
  expect(within(tabs).getByRole("link", { name: copy.optionLists.sections.fields }).getAttribute("aria-current")).toBe("page");
  const types = screen.getByRole("navigation", { name: copy.optionLists.page.recordTypesLabel });
  expect(within(types).getByRole("link", { name: copy.terms.organization.title.many }).getAttribute("aria-current")).toBe("page");
  expect(await screen.findByRole("button", { name: copy.records.fields.name })).toBeDefined();
  expect(screen.getByText(copy.optionLists.fields.description)).toBeDefined();
});

test("a record type's page lists every field, built-in first", async () => {
  await openFields();
  fireEvent.click(within(screen.getByRole("navigation", { name: copy.optionLists.page.recordTypesLabel })).getByRole("link", { name: copy.terms.contact.title.many }));

  await waitFor(() => expect(window.location.pathname).toBe("/fields/contacts"));
  const section = await screen.findByRole("region", { name: copy.optionLists.sections.fields });
  expect(await within(section).findByRole("button", { name: copy.records.fields.email })).toBeDefined();
  expect(within(screen.getByRole("navigation", { name: copy.optionLists.page.navLabel })).getByRole("link", { name: copy.optionLists.sections.fields }).getAttribute("aria-current")).toBe("page");
  expect(within(section).getAllByRole("img", { name: copy.fields.sheet.builtInLabel }).length).toBeGreaterThan(0);
});

test("the Colors tab holds the Palette and its colors", async () => {
  const palette = await openColors();

  expect(window.location.pathname).toBe("/fields/colors");
  expect(names(palette)).toEqual(["Gray", "Red", "Blue"]);
  expect(within(palette).getByLabelText(copy.optionLists.colors.colorOf("Red"))).toHaveProperty("value", "#ef4444");
});

test("Palette rows show each color as a control named for its row, never as a hex code", async () => {
  const palette = await openColors();

  for (const name of ["Gray", "Red", "Blue"]) expect(within(palette).getByLabelText(copy.optionLists.colors.colorOf(name))).toBeDefined();
  expect(within(palette).queryByText(/#[0-9a-f]{6}/i)).toBeNull();
});

test("the bare Fields & Lists address opens the first record type", async () => {
  window.history.replaceState(null, "", "/fields");
  render(<App />);

  expect(await screen.findByRole("region", { name: copy.optionLists.sections.fields })).toBeDefined();
  expect(window.location.pathname).toBe("/fields/organizations");
});

test("every option list is on the page: the Palette on Colors, Stages on Stages, the rest on Lists", async () => {
  const onLists = optionLists.filter((list) => !list.ownSection).map((list) => list.slug);
  const ownSections = optionLists.filter((list) => list.ownSection).map((list) => list.slug);

  expect(ownSections.toSorted()).toEqual([paletteList.slug, stagesList.slug].toSorted());
  expect(onLists).toContain(organizationKindsList.slug);
  expect(onLists).toContain(locationsList.slug);

  fireEvent.click(within(await openFields()).getByRole("link", { name: copy.optionLists.sections.stages }));
  expect(await screen.findByRole("region", { name: copy.optionLists.sections.stages })).toBeDefined();
  expect(window.location.pathname).toBe("/fields/stages");
  fireEvent.click(within(screen.getByRole("navigation", { name: copy.optionLists.page.navLabel })).getByRole("link", { name: copy.optionLists.sections.lists }));
  const lists = await screen.findByRole("region", { name: copy.optionLists.sections.lists });
  await within(lists).findByRole("link", { name: locationsRow });
  expect(within(lists).queryByRole("link", { name: stagesRow })).toBeNull();
  expect(within(lists).queryByRole("link", { name: paletteRow })).toBeNull();
});

test("the Built-In tab shows the fixed lists", async () => {
  const tabs = await openFields();
  fireEvent.click(within(tabs).getByRole("link", { name: copy.optionLists.sections.builtIn }));

  expect(await screen.findByRole("region", { name: copy.optionLists.sections.builtIn })).toBeDefined();
  expect(window.location.pathname).toBe("/fields/built-in");
});

const nameBox = (card: HTMLElement, index: number) => within(card).getAllByRole("textbox", { name: copy.optionLists.name })[index] as HTMLTextAreaElement;

function rename(card: HTMLElement, index: number, name: string) {
  const box = nameBox(card, index);
  box.focus();
  fireEvent.change(box, { target: { value: name } });
  fireEvent.keyDown(box, { key: "Enter" });
}

const toastOf = async (label: string) => (await screen.findByText(label)).closest("li") as HTMLElement;

test("a rename saves on Enter, as one save of the whole list, with no Save button", async () => {
  const palette = await openColors();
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

test("a name the list refuses shows why at the name and saves nothing; Escape puts it back", async () => {
  const palette = await openColors();

  rename(palette, 1, "gray");

  const error = await within(palette).findByRole("alert");
  expect(error.textContent).toContain("“gray”");
  expect(nameBox(palette, 1).getAttribute("aria-describedby")).toBe(error.id);
  expect(api.saves).toEqual([]);
  fireEvent.keyDown(nameBox(palette, 1), { key: "Escape" });
  expect(names(palette)).toEqual(["Gray", "Red", "Blue"]);
});

test("a color saves when the picker closes on it", async () => {
  const palette = await openColors();

  fireEvent.change(within(palette).getByLabelText(copy.optionLists.colors.colorOf("Red")), { target: { value: "#dc2626" } });

  await waitFor(() => expect(api.saves).toHaveLength(1));
  expect(api.saves[0]?.body.options[1]).toEqual({ id: testPalette[1]?.id, name: "Red", color: "#dc2626", extras: {} });
});

test("the add input adds an option on Enter and empties for the next", async () => {
  const palette = await openColors();
  const add = within(palette).getByRole("textbox", { name: copy.optionLists.options.addLabel(paletteList.labels) });
  expect(add.getAttribute("placeholder")).toBe(copy.optionLists.options.addLabel(paletteList.labels));

  fireEvent.change(add, { target: { value: "Sand" } });
  fireEvent.keyDown(add, { key: "Enter" });

  await toastOf(changeLabel.addedTo("Sand", listName(paletteList)));
  expect(add).toHaveProperty("value", "");
  await waitFor(() => expect(names(palette)).toEqual(["Gray", "Red", "Blue", "Sand"]));
});

test("the add input refuses a name already in the list and says why", async () => {
  const palette = await openColors();
  const add = within(palette).getByRole("textbox", { name: copy.optionLists.options.addLabel(paletteList.labels) });

  fireEvent.change(add, { target: { value: "red" } });
  fireEvent.keyDown(add, { key: "Enter" });

  expect(await within(palette).findByRole("alert")).toBeDefined();
  expect(add).toHaveProperty("value", "red");
  expect(names(palette)).toEqual(["Gray", "Red", "Blue"]);
  expect(api.fetch.mock.calls.some(([, init]) => init?.method === "POST")).toBe(false);
});

test("a name another tab added since is refused by the api, and the input keeps it", async () => {
  const palette = await openColors();
  api.lists.palette?.push({ id: testId(50), name: "Sand", position: 3, color: "#c2b280", extras: {} });
  const add = within(palette).getByRole("textbox", { name: copy.optionLists.options.addLabel(paletteList.labels) });

  fireEvent.change(add, { target: { value: "sand" } });
  fireEvent.keyDown(add, { key: "Enter" });

  expect(await within(palette).findByRole("alert")).toBeDefined();
  expect(api.fetch.mock.calls.some(([, init]) => init?.method === "POST")).toBe(true);
  expect(add).toHaveProperty("value", "sand");
});

test("an unused option is deleted at once, and its toast names it and offers Undo", async () => {
  const palette = await openColors();

  fireEvent.click(within(palette).getByRole("button", { name: copy.common.components.rowDelete.label("Red") }));

  const toast = await toastOf(changeLabel.deleted(paletteList.labels, "Red"));
  expect(within(toast).getByRole("button", { name: copy.common.undo })).toBeDefined();
  expect(api.saves[0]?.body).toMatchObject({ deleted: [testPalette[1]?.id], replacements: {} });
  expect(api.saves[0]?.body.options.map((option) => option.name)).toEqual(["Gray", "Blue"]);
  await waitFor(() => expect(names(palette)).toEqual(["Gray", "Blue"]));
});

test("deleting a row puts focus on the row now in its place, else the one before, not on the page", async () => {
  const palette = await openColors();

  fireEvent.click(within(palette).getByRole("button", { name: copy.common.components.rowDelete.label("Red") }));
  await waitFor(() => expect(document.activeElement).toBe(within(palette).getByRole("button", { name: copy.common.components.rowDelete.label("Blue") })));

  fireEvent.click(within(palette).getByRole("button", { name: copy.common.components.rowDelete.label("Blue") }));
  await waitFor(() => expect(document.activeElement).toBe(within(palette).getByRole("button", { name: copy.common.components.rowDelete.label("Gray") })));
});

test("a row deleted through the replacement prompt leaves focus on the row now in its place", async () => {
  const palette = await openColors();

  fireEvent.click(within(palette).getByRole("button", { name: copy.common.components.rowDelete.label("Gray") }));
  const dialog = await screen.findByRole("alertdialog", { name: copy.optionLists.deleteOption.confirmTitle("Gray") });
  fireEvent.click(within(dialog).getByRole("combobox", { name: copy.optionLists.deleteOption.replacementLabel }));
  fireEvent.click(await screen.findByRole("option", { name: "Blue" }));
  fireEvent.click(within(dialog).getByRole("button", { name: copy.common.delete }));

  await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
  await waitFor(() => expect(document.activeElement).toBe(within(palette).getByRole("button", { name: copy.common.components.rowDelete.label("Red") })));
});

test("a Fields page opened at desktop width leaves focus where it was: no dialog opened, none to return from", async () => {
  vi.stubGlobal("innerWidth", 1440);
  window.history.replaceState(null, "", "/fields/organizations");
  render(<App />);

  expect(await screen.findByRole("button", { name: copy.records.fields.name })).toBeDefined();
  expect(document.activeElement).toBe(document.body);
});

test("deleting an option in use asks what replaces it, then deletes it", async () => {
  const palette = await openColors();

  fireEvent.click(within(palette).getByRole("button", { name: copy.common.components.rowDelete.label("Gray") }));
  const dialog = await screen.findByRole("alertdialog", { name: copy.optionLists.deleteOption.confirmTitle("Gray") });
  expect(within(dialog).getByText(new RegExp(count(3, copy.terms.record.sentence)))).toBeDefined();
  expect(within(dialog).getByRole("button", { name: copy.common.delete })).toHaveProperty("disabled", true);
  expect(api.saves).toEqual([]);
  fireEvent.click(within(dialog).getByRole("combobox", { name: copy.optionLists.deleteOption.replacementLabel }));
  fireEvent.click(await screen.findByRole("option", { name: "Blue" }));
  fireEvent.click(within(dialog).getByRole("button", { name: copy.common.delete }));

  await toastOf(changeLabel.deleted(paletteList.labels, "Gray"));
  expect(api.saves[0]?.body).toMatchObject({
    options: [{ name: "Red" }, { name: "Blue" }],
    deleted: [testPalette[0]?.id],
    replacements: { [testPalette[0]?.id as string]: testPalette[2]?.id },
  });
});

test("an option one record uses is counted in the singular", async () => {
  api = fakeOptionListsApi(optionLists, { palette: structuredClone(testPalette), locations: [] }, { [testPalette[0]?.id as string]: 1 });
  vi.stubGlobal("fetch", api.fetch);
  const palette = await openColors();

  fireEvent.click(within(palette).getByRole("button", { name: copy.common.components.rowDelete.label("Gray") }));
  const dialog = await screen.findByRole("alertdialog", { name: copy.optionLists.deleteOption.confirmTitle("Gray") });

  expect(dialog.textContent).toContain(copy.optionLists.deleteOption.moveBody({ records: 1, links: 0 }));
  expect(dialog.textContent).not.toContain(`1 ${copy.terms.record.sentence.many}`);
});

test("an option records and links both use names each in its delete dialog", async () => {
  api = fakeOptionListsApi(optionLists, { palette: structuredClone(testPalette), locations: [] }, { [testPalette[0]?.id as string]: { records: 2, links: 1 } });
  vi.stubGlobal("fetch", api.fetch);
  const palette = await openColors();

  fireEvent.click(within(palette).getByRole("button", { name: copy.common.components.rowDelete.label("Gray") }));
  const dialog = await screen.findByRole("alertdialog", { name: copy.optionLists.deleteOption.confirmTitle("Gray") });

  expect(dialog.textContent).toContain(copy.common.optionUsers({ records: 2, links: 1 }));
});

test("deleting an option in use on a list that may be empty can clear it instead", async () => {
  api = fakeOptionListsApi(optionLists, { palette: structuredClone(testPalette), locations: [] }, { [testPalette[0]?.id as string]: 3 }, true);
  vi.stubGlobal("fetch", api.fetch);
  const palette = await openColors();

  fireEvent.click(within(palette).getByRole("button", { name: copy.common.components.rowDelete.label("Gray") }));
  const dialog = await screen.findByRole("alertdialog", { name: copy.optionLists.deleteOption.confirmTitle("Gray") });
  fireEvent.click(within(dialog).getByRole("combobox", { name: copy.optionLists.deleteOption.replacementLabel }));
  fireEvent.click(await screen.findByRole("option", { name: copy.optionLists.deleteOption.clear({ records: 3, links: 0 }) }));
  fireEvent.click(within(dialog).getByRole("button", { name: copy.common.delete }));

  await toastOf(changeLabel.deleted(paletteList.labels, "Gray"));
  expect(api.saves[0]?.body).toMatchObject({ deleted: [testPalette[0]?.id], replacements: {}, cleared: [testPalette[0]?.id] });
});

test("deleting an option in use on a required list offers no Clear", async () => {
  const palette = await openColors();

  fireEvent.click(within(palette).getByRole("button", { name: copy.common.components.rowDelete.label("Gray") }));
  const dialog = await screen.findByRole("alertdialog", { name: copy.optionLists.deleteOption.confirmTitle("Gray") });
  fireEvent.click(within(dialog).getByRole("combobox", { name: copy.optionLists.deleteOption.replacementLabel }));
  await screen.findByRole("option", { name: "Blue" });
  expect(screen.queryByRole("option", { name: copy.optionLists.deleteOption.clear({ records: 3, links: 0 }) })).toBeNull();
});

test("quick edits save one after another, each on the list the one before left", async () => {
  const palette = await openColors();

  rename(palette, 1, "Crimson");
  fireEvent.click(within(palette).getByRole("button", { name: copy.common.components.rowDelete.label("Blue") }));

  await waitFor(() => expect(api.saves).toHaveLength(2));
  expect(api.saves.map((save) => save.body.options.map((option) => option.name))).toEqual([
    ["Gray", "Crimson", "Blue"],
    ["Gray", "Crimson"],
  ]);
  await waitFor(() => expect(names(palette)).toEqual(["Gray", "Crimson"]));
});

test("a row's menu (long press, or right click) holds its color and Delete", async () => {
  const palette = await openColors();
  const row = nameBox(palette, 1).closest("li") as HTMLElement;

  fireEvent.contextMenu(row);
  const menu = await screen.findByRole("menu");
  expect(within(menu).getAllByRole("menuitem").map((item) => item.textContent)).toEqual([copy.optionLists.colors.change, copy.common.delete]);
  fireEvent.click(within(menu).getByRole("menuitem", { name: copy.common.delete }));

  await toastOf(changeLabel.deleted(paletteList.labels, "Red"));
  expect(api.saves[0]?.body).toMatchObject({ deleted: [testPalette[1]?.id] });
});

test("the row's menu stays out of the way while its name is being typed", async () => {
  const palette = await openColors();
  const box = nameBox(palette, 1);

  act(() => box.focus());
  fireEvent.contextMenu(box);

  expect(screen.queryByRole("menu")).toBeNull();
});

test("on a phone the sections stay as tabs: the bare address opens the first", async () => {
  vi.stubGlobal("innerWidth", 400);
  window.history.replaceState(null, "", "/fields");
  render(<App />);

  const tabs = await screen.findByRole("navigation", { name: copy.optionLists.page.navLabel });
  expect(window.location.pathname).toBe("/fields/organizations");
  fireEvent.click(within(tabs).getByRole("link", { name: copy.optionLists.sections.colors }));

  expect(await screen.findByRole("region", { name: copy.optionLists.sections.colors })).toBeDefined();
  expect(screen.getByRole("heading", { level: 1, name: copy.terms.fieldsAndLists.title })).toBeDefined();
  vi.unstubAllGlobals();
});

test("a field's address opens its record type with that field's sheet, and closing it keeps the record type", async () => {
  window.history.replaceState(null, "", "/fields/organizations/location");
  render(<App />);

  const sheet = await screen.findByRole("dialog", { name: copy.terms.location.title.one });
  fireEvent.keyDown(sheet, { key: "Escape" });

  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(window.location.pathname).toBe("/fields/organizations");
});

test("a name still being typed saves when a tab link leaves the page", async () => {
  const card = await openColors();
  const box = within(card).getAllByRole("textbox", { name: copy.optionLists.name })[0] as HTMLTextAreaElement;
  box.focus();
  fireEvent.change(box, { target: { value: "Slate" } });

  fireEvent.click(within(screen.getByRole("navigation", { name: copy.optionLists.page.navLabel })).getByRole("link", { name: copy.optionLists.sections.lists }));

  await screen.findByRole("region", { name: copy.optionLists.sections.lists });
  expect(api.lists.palette?.[0]?.name).toBe("Slate");
});

test("leaving with a name typed in the New field sheet asks once", async () => {
  await openFields();
  fireEvent.click(await screen.findByRole("button", { name: copy.fields.rows.newLabel }));
  const sheet = await screen.findByRole("dialog", { name: copy.fields.newField.title });
  fireEvent.change(within(sheet).getByLabelText(customFieldSettingLabels.label), { target: { value: "Salary" } });

  const before = window.location.pathname;

  act(() => window.history.back());
  // Blockers ask one after another, so a second prompt could only come once the first is answered, and would hold the
  // page until it was answered too.
  const prompt = await screen.findByRole("alertdialog", { name: copy.common.components.discardChanges.title });
  fireEvent.click(within(prompt).getByRole("button", { name: copy.common.components.discardChanges.confirmButton }));

  await waitFor(() => expect(window.location.pathname).not.toBe(before));
  expect(screen.queryByRole("alertdialog")).toBeNull();
});
