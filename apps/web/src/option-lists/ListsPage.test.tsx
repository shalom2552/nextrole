import { optionLists } from "@jobtracker/shared";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { App } from "../App";
import { fakeOptionListsApi, testPalette } from "./fake-api";
import { listsLayout } from "./layout";

let api: ReturnType<typeof fakeOptionListsApi>;

beforeEach(() => {
  api = fakeOptionListsApi(optionLists, { palette: structuredClone(testPalette) }, { [testPalette[0]?.id as string]: 3 });
  vi.stubGlobal("fetch", api.fetch);
});

afterEach(() => {
  vi.unstubAllGlobals();
  window.history.replaceState(null, "", "/");
});

async function openLists() {
  render(<App />);
  fireEvent.click(await screen.findByRole("link", { name: "Lists" }));
  await screen.findByDisplayValue("Gray");
  return screen.getByRole("region", { name: "Palette" });
}

const names = (card: HTMLElement) =>
  within(card)
    .getAllByRole("textbox", { name: "Name" })
    .map((input) => (input as HTMLInputElement).value);

test("Lists opens from the sidebar with the Palette and its colours", async () => {
  const palette = await openLists();

  expect(screen.getByRole("heading", { level: 1, name: "Lists" })).toBeDefined();
  expect(screen.getByRole("heading", { level: 2, name: "Colours" })).toBeDefined();
  expect(names(palette)).toEqual(["Gray", "Red", "Blue"]);
  expect(within(palette).getByLabelText("Colour of Red")).toHaveProperty("value", "#ef4444");
});

test("every option list appears on the page exactly once", () => {
  const placed = listsLayout.flatMap((section) => section.lists.map((list) => list.slug));

  expect(placed.toSorted()).toEqual(optionLists.map((list) => list.slug).toSorted());
});

test("edits wait for Save, then go as one save of the whole list", async () => {
  const palette = await openLists();
  const save = within(palette).getByRole("button", { name: "Save" });
  expect(save).toHaveProperty("disabled", true);

  fireEvent.change(within(palette).getAllByRole("textbox", { name: "Name" })[1] as HTMLElement, { target: { value: "Crimson" } });
  fireEvent.change(within(palette).getByLabelText("Colour of Crimson"), { target: { value: "#dc2626" } });
  fireEvent.click(within(palette).getByRole("button", { name: "Add colour" }));
  fireEvent.change(within(palette).getAllByRole("textbox", { name: "Name" })[3] as HTMLElement, { target: { value: "Sand" } });
  expect(api.saves).toEqual([]);
  fireEvent.click(save);

  await screen.findByText("Edited Palette");
  expect(api.saves).toEqual([
    {
      slug: "palette",
      body: {
        options: [
          { id: testPalette[0]?.id, name: "Gray", colour: "#6b7280", extras: {} },
          { id: testPalette[1]?.id, name: "Crimson", colour: "#dc2626", extras: {} },
          { id: testPalette[2]?.id, name: "Blue", colour: "#3b82f6", extras: {} },
          { name: "Sand", colour: "#9ca3af", extras: {} },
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
  const palette = await openLists();

  fireEvent.change(within(palette).getAllByRole("textbox", { name: "Name" })[1] as HTMLElement, { target: { value: "Crimson" } });
  fireEvent.click(within(palette).getByRole("button", { name: "Add colour" }));
  fireEvent.click(within(palette).getByRole("button", { name: "Cancel" }));

  expect(names(palette)).toEqual(["Gray", "Red", "Blue"]);
  expect(api.saves).toEqual([]);
});

test("an unused option is marked for deletion and can be kept after all", async () => {
  const palette = await openLists();

  fireEvent.click(within(palette).getByRole("button", { name: "Delete Red" }));
  expect(await within(palette).findByText("Deleted on save")).toBeDefined();
  fireEvent.click(within(palette).getByRole("button", { name: "Keep Red" }));
  expect(within(palette).queryByText("Deleted on save")).toBeNull();

  fireEvent.click(within(palette).getByRole("button", { name: "Delete Red" }));
  await within(palette).findByText("Deleted on save");
  fireEvent.click(within(palette).getByRole("button", { name: "Save" }));

  await screen.findByText("Edited Palette");
  expect(api.saves[0]?.body).toMatchObject({ deleted: [testPalette[1]?.id], replacements: {} });
  expect(api.saves[0]?.body.options.map((option) => option.name)).toEqual(["Gray", "Blue"]);
});

test("deleting an option in use asks what replaces it, applied on save", async () => {
  const palette = await openLists();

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
  const palette = await openLists();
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
  const palette = await openLists();

  fireEvent.change(within(palette).getAllByRole("textbox", { name: "Name" })[1] as HTMLElement, { target: { value: "gray" } });
  fireEvent.click(within(palette).getByRole("button", { name: "Save" }));

  expect(await within(palette).findByText('There are two colours named "gray".')).toBeDefined();
  expect(api.saves).toEqual([]);
  expect(names(palette)).toEqual(["Gray", "gray", "Blue"]);
});

test("leaving with unsaved edits asks first", async () => {
  const palette = await openLists();

  fireEvent.change(within(palette).getAllByRole("textbox", { name: "Name" })[1] as HTMLElement, { target: { value: "Crimson" } });
  fireEvent.click(screen.getByRole("link", { name: "Settings" }));

  expect(await screen.findByRole("alertdialog", { name: "Discard unsaved changes?" })).toBeDefined();
});
