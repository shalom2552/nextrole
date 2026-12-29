import { copy, customFieldSettingLabels, optionLists, paletteList, stagesList } from "@nextrole/shared";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { App } from "../App";
import { fakeOptionListsApi, testPalette } from "./fake-api";

let api: ReturnType<typeof fakeOptionListsApi>;

beforeEach(() => {
  api = fakeOptionListsApi(optionLists, { palette: structuredClone(testPalette), locations: [] });
  vi.stubGlobal("fetch", api.fetch);
});

afterEach(() => {
  vi.unstubAllGlobals();
  window.history.replaceState(null, "", "/");
});

async function openFields(path = "/fields/organizations") {
  window.history.replaceState(null, "", path);
  render(<App />);
  return screen.findByRole("navigation", { name: copy.optionLists.page.navLabel });
}

async function openColors() {
  await openFields("/fields/colors");
  await screen.findByDisplayValue("Gray");
  return screen.getByRole("region", { name: copy.optionLists.sections.colors });
}

const names = (card: HTMLElement) =>
  within(card)
    .getAllByRole("textbox", { name: copy.optionLists.name })
    .map((input) => (input as HTMLTextAreaElement).value);

test("Fields & Lists opens from the sidebar on the first record type, with Fields, Lists, Stages, Colors and Built-In", async () => {
  render(<App />);
  fireEvent.click(await screen.findByRole("link", { name: copy.app.nav.fields }));
  const tabs = await screen.findByRole("navigation", { name: copy.optionLists.page.navLabel });

  expect(screen.getByRole("heading", { level: 1, name: copy.terms.fieldsAndLists.title })).toBeDefined();
  expect(window.location.pathname).toBe("/fields/applications");
  expect(
    within(tabs)
      .getAllByRole("link")
      .map((link) => link.textContent),
  ).toEqual([copy.optionLists.sections.fields, copy.optionLists.sections.lists, copy.optionLists.sections.stages, copy.optionLists.sections.colors, copy.optionLists.sections.builtIn]);
  expect(within(tabs).getByRole("link", { name: copy.optionLists.sections.fields }).getAttribute("aria-current")).toBe("page");
  const types = screen.getByRole("navigation", { name: copy.optionLists.page.recordTypesLabel });
  expect(
    within(types)
      .getAllByRole("link")
      .map((link) => link.textContent),
  ).toEqual([copy.terms.application, copy.terms.organization, copy.terms.contact, copy.terms.interaction, copy.terms.note, copy.terms.task].map((noun) => noun.title.many));
  expect(within(types).getByRole("link", { name: copy.terms.application.title.many }).getAttribute("aria-current")).toBe("page");
  expect(await screen.findByRole("button", { name: copy.terms.organization.title.one })).toBeDefined();
  expect(screen.getByText(copy.optionLists.fields.description)).toBeDefined();

  fireEvent.click(within(tabs).getByRole("link", { name: copy.optionLists.sections.builtIn }));
  expect(await screen.findByRole("region", { name: copy.optionLists.sections.builtIn })).toBeDefined();
  expect(window.location.pathname).toBe("/fields/built-in");
});

test("a record type link opens that type's fields, built-in ones marked, with Fields still the current section", async () => {
  await openFields();
  fireEvent.click(within(screen.getByRole("navigation", { name: copy.optionLists.page.recordTypesLabel })).getByRole("link", { name: copy.terms.contact.title.many }));

  await waitFor(() => expect(window.location.pathname).toBe("/fields/contacts"));
  const section = await screen.findByRole("region", { name: copy.optionLists.sections.fields });
  expect(await within(section).findByRole("button", { name: copy.records.fields.email })).toBeDefined();
  expect(
    within(screen.getByRole("navigation", { name: copy.optionLists.page.navLabel }))
      .getByRole("link", { name: copy.optionLists.sections.fields })
      .getAttribute("aria-current"),
  ).toBe("page");
  expect(within(section).getAllByRole("img", { name: copy.fields.sheet.builtInLabel }).length).toBeGreaterThan(0);
});

test("the Colors tab holds the Palette, each color a control named for its row, never a hex code", async () => {
  const palette = await openColors();

  expect(names(palette)).toEqual(["Gray", "Red", "Blue"]);
  expect(within(palette).getByLabelText(copy.optionLists.colors.colorOf("Red"))).toHaveProperty("value", "#ef4444");
  for (const name of ["Gray", "Blue"]) expect(within(palette).getByLabelText(copy.optionLists.colors.colorOf(name))).toBeDefined();
  expect(within(palette).queryByText(/#[0-9a-f]{6}/i)).toBeNull();
});

test("only the Palette and Stages have their own section, so every other list is on Lists", () => {
  const ownSections = optionLists.filter((list) => list.ownSection).map((list) => list.slug);

  expect(ownSections.toSorted()).toEqual([paletteList.slug, stagesList.slug].toSorted());
});

test("a Fields page opened at desktop width leaves focus where it was: no dialog opened, none to return from", async () => {
  vi.stubGlobal("innerWidth", 1440);
  window.history.replaceState(null, "", "/fields/organizations");
  render(<App />);

  expect(await screen.findByRole("button", { name: copy.records.fields.name })).toBeDefined();
  expect(document.activeElement).toBe(document.body);
});

test("on a phone the sections stay as tabs: the bare address opens the first", async () => {
  vi.stubGlobal("innerWidth", 400);
  window.history.replaceState(null, "", "/fields");
  render(<App />);

  const tabs = await screen.findByRole("navigation", { name: copy.optionLists.page.navLabel });
  expect(window.location.pathname).toBe("/fields/applications");
  fireEvent.click(within(tabs).getByRole("link", { name: copy.optionLists.sections.colors }));

  expect(await screen.findByRole("region", { name: copy.optionLists.sections.colors })).toBeDefined();
  expect(screen.getByRole("heading", { level: 1, name: copy.terms.fieldsAndLists.title })).toBeDefined();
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
  const closing = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(closing);
  expect(closing.defaultPrevented).toBe(true);

  const before = window.location.pathname;

  act(() => window.history.back());
  const prompt = await screen.findByRole("alertdialog", { name: copy.common.components.discardChanges.title });
  fireEvent.click(within(prompt).getByRole("button", { name: copy.common.components.discardChanges.confirmButton }));

  await waitFor(() => expect(window.location.pathname).not.toBe(before));
  expect(screen.queryByRole("alertdialog")).toBeNull();
});
