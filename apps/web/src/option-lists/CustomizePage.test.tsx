import { defineEntityType, entityTypes, organizationTypesList, optionLists, paletteList } from "@jobtracker/shared";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { App } from "../App";
import { fakeOptionListsApi, testId, testPalette } from "./fake-api";
import { listsSections } from "./sections";

let api: ReturnType<typeof fakeOptionListsApi>;

beforeEach(() => {
  const organizationTypes = ["Employer", "Course"].map((name, index) => ({
    id: testId(20 + index),
    name,
    position: index,
    color: testPalette[index]?.id as string,
    extras: { canEmploy: index === 0 },
  }));
  api = fakeOptionListsApi(
    optionLists,
    { palette: structuredClone(testPalette), "organization-types": organizationTypes },
    { [testPalette[0]?.id as string]: 3 },
  );
  vi.stubGlobal("fetch", api.fetch);
});

afterEach(() => {
  vi.unstubAllGlobals();
  window.history.replaceState(null, "", "/");
});

async function openCustomize() {
  render(<App />);
  fireEvent.click(await screen.findByRole("link", { name: "Customize" }));
  return screen.findByRole("navigation", { name: "Customize tabs" });
}

async function openColors() {
  const tabs = await openCustomize();
  fireEvent.click(within(tabs).getByRole("link", { name: "Colors" }));
  await screen.findByDisplayValue("Gray");
  return screen.getByRole("region", { name: "Palette" });
}

const names = (card: HTMLElement) =>
  within(card)
    .getAllByRole("textbox", { name: "Name" })
    .map((input) => (input as HTMLInputElement).value);

test("Customize opens on its Lists tab, a section per entity type with the lists its fields use", async () => {
  const tabs = await openCustomize();

  expect(screen.getByRole("heading", { level: 1, name: "Customize" })).toBeDefined();
  expect(window.location.pathname).toBe("/customize/lists");
  expect(within(tabs).getByRole("link", { name: "Lists" }).getAttribute("aria-current")).toBe("page");
  const section = screen.getByRole("region", { name: "Organizations" });
  expect(within(section).getByRole("region", { name: "Organization types" })).toBeDefined();
  expect(screen.queryByRole("region", { name: "Palette" })).toBeNull();
});

test("the Colors tab holds the Palette and its colors", async () => {
  const palette = await openColors();

  expect(window.location.pathname).toBe("/customize/colors");
  expect(names(palette)).toEqual(["Gray", "Red", "Blue"]);
  expect(within(palette).getByLabelText("Color of Red")).toHaveProperty("value", "#ef4444");
});

test("Palette rows show each color as a control named for its row, never as a hex code", async () => {
  const palette = await openColors();

  for (const name of ["Gray", "Red", "Blue"]) expect(within(palette).getByLabelText(`Color of ${name}`)).toBeDefined();
  expect(within(palette).queryByText(/#[0-9a-f]{6}/i)).toBeNull();
});

test("the bare Customize address opens the first tab", async () => {
  window.history.replaceState(null, "", "/customize");
  render(<App />);

  expect(await screen.findByRole("region", { name: "Organization types" })).toBeDefined();
  expect(window.location.pathname).toBe("/customize/lists");
});

test("sections come from the registry: a list shows under every type that uses it, a type without option fields has none", () => {
  const field = (key: string, list: "palette" | "organization-types", multi = false) =>
    ({ key, label: key, kind: multi ? "multiOption" : "singleOption", list }) as const;
  const type = (slug: string, plural: string, fields: readonly ReturnType<typeof field>[]) =>
    defineEntityType({
      slug,
      labels: { singular: plural, plural },
      titleField: "name",
      fields: [{ key: "name", label: "Name", kind: "text" }, ...fields],
      searchable: ["name"],
      capabilities: { taggable: true, linkable: true, inNav: true },
    });

  const sections = listsSections([
    type("companies", "Companies", [field("kind", "organization-types"), field("kinds", "organization-types", true)]),
    type("notes", "Notes", []),
    type("tags", "Tags", [field("color", "palette"), field("kind", "organization-types")]),
  ]);

  expect(sections.map((section) => [section.title, section.lists.map((list) => list.slug)])).toEqual([
    ["Companies", ["organization-types"]],
    ["Tags", ["palette", "organization-types"]],
  ]);
});

test("every option list is on the page: the Palette on Colors, the rest through a field that uses it", () => {
  const onLists = listsSections(entityTypes).flatMap((section) => section.lists.map((list) => list.slug));

  expect([paletteList.slug, ...new Set(onLists)].toSorted()).toEqual(optionLists.map((list) => list.slug).toSorted());
  expect(onLists).toContain(organizationTypesList.slug);
});

test("an extra's label shows once, as its column's header, not on every row", async () => {
  await openCustomize();
  const card = screen.getByRole("region", { name: "Organization types" });
  await within(card).findAllByRole("textbox", { name: "Name" });

  expect(within(card).getAllByText("Can employ")).toHaveLength(1);
});

test("edits wait for Save, then go as one save of the whole list", async () => {
  const palette = await openColors();
  const save = within(palette).getByRole("button", { name: "Save" });
  expect(save).toHaveProperty("disabled", true);

  fireEvent.change(within(palette).getAllByRole("textbox", { name: "Name" })[1] as HTMLElement, { target: { value: "Crimson" } });
  fireEvent.change(within(palette).getByLabelText("Color of Crimson"), { target: { value: "#dc2626" } });
  fireEvent.click(within(palette).getByRole("button", { name: "Add color" }));
  fireEvent.change(within(palette).getAllByRole("textbox", { name: "Name" })[3] as HTMLElement, { target: { value: "Sand" } });
  expect(api.saves).toEqual([]);
  fireEvent.click(save);

  const toast = (await screen.findByText("Edited Palette")).closest("li") as HTMLElement;
  expect(within(toast).queryByRole("button", { name: "Undo" })).toBeNull();
  expect(api.saves).toEqual([
    {
      slug: "palette",
      body: {
        options: [
          { id: testPalette[0]?.id, name: "Gray", color: "#6b7280", extras: {} },
          { id: testPalette[1]?.id, name: "Crimson", color: "#dc2626", extras: {} },
          { id: testPalette[2]?.id, name: "Blue", color: "#3b82f6", extras: {} },
          { name: "Sand", color: "#9ca3af", extras: {} },
        ],
        deleted: [],
        replacements: {},
      },
    },
  ]);
  await waitFor(() => expect(names(palette)).toEqual(["Gray", "Crimson", "Blue", "Sand"]));
  expect(save).toHaveProperty("disabled", true);
});

test("Cancel discards every pending edit", async () => {
  const palette = await openColors();

  fireEvent.change(within(palette).getAllByRole("textbox", { name: "Name" })[1] as HTMLElement, { target: { value: "Crimson" } });
  fireEvent.click(within(palette).getByRole("button", { name: "Add color" }));
  fireEvent.click(within(palette).getByRole("button", { name: "Cancel" }));

  expect(names(palette)).toEqual(["Gray", "Red", "Blue"]);
  expect(api.saves).toEqual([]);
});

test("an unused option is marked for deletion and can be kept after all", async () => {
  const palette = await openColors();

  fireEvent.click(within(palette).getByRole("button", { name: "Delete Red" }));
  expect(await within(palette).findByText("Deleted on save")).toBeDefined();
  fireEvent.click(within(palette).getByRole("button", { name: "Keep Red" }));
  expect(within(palette).queryByText("Deleted on save")).toBeNull();

  fireEvent.click(within(palette).getByRole("button", { name: "Delete Red" }));
  await within(palette).findByText("Deleted on save");
  fireEvent.click(within(palette).getByRole("button", { name: "Save" }));

  const toast = (await screen.findByText("Edited Palette")).closest("li") as HTMLElement;
  expect(within(toast).getByRole("button", { name: "Undo" })).toBeDefined();
  expect(api.saves[0]?.body).toMatchObject({ deleted: [testPalette[1]?.id], replacements: {} });
  expect(api.saves[0]?.body.options.map((option) => option.name)).toEqual(["Gray", "Blue"]);
});

test("deleting an option in use asks what replaces it, applied on save", async () => {
  const palette = await openColors();

  fireEvent.click(within(palette).getByRole("button", { name: "Delete Gray" }));
  const dialog = await screen.findByRole("alertdialog", { name: 'Delete "Gray"?' });
  expect(within(dialog).getByText("3 records use it. Move them to:")).toBeDefined();
  expect(within(dialog).getByRole("button", { name: "Delete" })).toHaveProperty("disabled", true);
  fireEvent.click(within(dialog).getByRole("combobox", { name: "Replacement" }));
  fireEvent.click(await screen.findByRole("option", { name: "Blue" }));
  fireEvent.click(within(dialog).getByRole("button", { name: "Delete" }));

  expect(await within(palette).findByText("Moves 3 records to Blue")).toBeDefined();
  fireEvent.click(within(palette).getByRole("button", { name: "Save" }));

  await screen.findByText("Edited Palette");
  expect(api.saves[0]?.body).toMatchObject({
    options: [{ name: "Red" }, { name: "Blue" }],
    deleted: [testPalette[0]?.id],
    replacements: { [testPalette[0]?.id as string]: testPalette[2]?.id },
  });
});

test("an option taking another's records cannot be deleted until that is undone", async () => {
  const palette = await openColors();
  fireEvent.click(within(palette).getByRole("button", { name: "Delete Gray" }));
  const dialog = await screen.findByRole("alertdialog", { name: 'Delete "Gray"?' });
  fireEvent.click(within(dialog).getByRole("combobox", { name: "Replacement" }));
  fireEvent.click(await screen.findByRole("option", { name: "Blue" }));
  fireEvent.click(within(dialog).getByRole("button", { name: "Delete" }));
  await within(palette).findByText("Moves 3 records to Blue");

  fireEvent.click(within(palette).getByRole("button", { name: "Delete Blue" }));

  expect(
    await within(palette).findByText('"Blue" takes the records of "Gray". Keep that one, or delete it with another replacement, first.'),
  ).toBeDefined();
  expect(within(palette).getByRole("button", { name: "Delete Blue" })).toBeDefined();
});

test("a save the list refuses keeps the edits and shows why", async () => {
  const palette = await openColors();

  fireEvent.change(within(palette).getAllByRole("textbox", { name: "Name" })[1] as HTMLElement, { target: { value: "gray" } });
  fireEvent.click(within(palette).getByRole("button", { name: "Save" }));

  expect(await within(palette).findByText('There are two colors named "gray".')).toBeDefined();
  expect(api.saves).toEqual([]);
  expect(names(palette)).toEqual(["Gray", "gray", "Blue"]);
});

test("leaving with unsaved edits asks first", async () => {
  const palette = await openColors();

  fireEvent.change(within(palette).getAllByRole("textbox", { name: "Name" })[1] as HTMLElement, { target: { value: "Crimson" } });
  fireEvent.click(screen.getByRole("link", { name: "Settings" }));

  expect(await screen.findByRole("alertdialog", { name: "Discard unsaved changes?" })).toBeDefined();
});
