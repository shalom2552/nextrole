import { defineEntityType, locationsList, organizationKindsList, optionLists, paletteList } from "@jobtracker/shared";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { App } from "../App";
import { fakeOptionListsApi, testId, testPalette } from "./fake-api";
import { BuiltInFields } from "./BuiltInFields";
import { listsTabLists } from "./sections";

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
  fireEvent.click(await screen.findByRole("link", { name: "Fields & lists" }));
  return screen.findByRole("navigation", { name: "Fields & lists tabs" });
}

async function openColors() {
  const tabs = await openFields();
  fireEvent.click(within(tabs).getByRole("link", { name: "Colors" }));
  await screen.findByDisplayValue("Gray");
  return screen.getByRole("region", { name: "Palette" });
}

const names = (card: HTMLElement) =>
  within(card)
    .getAllByRole("textbox", { name: "Name" })
    .map((input) => (input as HTMLInputElement).value);

test("Fields & lists opens on its Lists tab: every list but the Palette, with what lists are for", async () => {
  const tabs = await openFields();

  expect(screen.getByRole("heading", { level: 1, name: "Fields & lists" })).toBeDefined();
  expect(window.location.pathname).toBe("/fields/lists");
  expect(within(tabs).getAllByRole("link").map((link) => link.textContent)).toEqual(["Lists", "Colors", "Built-in"]);
  expect(within(tabs).getByRole("link", { name: "Lists" }).getAttribute("aria-current")).toBe("page");
  const section = screen.getByRole("region", { name: "Lists" });
  expect(within(section).getByText(/^The choices offered in menus/)).toBeDefined();
  expect(within(section).getByRole("region", { name: "Organization kinds" })).toBeDefined();
  expect(within(section).getByRole("region", { name: "Locations" })).toBeDefined();
  expect(screen.queryByRole("region", { name: "Palette" })).toBeNull();
});

test("the Built-in tab has a tab per record type, each with its fields locked", async () => {
  const tabs = await openFields();
  fireEvent.click(within(tabs).getByRole("link", { name: "Built-in" }));

  const section = await screen.findByRole("region", { name: "Built-in" });
  expect(window.location.pathname).toBe("/fields/built-in");
  const types = within(section).getByRole("tablist", { name: "Record types" });
  expect(within(types).getAllByRole("tab").map((tab) => tab.textContent)).toEqual(["Organizations6"]);
  expect(within(types).getByRole("tab", { name: /Organizations/ }).getAttribute("aria-selected")).toBe("true");
  const card = within(section).getByRole("region", { name: "Organization fields" });
  expect(within(card).getAllByRole("listitem").map((item) => item.textContent)).toEqual([
    "NameText",
    "KindOption",
    "WebsiteLink",
    "LinkedIn pageLink",
    "LocationOption",
    "NotesRich text",
  ]);
  expect(card.querySelectorAll("svg.lucide-lock")).toHaveLength(1);
  expect(within(card).queryByRole("textbox")).toBeNull();
});

test("the Colors tab holds the Palette and its colors", async () => {
  const palette = await openColors();

  expect(window.location.pathname).toBe("/fields/colors");
  expect(names(palette)).toEqual(["Gray", "Red", "Blue"]);
  expect(within(palette).getByLabelText("Color of Red")).toHaveProperty("value", "#ef4444");
});

test("Palette rows show each color as a control named for its row, never as a hex code", async () => {
  const palette = await openColors();

  for (const name of ["Gray", "Red", "Blue"]) expect(within(palette).getByLabelText(`Color of ${name}`)).toBeDefined();
  expect(within(palette).queryByText(/#[0-9a-f]{6}/i)).toBeNull();
});

test("a new record type gets its own tab on Built-in with no edit", () => {
  const type = (slug: string, singular: string, plural: string, label: string) =>
    defineEntityType({
      slug,
      labels: { singular, plural },
      titleField: "name",
      fields: [{ key: "name", label, kind: "text" }],
      searchable: ["name"],
      recordPage: { facts: [] },
      capabilities: { taggable: true, linkable: true, inNav: true },
    });
  render(<BuiltInFields types={[type("organizations", "Organization", "Organizations", "Org name"), type("contacts", "Contact", "Contacts", "Full name")]} />);

  expect(screen.getAllByRole("tab").map((tab) => tab.textContent)).toEqual(["Organizations1", "Contacts1"]);
  expect(screen.getByText("Org name")).toBeDefined();
  fireEvent.click(screen.getByRole("tab", { name: /Contacts/ }));
  expect(screen.getByRole("region", { name: "Contact fields" })).toBeDefined();
  expect(screen.getByText("Full name")).toBeDefined();
  expect(screen.queryByText("Org name")).toBeNull();
});

test("the bare Fields & lists address opens the first tab", async () => {
  window.history.replaceState(null, "", "/fields");
  render(<App />);

  expect(await screen.findByRole("region", { name: "Organization kinds" })).toBeDefined();
  expect(window.location.pathname).toBe("/fields/lists");
});

test("every option list is on the page: the Palette on Colors, the rest on Lists", () => {
  const onLists = listsTabLists().map((list) => list.slug);

  expect([paletteList.slug, ...onLists].toSorted()).toEqual(optionLists.map((list) => list.slug).toSorted());
  expect(onLists).toContain(organizationKindsList.slug);
  expect(onLists).toContain(locationsList.slug);
});

const nameBox = (card: HTMLElement, index: number) => within(card).getAllByRole("textbox", { name: "Name" })[index] as HTMLInputElement;

function rename(card: HTMLElement, index: number, name: string) {
  const box = nameBox(card, index);
  box.focus();
  fireEvent.change(box, { target: { value: name } });
  fireEvent.keyDown(box, { key: "Enter" });
}

const toastOf = async (label: string) => (await screen.findByText(label)).closest("li") as HTMLElement;

test("a rename saves on Enter, as one save of the whole list, with no Save button", async () => {
  const palette = await openColors();
  expect(within(palette).queryByRole("button", { name: "Save" })).toBeNull();

  rename(palette, 1, "Crimson");

  const toast = await toastOf("Edited Palette");
  expect(within(toast).queryByRole("button", { name: "Undo" })).toBeNull();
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
});

test("a name the list refuses shows why at the name and saves nothing; Escape puts it back", async () => {
  const palette = await openColors();

  rename(palette, 1, "gray");

  const error = await within(palette).findByRole("alert");
  expect(error.textContent).toBe('There are two colors named "gray".');
  expect(nameBox(palette, 1).getAttribute("aria-describedby")).toBe(error.id);
  expect(api.saves).toEqual([]);
  fireEvent.keyDown(nameBox(palette, 1), { key: "Escape" });
  expect(names(palette)).toEqual(["Gray", "Red", "Blue"]);
});

test("a color saves when the picker closes on it", async () => {
  const palette = await openColors();

  fireEvent.change(within(palette).getByLabelText("Color of Red"), { target: { value: "#dc2626" } });

  await toastOf("Edited Palette");
  expect(api.saves).toHaveLength(1);
  expect(api.saves[0]?.body.options[1]).toEqual({ id: testPalette[1]?.id, name: "Red", color: "#dc2626", extras: {} });
});

test("the add input adds an option on Enter and empties for the next", async () => {
  const palette = await openColors();
  const add = within(palette).getByRole("textbox", { name: "New color" });
  expect(add.getAttribute("placeholder")).toBe("Option, Enter to add");

  fireEvent.change(add, { target: { value: "Sand" } });
  fireEvent.keyDown(add, { key: "Enter" });

  await toastOf('Added "Sand"');
  expect(add).toHaveProperty("value", "");
  await waitFor(() => expect(names(palette)).toEqual(["Gray", "Red", "Blue", "Sand"]));
});

test("the add input refuses a name already in the list and says why", async () => {
  const palette = await openColors();
  const add = within(palette).getByRole("textbox", { name: "New color" });

  fireEvent.change(add, { target: { value: "red" } });
  fireEvent.keyDown(add, { key: "Enter" });

  expect((await within(palette).findByRole("alert")).textContent).toBe('A color named "red" exists.');
  expect(add).toHaveProperty("value", "red");
  expect(api.fetch.mock.calls.some(([, init]) => init?.method === "POST")).toBe(false);
});

test("an unused option is deleted at once, and its toast names it and offers Undo", async () => {
  const palette = await openColors();

  fireEvent.click(within(palette).getByRole("button", { name: "Delete Red" }));

  const toast = await toastOf('Deleted "Red"');
  expect(within(toast).getByRole("button", { name: "Undo" })).toBeDefined();
  expect(api.saves[0]?.body).toMatchObject({ deleted: [testPalette[1]?.id], replacements: {} });
  expect(api.saves[0]?.body.options.map((option) => option.name)).toEqual(["Gray", "Blue"]);
  await waitFor(() => expect(names(palette)).toEqual(["Gray", "Blue"]));
});

test("deleting an option in use asks what replaces it, then deletes it", async () => {
  const palette = await openColors();

  fireEvent.click(within(palette).getByRole("button", { name: "Delete Gray" }));
  const dialog = await screen.findByRole("alertdialog", { name: 'Delete "Gray"?' });
  expect(within(dialog).getByText("3 records use it. Move them to:")).toBeDefined();
  expect(within(dialog).getByRole("button", { name: "Delete" })).toHaveProperty("disabled", true);
  expect(api.saves).toEqual([]);
  fireEvent.click(within(dialog).getByRole("combobox", { name: "Replacement" }));
  fireEvent.click(await screen.findByRole("option", { name: "Blue" }));
  fireEvent.click(within(dialog).getByRole("button", { name: "Delete" }));

  await toastOf('Deleted "Gray"');
  expect(api.saves[0]?.body).toMatchObject({
    options: [{ name: "Red" }, { name: "Blue" }],
    deleted: [testPalette[0]?.id],
    replacements: { [testPalette[0]?.id as string]: testPalette[2]?.id },
  });
});

test("quick edits save one after another, each on the list the one before left", async () => {
  const palette = await openColors();

  rename(palette, 1, "Crimson");
  fireEvent.click(within(palette).getByRole("button", { name: "Delete Blue" }));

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
  expect(within(menu).getAllByRole("menuitem").map((item) => item.textContent)).toEqual(["Change color", "Delete"]);
  fireEvent.click(within(menu).getByRole("menuitem", { name: "Delete" }));

  await toastOf('Deleted "Red"');
  expect(api.saves[0]?.body).toMatchObject({ deleted: [testPalette[1]?.id] });
});

test("the row's menu stays out of the way while its name is being typed", async () => {
  const palette = await openColors();
  const box = nameBox(palette, 1);

  act(() => box.focus());
  fireEvent.contextMenu(box);

  expect(screen.queryByRole("menu")).toBeNull();
});
