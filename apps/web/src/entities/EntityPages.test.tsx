import { type EntityRecord, type Option, optionLists } from "@jobtracker/shared";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { App } from "../App";
import { type CustomFieldListing } from "../custom-fields/api";
import { fakeCustomFieldsApi, testCustomField } from "../custom-fields/fake-api";
import { fakeOptionListsApi, testId, testPalette } from "../option-lists/fake-api";
import { fakeEntitiesApi, testRecord } from "./fake-api";
import { webEntityParts } from "./parts";

const kinds: Option[] = ["Employer", "Course"].map((name, index) => ({
  id: testId(20 + index),
  name,
  position: index,
  color: testPalette[index]?.id as string,
  extras: {},
}));
const employer = kinds[0] as Option;
const course = kinds[1] as Option;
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
  kind: employer.id,
  website: "https://acme.com",
  linkedin: null,
  location: telAviv.id,
  notes: null,
});
const bootcamp = testRecord(2, { name: "Bootcamp", kind: course.id, website: null, linkedin: null, location: null, notes: null });

let api: ReturnType<typeof fakeEntitiesApi>;

function setup(organizations: EntityRecord[] = [acme, bootcamp], references: Record<string, number> = {}, customFields: CustomFieldListing[] = []) {
  const lists = fakeOptionListsApi(optionLists, {
    palette: structuredClone(testPalette),
    "organization-kinds": structuredClone(kinds),
    locations: structuredClone(places),
  });
  api = fakeEntitiesApi({ records: { organizations: structuredClone(organizations) }, fallback: lists.fetch, references });
  vi.stubGlobal("fetch", fakeCustomFieldsApi(customFields, api.fetch).fetch);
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

const box = (name: string) => screen.getByRole("textbox", { name }) as HTMLTextAreaElement;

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
    "Kind",
    "Industry",
    "Size",
    "Website",
    "LinkedIn page",
    "Location",
  ]);
  expect(within(rows[1] as HTMLElement).getAllByRole("cell").map(shownText)).toEqual([
    "Acme",
    "Employer",
    "",
    "",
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

  expect(await screen.findByText("No organizations yet")).toBeDefined();
  const create = screen.getAllByRole("button", { name: "New organization" });
  expect(create.length).toBeGreaterThan(1);
  fireEvent.click(create[create.length - 1] as HTMLElement);
  expect(await screen.findByRole("dialog")).toBeDefined();
});

test("an unknown URL shows Page not found inside the shell, with a Go home link", async () => {
  window.history.replaceState(null, "", "/nope");
  render(<App />);

  expect(await screen.findByRole("heading", { level: 1, name: "Page not found" })).toBeDefined();
  expect(screen.getByRole("link", { name: "Go home" }).getAttribute("href")).toBe("/");
  expect(screen.getAllByRole("link", { name: "Organizations" }).length).toBeGreaterThan(0);
});

test("New organization creates one from the dialog and stays on the list", async () => {
  await openList();

  fireEvent.click(screen.getByRole("button", { name: "New organization" }));
  const dialog = await screen.findByRole("dialog", { name: "New organization" });
  fireEvent.change(within(dialog).getByRole("textbox", { name: "Name" }), { target: { value: "Globex" } });
  fireEvent.click(within(dialog).getByRole("combobox", { name: "Kind" }));
  fireEvent.click(await screen.findByRole("option", { name: "Course" }));
  fireEvent.click(within(dialog).getByRole("button", { name: "Create" }));

  expect(await screen.findByText('Added Organization “Globex”')).toBeDefined();
  expect(await screen.findByRole("link", { name: "Globex" })).toBeDefined();
  expect(screen.getByRole("heading", { level: 1, name: "Organizations" })).toBeDefined();
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(api.writes).toEqual([{ method: "POST", url: "/api/entities/organizations", body: { name: "Globex", kind: course.id, location: null } }]);
});

test("the dialog needs a name", async () => {
  await openList();

  fireEvent.click(screen.getByRole("button", { name: "New organization" }));
  const dialog = await screen.findByRole("dialog", { name: "New organization" });
  fireEvent.click(within(dialog).getByRole("button", { name: "Create" }));

  expect(await within(dialog).findByText("Name is required.")).toBeDefined();
  expect(api.writes).toEqual([]);
});

test("closing the dialog with a typed name asks before dropping it", async () => {
  await openList();

  fireEvent.click(screen.getByRole("button", { name: "New organization" }));
  const dialog = await screen.findByRole("dialog", { name: "New organization" });
  fireEvent.change(within(dialog).getByRole("textbox", { name: "Name" }), { target: { value: "Globex" } });
  fireEvent.keyDown(dialog, { key: "Escape" });

  const confirm = await screen.findByRole("alertdialog");
  fireEvent.click(within(confirm).getByRole("button", { name: "Discard" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(api.writes).toEqual([]);
});

test("Edit list in the dialog opens the list editor on top; a rename saves there, and Back returns to the form with its draft", async () => {
  await openList();
  fireEvent.click(screen.getByRole("button", { name: "New organization" }));
  const dialog = await screen.findByRole("dialog", { name: "New organization" });
  fireEvent.change(within(dialog).getByRole("textbox", { name: "Name" }), { target: { value: "Globex" } });
  fireEvent.click(within(dialog).getByRole("combobox", { name: "Kind" }));
  fireEvent.click(await screen.findByRole("button", { name: "Edit list" }));

  expect(screen.queryByRole("listbox")).toBeNull();
  expect(screen.getByRole("dialog", { name: "Organization kinds" })).toBe(dialog);
  const names = await within(dialog).findAllByRole("textbox", { name: "Name" });
  act(() => (names[1] as HTMLElement).focus());
  fireEvent.change(names[1] as HTMLElement, { target: { value: "School" } });
  fireEvent.keyDown(names[1] as HTMLElement, { key: "Enter" });

  expect(await screen.findByText("Edited Organization kinds")).toBeDefined();
  fireEvent.click(within(dialog).getByRole("button", { name: "Back" }));
  await screen.findByRole("dialog", { name: "New organization" });
  expect(within(dialog).getByRole("textbox", { name: "Name" })).toHaveProperty("value", "Globex");
  fireEvent.click(within(dialog).getByRole("combobox", { name: "Kind" }));
  fireEvent.click(await screen.findByRole("option", { name: "School" }));
  fireEvent.click(within(dialog).getByRole("button", { name: "Create" }));

  await screen.findByText('Added Organization “Globex”');
  expect(api.writes.at(-1)).toEqual({ method: "POST", url: "/api/entities/organizations", body: { name: "Globex", kind: course.id, location: null } });
});

test("Open full page carries the dialog's values to a draft of the record's page; Save creates it and opens its page", async () => {
  await openList();

  fireEvent.click(screen.getByRole("button", { name: "New organization" }));
  const dialog = await screen.findByRole("dialog", { name: "New organization" });
  fireEvent.change(within(dialog).getByRole("textbox", { name: "Name" }), { target: { value: "Globex" } });
  fireEvent.click(within(dialog).getByRole("button", { name: "Open full page" }));

  await screen.findByRole("heading", { level: 1, name: "New organization" });
  expect(box("Name").value).toBe("Globex");
  expect(screen.getByRole("textbox", { name: "Notes" })).toBeDefined();
  expect(within(screen.getByRole("region", { name: "Details" })).getByRole("textbox", { name: "Website" })).toBeDefined();
  await pickOption("Location", "Haifa");
  typeInto("Website", "https://globex.com");
  act(() => box("Website").blur());
  expect(api.writes).toEqual([]);
  fireEvent.click(screen.getByRole("button", { name: "Save" }));

  expect(await screen.findByRole("heading", { level: 1, name: "Globex" })).toBeDefined();
  expect(await screen.findByText('Added Organization “Globex”')).toBeDefined();
  expect(screen.queryByRole("alertdialog")).toBeNull();
  expect(api.writes).toEqual([
    {
      method: "POST",
      url: "/api/entities/organizations",
      body: { name: "Globex", kind: null, industry: null, size: null, website: "https://globex.com", linkedin: null, location: haifa.id, notes: null },
    },
  ]);
});

async function openNewPage() {
  await openList();
  fireEvent.click(screen.getByRole("button", { name: "New organization" }));
  fireEvent.click(within(await screen.findByRole("dialog", { name: "New organization" })).getByRole("button", { name: "Open full page" }));
  await screen.findByRole("heading", { level: 1, name: "New organization" });
}

test("the draft's name hints New organization, and Save without one shows the error there and sends nothing", async () => {
  await openNewPage();

  expect(box("Name").getAttribute("placeholder")).toBe("New organization");
  fireEvent.click(screen.getByRole("button", { name: "Save" }));

  expect(await screen.findByRole("alert")).toBeDefined();
  expect(box("Name").getAttribute("aria-invalid")).toBe("true");
  expect(api.writes).toEqual([]);
});

test("Cancel on the full form returns to the list", async () => {
  await openNewPage();

  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

  expect(await screen.findByRole("heading", { level: 1, name: "Organizations" })).toBeDefined();
  expect(api.writes).toEqual([]);
});

test("the full form's breadcrumb links back to the list", async () => {
  await openNewPage();

  fireEvent.click(within(screen.getByRole("navigation", { name: "breadcrumb" })).getByRole("link", { name: "Organizations" }));

  expect(await screen.findByRole("heading", { level: 1, name: "Organizations" })).toBeDefined();
});

test("Cancel on the full form asks first when something was typed", async () => {
  await openNewPage();
  typeInto("Name", "Globex");
  act(() => box("Name").blur());

  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
  const confirm = await screen.findByRole("alertdialog", { name: "Discard unsaved changes?" });
  fireEvent.click(within(confirm).getByRole("button", { name: "Keep editing" }));
  await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
  expect(box("Name").value).toBe("Globex");

  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
  fireEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Discard" }));

  expect(await screen.findByRole("heading", { level: 1, name: "Organizations" })).toBeDefined();
  expect(api.writes).toEqual([]);
});

test("a record's page: the name and its facts in the header, the notes box, then the other fields in Details", async () => {
  await openAcme();

  expect(box("Name").value).toBe("Acme");
  expect(screen.getByRole("combobox", { name: "Kind" }).textContent).toBe("Employer");
  expect(screen.getByRole("combobox", { name: "Location" }).textContent).toBe("Tel Aviv");
  expect(screen.getByRole("textbox", { name: "Notes" })).toBeDefined();
  const details = screen.getByRole("region", { name: "Details" });
  expect(within(details).getAllByRole("textbox")).toHaveLength(2);
  expect(within(details).getByRole("textbox", { name: "Website" })).toHaveProperty("value", "acme.com");
  expect(within(details).getByRole("textbox", { name: "LinkedIn page" }).getAttribute("placeholder")).toBe("https://…");
  expect(screen.queryByRole("button", { name: "Edit" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Save" })).toBeNull();
});

test("a type's related cards show below a record's page, and not on a draft", async () => {
  const { related } = webEntityParts.organizations;
  webEntityParts.organizations.related = (record) => <section aria-label="Related">Related to {record.values.name as string}</section>;
  try {
    await openAcme();
    expect(screen.getByRole("region", { name: "Related" }).textContent).toBe("Related to Acme");

    fireEvent.click(screen.getAllByRole("link", { name: "Organizations" })[0] as HTMLElement);
    fireEvent.click(await screen.findByRole("button", { name: "New organization" }));
    fireEvent.click(within(await screen.findByRole("dialog", { name: "New organization" })).getByRole("button", { name: "Open full page" }));
    await screen.findByRole("heading", { level: 1, name: "New organization" });
    expect(screen.queryByRole("region", { name: "Related" })).toBeNull();
  } finally {
    webEntityParts.organizations.related = related;
  }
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

  const toast = toastOf(await screen.findByText('Edited Organization “Acme Labs”'));
  expect(within(toast).queryByRole("button", { name: "Undo" })).toBeNull();
  expect(api.writes).toEqual([{ method: "PATCH", url: `/api/entities/organizations/${acme.id}`, body: { name: "Acme Labs" } }]);
  expect(box("Name").value).toBe("Acme Labs");
});

test("a typed value saves on leaving the field", async () => {
  await openAcme();

  typeInto("Name", "Acme Labs");
  act(() => box("Name").blur());

  await screen.findByText('Edited Organization “Acme Labs”');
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

test("an invalid value goes back to the saved one with a toast giving the reason, and is not sent", async () => {
  await openAcme();
  const saved = box("Website").value;

  typeInto("Website", "ftp://acme");
  fireEvent.keyDown(box("Website"), { key: "Enter" });
  expect(await screen.findByText("Website must be a web address like https://example.com.")).toBeDefined();
  await waitFor(() => expect(box("Website").value).toBe(saved));
  expect(box("Website").getAttribute("aria-invalid")).toBeNull();

  typeInto("Name", "");
  fireEvent.keyDown(box("Name"), { key: "Enter" });
  expect(await screen.findByText("Name is required.")).toBeDefined();
  await waitFor(() => expect(box("Name").value).toBe("Acme"));
  expect(api.writes).toEqual([]);
});

test("a choice saves at once", async () => {
  await openAcme();

  fireEvent.click(screen.getByRole("combobox", { name: "Kind" }));
  fireEvent.click(await screen.findByRole("option", { name: "Course" }));

  await screen.findByText('Edited Organization “Acme”');
  expect(api.writes).toEqual([
    { method: "PATCH", url: `/api/entities/organizations/${acme.id}`, body: { kind: course.id } },
  ]);
});

test("Delete waits in the more menu at the record header's top right, not in the page bar", async () => {
  await openAcme();

  const bar = screen.getByRole("heading", { level: 1 }).closest("header") as HTMLElement;
  expect(within(bar).queryByRole("button", { name: "More actions" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Delete" })).toBeNull();
  expect(within(await openMoreMenu()).getAllByRole("menuitem").map((item) => item.textContent)).toEqual(["Edit fields", "Delete"]);
});

test("Edit fields in the more menu links to the type's Fields page", async () => {
  await openAcme();

  const item = within(await openMoreMenu()).getByRole("menuitem", { name: "Edit fields" });
  expect(item.closest("a")?.getAttribute("href") ?? item.getAttribute("href")).toBe("/fields/organizations");
});

test("the record's breadcrumb links back to the list", async () => {
  await openAcme();

  const list = within(screen.getByRole("navigation", { name: "breadcrumb" })).getByRole("link", { name: "Organizations" });
  expect(list.getAttribute("href")).toBe("/organizations");
  fireEvent.click(list);

  expect(await screen.findByRole("heading", { level: 1, name: "Organizations" })).toBeDefined();
});

async function confirmDelete() {
  fireEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Delete" }));
}

test("Delete goes at once when nothing points at the Organization, then a toast's Undo undoes it", async () => {
  await openAcme();

  await deleteFromMenu();

  await screen.findByRole("heading", { level: 1, name: "Organizations" });
  const toast = toastOf(await screen.findByText('Deleted Organization “Acme”'));
  expect(api.writes).toEqual([{ method: "DELETE", url: `/api/entities/organizations/${acme.id}`, body: undefined }]);
  fireEvent.click(within(toast).getByRole("button", { name: "Undo" }));
  await waitFor(() => expect(api.fetch).toHaveBeenCalledWith("/api/changes/change-1/undo", expect.objectContaining({ method: "POST" })));
});

test("a new toast replaces the last one", async () => {
  await openAcme();
  typeInto("LinkedIn page", "https://linkedin.com/company/acme");
  fireEvent.keyDown(box("LinkedIn page"), { key: "Enter" });

  await deleteFromMenu();

  expect(await screen.findByText('Deleted Organization “Acme”')).toBeDefined();
  await waitFor(() => expect(screen.queryByText('Edited Organization “Acme”')).toBeNull());
});

test("Delete says how many records point at the Organization", async () => {
  setup([acme], { [acme.id]: 2 });
  await openAcme();

  await deleteFromMenu();
  const confirm = await screen.findByRole("alertdialog", { name: 'Delete “Acme”?' });
  expect(within(confirm).getByText("2 records point at it and will change with it.")).toBeDefined();
  fireEvent.click(within(confirm).getByRole("button", { name: "Cancel" }));
  expect(api.writes).toEqual([]);

  await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
  await deleteFromMenu();
  await confirmDelete();

  await screen.findByRole("heading", { level: 1, name: "Organizations" });
  expect(api.writes).toHaveLength(1);
});

test("a record that no longer exists says so and links back to the list", async () => {
  render(<App />);
  window.history.pushState(null, "", `/organizations/${testId(99)}`);
  fireEvent.popState(window);

  expect(await screen.findByText("Organization not found")).toBeDefined();
  expect(document.title).toBe("Organization not found - JobTracker");
  expect(screen.getByRole("link", { name: "Back to organizations" }).getAttribute("href")).toBe("/organizations");
});

const contactKinds: Option[] = ["Friend", "Recruiter"].map((name, index) => ({
  id: testId(40 + index),
  name,
  position: index,
  color: testPalette[index]?.id as string,
  extras: {},
}));
const methodKinds: Option[] = ["LinkedIn", "WhatsApp"].map((name, index) => ({
  id: testId(50 + index),
  name,
  position: index,
  color: testPalette[index]?.id as string,
  extras: {},
}));
const [friend, recruiter] = contactKinds as [Option, Option];
const [linkedin, whatsapp] = methodKinds as [Option, Option];

const jane = testRecord(3, {
  name: "Jane Doe",
  kinds: [friend.id, recruiter.id],
  email: "jane@example.com",
  phone: "+1 555 123 4567",
  location: haifa.id,
  methods: [
    { id: testId(60), option: linkedin.id, value: "linkedin.com/in/jane" },
    { id: testId(61), option: whatsapp.id, value: "+1 555 123 4567" },
  ],
  notes: null,
});

function setupContacts() {
  const lists = fakeOptionListsApi(optionLists, {
    palette: structuredClone(testPalette),
    locations: structuredClone(places),
    "contact-kinds": structuredClone(contactKinds),
    "contact-method-kinds": structuredClone(methodKinds),
  });
  api = fakeEntitiesApi({ records: { contacts: [structuredClone(jane)] }, fallback: lists.fetch });
  vi.stubGlobal("fetch", fakeCustomFieldsApi([], api.fetch).fetch);
}

async function openJane() {
  render(<App />);
  fireEvent.click(await screen.findByRole("link", { name: "Contacts" }));
  fireEvent.click(await screen.findByRole("link", { name: "Jane Doe" }));
  await screen.findByRole("heading", { level: 1, name: "Jane Doe" });
}

test("Contacts lists a created Contact", async () => {
  setupContacts();
  render(<App />);
  fireEvent.click(await screen.findByRole("link", { name: "Contacts" }));

  expect(await screen.findByRole("heading", { level: 1, name: "Contacts" })).toBeDefined();
  expect(await screen.findByRole("link", { name: "Jane Doe" })).toBeDefined();
});

test("a Contact's page: kinds and location on the facts line, email and phone in Details with links, then its methods", async () => {
  setupContacts();
  await openJane();

  expect((await screen.findByRole("combobox", { name: "Location" })).textContent).toBe("Haifa");
  const details = screen.getByRole("region", { name: "Details" });
  expect(screen.getByRole("combobox", { name: "Kind" }).textContent).toBe("Friend, Recruiter");
  expect(within(details).getByRole("textbox", { name: "Email" })).toHaveProperty("value", "jane@example.com");
  expect(within(details).getByRole("textbox", { name: "Phone" })).toHaveProperty("value", "+1 555 123 4567");
  expect(within(details).getByRole("link", { name: "Email Email" }).getAttribute("href")).toBe("mailto:jane@example.com");
  expect(within(details).getByRole("link", { name: "Call Phone" }).getAttribute("href")).toMatch(/^tel:/);

  const methods = within(within(details).getByRole("group", { name: "Contact methods" }));
  const rows = methods.getAllByRole("listitem");
  expect(rows).toHaveLength(2);
  expect(await within(rows[0] as HTMLElement).findByText("LinkedIn")).toBeDefined();
  expect(within(rows[0] as HTMLElement).getByRole("textbox", { name: "Value" })).toHaveProperty("value", "linkedin.com/in/jane");
  expect(within(rows[0] as HTMLElement).getByRole("link", { name: "Open linkedin.com/in/jane" }).getAttribute("href")).toBe("https://linkedin.com/in/jane");
  expect(await within(rows[1] as HTMLElement).findByText("WhatsApp")).toBeDefined();
  expect(within(rows[1] as HTMLElement).queryByRole("link")).toBeNull();
});

test("adding a method row in place sends the whole methods list with the new row", async () => {
  setupContacts();
  await openJane();
  await screen.findByText("LinkedIn");

  fireEvent.click(screen.getByRole("combobox", { name: "New kind" }));
  fireEvent.click(await screen.findByRole("option", { name: "WhatsApp" }));
  typeInto("New value", "+1 555 000 1111");
  act(() => box("New value").blur());

  await screen.findByText('Edited Contact “Jane Doe”');
  expect(api.writes).toEqual([
    {
      method: "PATCH",
      url: `/api/entities/contacts/${jane.id}`,
      body: {
        methods: [
          { id: testId(60), option: linkedin.id, value: "linkedin.com/in/jane" },
          { id: testId(61), option: whatsapp.id, value: "+1 555 123 4567" },
          { option: whatsapp.id, value: "+1 555 000 1111" },
        ],
      },
    },
  ]);
});

const industry = testCustomField(5, { entityType: "organizations", label: "Sector", kind: "text", showInTable: true });
const size = testCustomField(6, { entityType: "organizations", label: "Headcount", kind: "number", min: null, max: null });
const withIndustry = testRecord(1, { ...acme.values, [industry.id]: "Software", [size.id]: 50 });

test("a record's page shows custom fields in Details after the built-ins, and saves one in place", async () => {
  setup([withIndustry], {}, [industry, size]);
  await openAcme();

  const details = screen.getByRole("region", { name: "Details" });
  expect(within(details).getAllByRole("textbox")).toHaveLength(3);
  expect(within(details).getByRole("textbox", { name: "Sector" })).toHaveProperty("value", "Software");
  expect(within(details).getByLabelText("Headcount")).toBeDefined();

  typeInto("Sector", "Fintech");
  act(() => box("Sector").blur());
  await waitFor(() => expect(api.writes).toEqual([{ method: "PATCH", url: `/api/entities/organizations/${withIndustry.id}`, body: { [industry.id]: "Fintech" } }]));
});

test("the new page has a custom field in its form and sends its value", async () => {
  setup([], {}, [industry]);
  await openList();
  fireEvent.click(screen.getAllByRole("button", { name: "New organization" })[0] as HTMLElement);
  fireEvent.click(await screen.findByRole("button", { name: "Open full page" }));

  await screen.findByRole("heading", { level: 1, name: "New organization" });
  await within(screen.getByRole("region", { name: "Details" })).findByRole("textbox", { name: "Sector" });
  typeInto("Name", "Globex");
  typeInto("Sector", "Retail");
  act(() => box("Sector").blur());
  fireEvent.click(screen.getByRole("button", { name: "Save" }));

  await screen.findByRole("heading", { level: 1, name: "Globex" });
  expect(api.writes[0]?.body).toMatchObject({ name: "Globex", [industry.id]: "Retail" });
});

test("the list shows a custom field as a column only when it is set to show in the table", async () => {
  setup([withIndustry], {}, [industry, size]);
  await openList();

  const rows = await screen.findAllByRole("row");
  expect(within(rows[0] as HTMLElement).getAllByRole("columnheader").map((cell) => cell.textContent)).toEqual([
    "Name",
    "Kind",
    "Industry",
    "Size",
    "Website",
    "LinkedIn page",
    "Location",
    "Sector",
  ]);
  expect(within(rows[1] as HTMLElement).getByText("Software")).toBeDefined();
});

const partner = testCustomField(7, { entityType: "organizations", label: "Partner", kind: "relation", target: "organizations", several: false, showInTable: true });
const peers = testCustomField(8, { entityType: "organizations", label: "Peers", kind: "relation", target: "organizations", several: true });
const linked = testRecord(1, { ...acme.values, [partner.id]: bootcamp.id, [peers.id]: [bootcamp.id] });

function setupRelations(record: EntityRecord) {
  setup([record, bootcamp], {}, [partner, peers]);
}

test("a single relation shows its record, picks another by search and clears", async () => {
  setupRelations({ ...linked, values: { ...linked.values, [partner.id]: null } });
  await openAcme();

  const trigger = await screen.findByRole("button", { name: "Partner" });
  expect(trigger.textContent).toBe("Set partner");
  fireEvent.click(trigger);
  fireEvent.click(await screen.findByRole("option", { name: /Bootcamp/ }));
  await waitFor(() => expect(api.writes).toEqual([{ method: "PATCH", url: `/api/entities/organizations/${acme.id}`, body: { [partner.id]: bootcamp.id } }]));
  await waitFor(() => expect(screen.getByRole("button", { name: "Partner" }).textContent).toBe("Bootcamp"));

  fireEvent.click(screen.getByRole("link", { name: "Open Bootcamp" }));
  await screen.findByRole("heading", { level: 1, name: "Bootcamp" });
});

test("clearing a single relation saves null", async () => {
  setupRelations(linked);
  await openAcme();

  fireEvent.click(await screen.findByRole("button", { name: "Clear Partner" }));

  await waitFor(() => expect(api.writes).toEqual([{ method: "PATCH", url: `/api/entities/organizations/${acme.id}`, body: { [partner.id]: null } }]));
});

test("a several relation lists chips that link to the record, removes one and adds one", async () => {
  setupRelations({ ...linked, values: { ...linked.values, [peers.id]: [bootcamp.id] } });
  await openAcme();

  const group = await screen.findByRole("group", { name: "Peers" });
  expect(within(group).getByRole("link", { name: "Bootcamp" }).getAttribute("href")).toBe(`/organizations/${bootcamp.id}`);
  fireEvent.click(within(group).getByRole("button", { name: "Remove Bootcamp" }));
  await waitFor(() => expect(api.writes.at(-1)?.body).toEqual({ [peers.id]: [] }));

  fireEvent.click(within(await screen.findByRole("group", { name: "Peers" })).getByRole("button", { name: "Add" }));
  fireEvent.click(await screen.findByRole("option", { name: /Bootcamp/ }));
  await waitFor(() => expect(api.writes.map((w) => w.body)).toEqual([{ [peers.id]: [] }, { [peers.id]: [bootcamp.id] }]));
  expect(within(screen.getByRole("group", { name: "Peers" })).getByRole("link", { name: "Bootcamp" })).toBeDefined();
});

test("the list shows a relation's titles", async () => {
  setupRelations(linked);
  await openList();

  const rows = await screen.findAllByRole("row");
  expect(within(rows[0] as HTMLElement).getAllByRole("columnheader").map((cell) => cell.textContent)).toContain("Partner");
  expect(within(rows[1] as HTMLElement).getAllByText("Bootcamp").length).toBeGreaterThan(0);
});
