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
const places: Option[] = ["Haifa", "Tel Aviv"].map((name, index) => ({
  id: testId(30 + index),
  name,
  position: index,
  color: testPalette[index]?.id as string,
  extras: {},
}));
const haifa = places[0] as Option;
const telAviv = places[1] as Option;

const acme = testRecord(1, {
  name: "Acme",
  types: [employer.id],
  website: "https://acme.com",
  linkedin: null,
  location: telAviv.id,
  notes: null,
});
const bootcamp = testRecord(2, { name: "Bootcamp", types: [course.id], website: null, linkedin: null, location: null, notes: null });

let api: ReturnType<typeof fakeEntitiesApi>;

function setup(organizations: EntityRecord[] = [acme, bootcamp], references: Record<string, number> = {}) {
  const lists = fakeOptionListsApi(optionLists, {
    palette: structuredClone(testPalette),
    "organization-types": structuredClone(types),
    locations: structuredClone(places),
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
  await screen.findByText("Employer");
}

const box = (name: string) => screen.getByRole("textbox", { name }) as HTMLInputElement;

// Types into a field edited in place, as a person would: focus, then the new text.
function typeInto(name: string, text: string) {
  act(() => box(name).focus());
  fireEvent.change(box(name), { target: { value: text } });
}

async function openMoreMenu() {
  fireEvent.pointerDown(screen.getByRole("button", { name: "More actions" }), { button: 0, ctrlKey: false });
  return screen.findByRole("menu");
}

async function deleteFromMenu() {
  fireEvent.click(within(await openMoreMenu()).getByRole("menuitem", { name: "Delete" }));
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
  expect(api.writes).toEqual([{ method: "POST", url: "/api/entities/organizations", body: { name: "Globex", types: [course.id], location: null } }]);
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
  fireEvent.click(await screen.findByRole("button", { name: "Edit Organization types" }));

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
  expect(api.writes.at(-1)).toEqual({ method: "POST", url: "/api/entities/organizations", body: { name: "Globex", types: [course.id], location: null } });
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
  await pickOption("Location", "Haifa");
  fireEvent.click(within(details).getByRole("button", { name: "Save" }));

  await screen.findByRole("heading", { level: 1, name: "Organizations" });
  expect(await screen.findByRole("link", { name: "Globex" })).toBeDefined();
  expect(screen.queryByRole("alertdialog")).toBeNull();
  expect(api.writes).toEqual([
    {
      method: "POST",
      url: "/api/entities/organizations",
      body: { name: "Globex", types: [], website: null, linkedin: null, location: haifa.id, notes: null },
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

test("a record's page: the name and its facts in the header, the notes box, then the other fields in Details", async () => {
  await openAcme();

  expect(box("Name").value).toBe("Acme");
  expect(screen.getByRole("combobox", { name: "Types" }).textContent).toBe("Employer");
  expect(screen.getByRole("combobox", { name: "Location" }).textContent).toBe("Tel Aviv");
  expect(screen.getByRole("textbox", { name: "Notes" })).toBeDefined();
  const details = screen.getByRole("region", { name: "Details" });
  expect(within(details).getAllByRole("textbox")).toHaveLength(2);
  expect(within(details).getByRole("textbox", { name: "Website" })).toHaveProperty("value", "acme.com");
  expect(within(details).getByRole("textbox", { name: "LinkedIn page" }).getAttribute("placeholder")).toBe("https://…");
  expect(screen.queryByRole("button", { name: "Edit" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Save" })).toBeNull();
});

test("a link edited in place reads without its scheme until focused, then shows all of it", async () => {
  await openAcme();

  expect(box("Website").value).toBe("acme.com");
  act(() => box("Website").focus());
  expect(box("Website").value).toBe("https://acme.com");
  act(() => box("Website").blur());
  expect(box("Website").value).toBe("acme.com");
  expect(api.writes).toEqual([]);
});

test("an empty value hints at what it holds: a fact its label, a Details field its kind's hint or Empty", async () => {
  setup([bootcamp]);
  await openList();
  fireEvent.click(await screen.findByRole("link", { name: "Bootcamp" }));
  await screen.findByRole("heading", { level: 1, name: "Bootcamp" });

  expect(screen.getByRole("combobox", { name: "Location" }).textContent).toBe("Location");
  expect(box("Website").getAttribute("placeholder")).toBe("https://…");
  expect(box("LinkedIn page").getAttribute("placeholder")).toBe("https://…");
});

test("a typed value saves alone on Enter, with no Undo in its toast", async () => {
  await openAcme();

  typeInto("Name", "Acme Labs");
  expect(api.writes).toEqual([]);
  fireEvent.keyDown(box("Name"), { key: "Enter" });

  const toast = toastOf(await screen.findByText('Edited Organization "Acme Labs"'));
  expect(within(toast).queryByRole("button", { name: "Undo" })).toBeNull();
  expect(api.writes).toEqual([{ method: "PATCH", url: `/api/entities/organizations/${acme.id}`, body: { name: "Acme Labs" } }]);
  expect(box("Name").value).toBe("Acme Labs");
});

test("a typed value saves on leaving the field", async () => {
  await openAcme();

  typeInto("Name", "Acme Labs");
  act(() => box("Name").blur());

  await screen.findByText('Edited Organization "Acme Labs"');
  expect(api.writes).toEqual([{ method: "PATCH", url: `/api/entities/organizations/${acme.id}`, body: { name: "Acme Labs" } }]);
});

test("Escape puts the saved value back and sends nothing", async () => {
  await openAcme();

  typeInto("Name", "Acme Labs");
  fireEvent.keyDown(box("Name"), { key: "Escape" });
  act(() => box("Name").blur());

  expect(box("Name").value).toBe("Acme");
  expect(api.writes).toEqual([]);
});

test("the name saves in place and the page bar follows it", async () => {
  await openAcme();

  typeInto("Name", "Acme Labs");
  fireEvent.keyDown(box("Name"), { key: "Enter" });

  expect(await screen.findByRole("heading", { level: 1, name: "Acme Labs" })).toBeDefined();
  expect(api.writes).toEqual([{ method: "PATCH", url: `/api/entities/organizations/${acme.id}`, body: { name: "Acme Labs" } }]);
});

test("an invalid value shows its error at the field and is not sent", async () => {
  await openAcme();

  typeInto("Website", "ftp://acme");
  fireEvent.keyDown(box("Website"), { key: "Enter" });
  expect(await screen.findByText("Website must be a web address like https://example.com.")).toBeDefined();
  expect(box("Website").getAttribute("aria-invalid")).toBe("true");

  typeInto("Name", "");
  fireEvent.keyDown(box("Name"), { key: "Enter" });
  expect(await screen.findByText("Name is required.")).toBeDefined();
  expect(api.writes).toEqual([]);
});

test("a choice saves at once", async () => {
  await openAcme();

  fireEvent.click(screen.getByRole("combobox", { name: "Types" }));
  fireEvent.click(await screen.findByRole("option", { name: "Course" }));

  await screen.findByText('Edited Organization "Acme"');
  expect(api.writes).toEqual([
    { method: "PATCH", url: `/api/entities/organizations/${acme.id}`, body: { types: [employer.id, course.id] } },
  ]);
});

test("Delete waits in the more menu at the record header's top right, not in the page bar", async () => {
  await openAcme();

  const bar = screen.getByRole("heading", { level: 1 }).closest("header") as HTMLElement;
  expect(within(bar).queryByRole("button", { name: "More actions" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Delete" })).toBeNull();
  expect(within(await openMoreMenu()).getAllByRole("menuitem").map((item) => item.textContent)).toEqual(["Delete"]);
});

test("the record's breadcrumb links back to the list", async () => {
  await openAcme();

  const list = within(screen.getByRole("navigation", { name: "breadcrumb" })).getByRole("link", { name: "Organizations" });
  expect(list.getAttribute("href")).toBe("/organizations");
  fireEvent.click(list);

  expect(await screen.findByRole("heading", { level: 1, name: "Organizations" })).toBeDefined();
});

test("Delete removes an Organization nothing points at, with a toast whose Undo undoes it", async () => {
  await openAcme();

  await deleteFromMenu();

  await screen.findByRole("heading", { level: 1, name: "Organizations" });
  const toast = toastOf(await screen.findByText('Deleted Organization "Acme"'));
  expect(api.writes).toEqual([{ method: "DELETE", url: `/api/entities/organizations/${acme.id}`, body: undefined }]);
  fireEvent.click(within(toast).getByRole("button", { name: "Undo" }));
  await waitFor(() => expect(api.fetch).toHaveBeenCalledWith("/api/changes/change-1/undo", expect.objectContaining({ method: "POST" })));
});

test("a new toast replaces the last one", async () => {
  await openAcme();
  typeInto("LinkedIn page", "https://linkedin.com/company/acme");
  fireEvent.keyDown(box("LinkedIn page"), { key: "Enter" });
  await screen.findByText('Edited Organization "Acme"');

  await deleteFromMenu();

  expect(await screen.findByText('Deleted Organization "Acme"')).toBeDefined();
  await waitFor(() => expect(screen.queryByText('Edited Organization "Acme"')).toBeNull());
});

test("Delete asks first when other records point at the Organization", async () => {
  setup([acme], { [acme.id]: 2 });
  await openAcme();

  await deleteFromMenu();
  const confirm = await screen.findByRole("alertdialog", { name: 'Delete "Acme"?' });
  expect(within(confirm).getByText("2 records point at it and will change with it.")).toBeDefined();
  fireEvent.click(within(confirm).getByRole("button", { name: "Cancel" }));
  expect(api.writes).toEqual([]);

  await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
  await deleteFromMenu();
  fireEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Delete" }));

  await screen.findByRole("heading", { level: 1, name: "Organizations" });
  expect(api.writes).toHaveLength(1);
});

test("the full form hints at the address to type in a URL input, and nothing in a text input", async () => {
  const details = await openNewPage();

  expect(within(details).getByRole("textbox", { name: "Website" }).getAttribute("placeholder")).toBe("https://…");
  expect(within(details).getByRole("textbox", { name: "Name" }).getAttribute("placeholder")).toBeNull();
});

test("the full form's fields sit in two columns; rich text takes both", async () => {
  const details = await openNewPage();

  const wide = [...details.querySelectorAll(`[class~="${wideField}"]`)].map((item) => item.querySelector("label, [data-slot=field-label]")?.textContent);
  expect(wide).toEqual(["Notes"]);
});

test("a record that no longer exists says so", async () => {
  render(<App />);
  window.history.pushState(null, "", `/organizations/${testId(99)}`);
  fireEvent.popState(window);

  expect(await screen.findByText("There is no such Organization.")).toBeDefined();
});
