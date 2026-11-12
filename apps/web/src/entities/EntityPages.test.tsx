import { type EntityRecord, type Option, optionLists } from "@jobtracker/shared";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { App } from "../App";
import { fakeOptionListsApi, testId, testPalette } from "../option-lists/fake-api";
import { fakeEntitiesApi, testRecord } from "./fake-api";
import { wideField } from "./field-grid";

const types: Option[] = ["Employer", "Course"].map((name, index) => ({
  id: testId(20 + index),
  name,
  position: index,
  color: testPalette[index]?.id as string,
  extras: {},
}));
const employer = types[0] as Option;
const course = types[1] as Option;

const acme = testRecord(1, {
  name: "Acme",
  types: [employer.id],
  website: "https://acme.com",
  linkedin: null,
  location: "Tel Aviv",
  notes: null,
});
const bootcamp = testRecord(2, { name: "Bootcamp", types: [course.id], website: null, linkedin: null, location: null, notes: null });

let api: ReturnType<typeof fakeEntitiesApi>;

function setup(organizations: EntityRecord[] = [acme, bootcamp], references: Record<string, number> = {}) {
  const lists = fakeOptionListsApi(optionLists, {
    palette: structuredClone(testPalette),
    "organization-types": structuredClone(types),
  });
  api = fakeEntitiesApi({ organizations: structuredClone(organizations) }, lists.fetch, references);
  vi.stubGlobal("fetch", api.fetch);
}

beforeEach(() => setup());

afterEach(() => {
  vi.unstubAllGlobals();
  window.history.replaceState(null, "", "/");
});

async function openList() {
  render(<App />);
  fireEvent.click(await screen.findByRole("link", { name: "Organizations" }));
  await screen.findByRole("heading", { level: 1, name: "Organizations" });
}

async function openAcme() {
  await openList();
  fireEvent.click(await screen.findByRole("link", { name: "Acme" }));
  await screen.findByRole("heading", { level: 1, name: "Acme" });
  return screen.getByRole("region", { name: "Details" });
}

async function editAcme() {
  await openAcme();
  fireEvent.click(screen.getByRole("button", { name: "Edit" }));
  return screen.getByRole("region", { name: "Details" });
}

// The toast showing `message`.
function toastOf(message: HTMLElement): HTMLElement {
  const toast = message.closest("li");
  if (!toast) throw new Error("toast not found");
  return toast;
}

// What a reader sees: hidden copies (an OverflowList's measuring row) left out.
function shownText(element: Element): string {
  const copy = element.cloneNode(true) as Element;
  for (const hidden of copy.querySelectorAll("[aria-hidden]")) hidden.remove();
  return copy.textContent ?? "";
}

// Each field of the read-only Details card as label and value.
function shownFields(details: HTMLElement) {
  return within(details)
    .getAllByRole("term")
    .map((term) => [term.textContent, shownText(term.nextElementSibling as Element)]);
}

async function pickOption(label: string, name: string) {
  fireEvent.click(screen.getByRole("combobox", { name: label }));
  fireEvent.click(await screen.findByRole("option", { name }));
  fireEvent.keyDown(document.activeElement as Element, { key: "Escape" });
}

test("Organizations opens from Collections with every Organization and its main fields", async () => {
  render(<App />);
  const collections = await screen.findByRole("group", { name: "Collections" });
  fireEvent.click(await within(collections).findByRole("link", { name: "Organizations" }));
  await screen.findByRole("heading", { level: 1, name: "Organizations" });

  const rows = await screen.findAllByRole("row");
  await within(rows[1] as HTMLElement).findAllByText("Employer");
  expect(within(rows[0] as HTMLElement).getAllByRole("columnheader").map((cell) => cell.textContent)).toEqual([
    "Name",
    "Types",
    "Website",
    "LinkedIn page",
    "Location",
  ]);
  expect(within(rows[1] as HTMLElement).getAllByRole("cell").map(shownText)).toEqual([
    "Acme",
    "Employer",
    "acme.com",
    "",
    "Tel Aviv",
  ]);
  expect(within(rows[1] as HTMLElement).getByRole("link", { name: "acme.com" }).getAttribute("href")).toBe("https://acme.com");
  expect(within(rows[2] as HTMLElement).getByText("Bootcamp")).toBeDefined();
});

test("an empty list says so", async () => {
  setup([]);
  await openList();

  expect(await screen.findByText("No organizations yet.")).toBeDefined();
});

test("New organization creates one from the dialog and stays on the list", async () => {
  await openList();

  fireEvent.click(screen.getByRole("button", { name: "New organization" }));
  const dialog = await screen.findByRole("dialog", { name: "New organization" });
  fireEvent.change(within(dialog).getByRole("textbox", { name: "Name" }), { target: { value: "Globex" } });
  await pickOption("Types", "Course");
  fireEvent.click(within(dialog).getByRole("button", { name: "Create" }));

  expect(await screen.findByText('Added Organization "Globex"')).toBeDefined();
  expect(await screen.findByRole("link", { name: "Globex" })).toBeDefined();
  expect(screen.getByRole("heading", { level: 1, name: "Organizations" })).toBeDefined();
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(api.writes).toEqual([{ method: "POST", url: "/api/entities/organizations", body: { name: "Globex", types: [course.id] } }]);
});

test("the dialog needs a name", async () => {
  await openList();

  fireEvent.click(screen.getByRole("button", { name: "New organization" }));
  const dialog = await screen.findByRole("dialog", { name: "New organization" });
  fireEvent.click(within(dialog).getByRole("button", { name: "Create" }));

  expect(await within(dialog).findByText("Name is required.")).toBeDefined();
  expect(api.writes).toEqual([]);
});

test("Edit list in the dialog opens the list editor on top; a rename saves there, and Back returns to the form with its draft", async () => {
  await openList();
  fireEvent.click(screen.getByRole("button", { name: "New organization" }));
  const dialog = await screen.findByRole("dialog", { name: "New organization" });
  fireEvent.change(within(dialog).getByRole("textbox", { name: "Name" }), { target: { value: "Globex" } });
  fireEvent.click(within(dialog).getByRole("combobox", { name: "Types" }));
  fireEvent.click(await screen.findByRole("option", { name: "Edit Organization types..." }));

  expect(screen.queryByRole("listbox")).toBeNull();
  expect(screen.getByRole("dialog", { name: "Organization types" })).toBe(dialog);
  const names = await within(dialog).findAllByRole("textbox", { name: "Name" });
  act(() => (names[1] as HTMLElement).focus());
  fireEvent.change(names[1] as HTMLElement, { target: { value: "School" } });
  fireEvent.keyDown(names[1] as HTMLElement, { key: "Enter" });

  expect(await screen.findByText("Edited Organization types")).toBeDefined();
  fireEvent.click(within(dialog).getByRole("button", { name: "Back" }));
  await screen.findByRole("dialog", { name: "New organization" });
  expect(within(dialog).getByRole("textbox", { name: "Name" })).toHaveProperty("value", "Globex");
  await pickOption("Types", "School");
  fireEvent.click(within(dialog).getByRole("button", { name: "Create" }));

  await screen.findByText('Added Organization "Globex"');
  expect(api.writes.at(-1)).toEqual({ method: "POST", url: "/api/entities/organizations", body: { name: "Globex", types: [course.id] } });
});

test("Full form carries the dialog's values to a page with every field", async () => {
  await openList();

  fireEvent.click(screen.getByRole("button", { name: "New organization" }));
  const dialog = await screen.findByRole("dialog", { name: "New organization" });
  fireEvent.change(within(dialog).getByRole("textbox", { name: "Name" }), { target: { value: "Globex" } });
  fireEvent.click(within(dialog).getByRole("button", { name: "Full form" }));

  await screen.findByRole("heading", { level: 1, name: "New organization" });
  const details = screen.getByRole("region", { name: "Details" });
  expect(within(details).getByRole("textbox", { name: "Name" })).toHaveProperty("value", "Globex");
  fireEvent.change(within(details).getByRole("textbox", { name: "Location" }), { target: { value: "Haifa" } });
  fireEvent.click(within(details).getByRole("button", { name: "Save" }));

  await screen.findByRole("heading", { level: 1, name: "Organizations" });
  expect(await screen.findByRole("link", { name: "Globex" })).toBeDefined();
  expect(screen.queryByRole("alertdialog")).toBeNull();
  expect(api.writes).toEqual([
    {
      method: "POST",
      url: "/api/entities/organizations",
      body: { name: "Globex", types: [], website: null, linkedin: null, location: "Haifa", notes: null },
    },
  ]);
});

async function openNewPage() {
  await openList();
  fireEvent.click(screen.getByRole("button", { name: "New organization" }));
  fireEvent.click(within(await screen.findByRole("dialog", { name: "New organization" })).getByRole("button", { name: "Full form" }));
  await screen.findByRole("heading", { level: 1, name: "New organization" });
  return screen.getByRole("region", { name: "Details" });
}

test("Cancel on the full form returns to the list", async () => {
  const details = await openNewPage();

  fireEvent.click(within(details).getByRole("button", { name: "Cancel" }));

  expect(await screen.findByRole("heading", { level: 1, name: "Organizations" })).toBeDefined();
  expect(api.writes).toEqual([]);
});

test("the full form's breadcrumb links back to the list", async () => {
  await openNewPage();

  fireEvent.click(within(screen.getByRole("navigation", { name: "breadcrumb" })).getByRole("link", { name: "Organizations" }));

  expect(await screen.findByRole("heading", { level: 1, name: "Organizations" })).toBeDefined();
});

test("Cancel on the full form asks first when something was typed", async () => {
  const details = await openNewPage();
  fireEvent.change(within(details).getByRole("textbox", { name: "Name" }), { target: { value: "Globex" } });

  fireEvent.click(within(details).getByRole("button", { name: "Cancel" }));
  const confirm = await screen.findByRole("alertdialog", { name: "Discard unsaved changes?" });
  fireEvent.click(within(confirm).getByRole("button", { name: "Keep editing" }));
  await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
  expect(within(details).getByRole("textbox", { name: "Name" })).toHaveProperty("value", "Globex");

  fireEvent.click(within(details).getByRole("button", { name: "Cancel" }));
  fireEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Discard" }));

  expect(await screen.findByRole("heading", { level: 1, name: "Organizations" })).toBeDefined();
  expect(api.writes).toEqual([]);
});

test("the record opens read only, every field shown, empty ones as Empty", async () => {
  const details = await openAcme();

  expect(within(details).queryByRole("textbox")).toBeNull();
  expect(within(details).queryByRole("button", { name: "Save" })).toBeNull();
  await within(details).findByText("Employer");
  expect(shownFields(details)).toEqual([
    ["Name", "Acme"],
    ["Types", "Employer"],
    ["Website", "acme.com"],
    ["LinkedIn page", "Empty"],
    ["Location", "Tel Aviv"],
    ["Notes", "Empty"],
  ]);
  const site = within(details).getByRole("link", { name: "acme.com" });
  expect(site.getAttribute("href")).toBe("https://acme.com");
  expect(site.getAttribute("target")).toBe("_blank");
  expect(site.getAttribute("title")).toBe("https://acme.com");
});

test("the URL input hints at the address to type; a text input hints nothing", async () => {
  const details = await editAcme();

  expect(within(details).getByRole("textbox", { name: "Website" }).getAttribute("placeholder")).toBe("https://…");
  expect(within(details).getByRole("textbox", { name: "Location" }).getAttribute("placeholder")).toBeNull();
});

test("Edit and Delete sit on the Details card, not the page bar; Delete stays there while editing", async () => {
  const details = await openAcme();
  const bar = screen.getByRole("heading", { level: 1, name: "Acme" }).closest("header") as HTMLElement;

  expect(within(details).getByRole("button", { name: "Edit" })).toBeDefined();
  expect(within(details).getByRole("button", { name: "Delete" })).toBeDefined();
  expect(within(bar).queryByRole("button", { name: "Edit" })).toBeNull();
  expect(within(bar).queryByRole("button", { name: "Delete" })).toBeNull();

  fireEvent.click(within(details).getByRole("button", { name: "Edit" }));
  const form = screen.getByRole("region", { name: "Details" });
  expect(within(form).getByRole("button", { name: "Delete" })).toBeDefined();
  expect(within(bar).queryByRole("button", { name: "Delete" })).toBeNull();
});

test("the record's breadcrumb links back to the list", async () => {
  await openAcme();

  const list = within(screen.getByRole("navigation", { name: "breadcrumb" })).getByRole("link", { name: "Organizations" });
  expect(list.getAttribute("href")).toBe("/organizations");
  fireEvent.click(list);

  expect(await screen.findByRole("heading", { level: 1, name: "Organizations" })).toBeDefined();
});

test("fields sit in two columns; rich text takes both, in view and edit alike", async () => {
  const details = await openAcme();
  const wide = (region: HTMLElement) =>
    [...region.querySelectorAll(`[class~="${wideField}"]`)].map((item) => item.querySelector("dt, label, [data-slot=field-label]")?.textContent);

  expect(wide(details)).toEqual(["Notes"]);
  fireEvent.click(screen.getByRole("button", { name: "Edit" }));
  expect(wide(screen.getByRole("region", { name: "Details" }))).toEqual(["Notes"]);
});

test("Edit shows the form with View in Edit's place; Cancel returns to the read-only card", async () => {
  const details = await editAcme();

  expect(screen.queryByRole("button", { name: "Edit" })).toBeNull();
  expect(within(details).getByRole("button", { name: "View" })).toBeDefined();
  const location = within(details).getByRole("textbox", { name: "Location" });
  fireEvent.change(location, { target: { value: "Haifa" } });
  fireEvent.click(within(details).getByRole("button", { name: "Cancel" }));

  const view = screen.getByRole("region", { name: "Details" });
  expect(within(view).queryByRole("textbox")).toBeNull();
  expect(within(view).getByText("Tel Aviv")).toBeDefined();
  expect(screen.getByRole("button", { name: "Edit" })).toBeDefined();
  expect(api.writes).toEqual([]);
});

test("View with no changes returns to the read-only card at once", async () => {
  const details = await editAcme();

  fireEvent.click(within(details).getByRole("button", { name: "View" }));

  const view = screen.getByRole("region", { name: "Details" });
  expect(within(view).queryByRole("textbox")).toBeNull();
  expect(within(view).getByRole("button", { name: "Edit" })).toBeDefined();
  expect(screen.queryByRole("alertdialog")).toBeNull();
});

test("View with changes asks first; Keep editing keeps them, Discard returns to the read-only card without sending", async () => {
  const details = await editAcme();
  fireEvent.change(within(details).getByRole("textbox", { name: "Location" }), { target: { value: "Haifa" } });

  fireEvent.click(within(details).getByRole("button", { name: "View" }));
  fireEvent.click(await screen.findByRole("button", { name: "Keep editing" }));
  await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
  expect(within(details).getByRole("textbox", { name: "Location" })).toHaveProperty("value", "Haifa");

  fireEvent.click(within(details).getByRole("button", { name: "View" }));
  fireEvent.click(await screen.findByRole("button", { name: "Discard" }));

  const view = screen.getByRole("region", { name: "Details" });
  await waitFor(() => expect(within(view).queryByRole("textbox")).toBeNull());
  expect(within(view).getByText("Tel Aviv")).toBeDefined();
  expect(within(view).getByRole("button", { name: "Edit" })).toBeDefined();
  expect(api.writes).toEqual([]);
});

test("an edit waits for Save, sends only what changed, then returns to the read-only card", async () => {
  const details = await editAcme();
  const save = within(details).getByRole("button", { name: "Save" });
  expect(save).toHaveProperty("disabled", true);
  expect(within(details).getByRole("textbox", { name: "Website" })).toHaveProperty("value", "https://acme.com");

  fireEvent.change(within(details).getByRole("textbox", { name: "Location" }), { target: { value: "Haifa" } });
  expect(api.writes).toEqual([]);
  fireEvent.click(save);

  const toast = toastOf(await screen.findByText('Edited Organization "Acme"'));
  expect(within(toast).queryByRole("button", { name: "Undo" })).toBeNull();
  expect(api.writes).toEqual([{ method: "PATCH", url: `/api/entities/organizations/${acme.id}`, body: { location: "Haifa" } }]);
  const view = screen.getByRole("region", { name: "Details" });
  expect(await within(view).findByText("Haifa")).toBeDefined();
  expect(within(view).queryByRole("textbox")).toBeNull();
});

test("after a save, leaving the page does not ask", async () => {
  const details = await editAcme();
  fireEvent.change(within(details).getByRole("textbox", { name: "Location" }), { target: { value: "Haifa" } });
  fireEvent.click(within(details).getByRole("button", { name: "Save" }));
  await screen.findByText('Edited Organization "Acme"');

  fireEvent.click(within(screen.getByRole("group", { name: "Collections" })).getByRole("link", { name: "Organizations" }));

  expect(await screen.findByRole("heading", { level: 1, name: "Organizations" })).toBeDefined();
  expect(screen.queryByRole("alertdialog")).toBeNull();
});

test("leaving while editing with changes asks first", async () => {
  const details = await editAcme();
  fireEvent.change(within(details).getByRole("textbox", { name: "Location" }), { target: { value: "Haifa" } });

  fireEvent.click(within(screen.getByRole("group", { name: "Collections" })).getByRole("link", { name: "Organizations" }));

  expect(await screen.findByRole("alertdialog", { name: "Discard unsaved changes?" })).toBeDefined();
});

test("an invalid edit shows its error by the field and is not sent", async () => {
  const details = await editAcme();

  fireEvent.change(within(details).getByRole("textbox", { name: "Website" }), { target: { value: "ftp://acme" } });
  fireEvent.click(within(details).getByRole("button", { name: "Save" }));

  expect(await within(details).findByText("Website must be a web address like https://example.com.")).toBeDefined();
  expect(api.writes).toEqual([]);
});

test("Delete removes an Organization nothing points at, with a toast whose Undo undoes it", async () => {
  await openAcme();

  fireEvent.click(screen.getByRole("button", { name: "Delete" }));

  await screen.findByRole("heading", { level: 1, name: "Organizations" });
  const toast = toastOf(await screen.findByText('Deleted Organization "Acme"'));
  expect(api.writes).toEqual([{ method: "DELETE", url: `/api/entities/organizations/${acme.id}`, body: undefined }]);
  fireEvent.click(within(toast).getByRole("button", { name: "Undo" }));
  await waitFor(() => expect(api.fetch).toHaveBeenCalledWith("/api/changes/change-1/undo", expect.objectContaining({ method: "POST" })));
});

test("a new toast replaces the last one", async () => {
  const details = await editAcme();
  fireEvent.change(within(details).getByRole("textbox", { name: "Location" }), { target: { value: "Haifa" } });
  fireEvent.click(within(details).getByRole("button", { name: "Save" }));
  await screen.findByText('Edited Organization "Acme"');

  fireEvent.click(screen.getByRole("button", { name: "Delete" }));

  expect(await screen.findByText('Deleted Organization "Acme"')).toBeDefined();
  await waitFor(() => expect(screen.queryByText('Edited Organization "Acme"')).toBeNull());
});

test("Delete asks first when other records point at the Organization", async () => {
  setup([acme], { [acme.id]: 2 });
  await openAcme();

  fireEvent.click(screen.getByRole("button", { name: "Delete" }));
  const confirm = await screen.findByRole("alertdialog", { name: 'Delete "Acme"?' });
  expect(within(confirm).getByText("2 records point at it and will change with it.")).toBeDefined();
  fireEvent.click(within(confirm).getByRole("button", { name: "Cancel" }));
  expect(api.writes).toEqual([]);

  fireEvent.click(screen.getByRole("button", { name: "Delete" }));
  fireEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Delete" }));

  await screen.findByRole("heading", { level: 1, name: "Organizations" });
  expect(api.writes).toHaveLength(1);
});

test("a record that no longer exists says so", async () => {
  render(<App />);
  window.history.pushState(null, "", `/organizations/${testId(99)}`);
  fireEvent.popState(window);

  expect(await screen.findByText("There is no such Organization.")).toBeDefined();
});
