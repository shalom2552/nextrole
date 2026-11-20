import {
  copy,
  count as countOf,
  defaultListState,
  type EntityRecord,
  type EntityReferences,
  type EntitySlug,
  type EntityType,
  emptyEntityValues,
  entityTypeOf,
  entityTypes,
  type Option,
  optionLists,
  type SavedView,
  viewNameTaken,
} from "@nextrole/shared";
import { focusManager, onlineManager } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { Editor } from "@tiptap/core";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { App } from "../App";
import type { CustomFieldListing } from "../custom-fields/api";
import { fakeCustomFieldsApi, testCustomField } from "../custom-fields/fake-api";
import { fakeOptionListsApi, testId, testPalette } from "../option-lists/fake-api";
import { fakeViewsApi, testView } from "../views/fake-api";
import { fakeEntitiesApi, testRecord } from "./fake-api";
import { webEntityParts } from "./parts";

const organizationsTitle = copy.terms.organization.title.many;
const newOrganizationLabel = copy.records.page.new(copy.terms.organization);
const organizationNotFound = copy.records.page.notFound(copy.terms.organization);
const nameLabel = copy.records.fields.name;

const kinds: Option[] = ["Employer", "Course"].map((name, index) => ({
  id: testId(20 + index),
  name,
  position: index,
  color: testPalette[index]?.id as string,
  extras: {},
}));
const employer = kinds[0] as Option;
const course = kinds[1] as Option;
const jobRoles: Option[] = ["Analyst", "Writer"].map((name, index) => ({
  id: testId(80 + index),
  name,
  position: index,
  color: testPalette[0]?.id as string,
  extras: {},
}));
const [analyst, writer] = jobRoles as [Option, Option];
const places: Option[] = ["Haifa", "Tel Aviv"].map((name, index) => ({
  id: testId(30 + index),
  name,
  position: index,
  color: testPalette[index]?.id as string,
  extras: {},
}));
const haifa = places[0] as Option;
const telAviv = places[1] as Option;

const website = testCustomField(3, { entityType: "organizations", label: "Website", kind: "url", showInTable: true });
const linkedinPage = testCustomField(4, { entityType: "organizations", label: "LinkedIn page", kind: "url" });

const acme = testRecord(1, { name: "Acme", kind: employer.id, location: telAviv.id, notes: null, [website.id]: "https://acme.com" });
const bootcamp = testRecord(2, { name: "Bootcamp", kind: course.id, location: null, notes: null });

let api: ReturnType<typeof fakeEntitiesApi>;

function setup(
  organizations: EntityRecord[] = [acme, bootcamp],
  references: Record<string, Partial<EntityReferences>> = {},
  customFields: CustomFieldListing[] = [],
) {
  const lists = fakeOptionListsApi(optionLists, {
    palette: structuredClone(testPalette),
    "organization-kinds": structuredClone(kinds),
    locations: structuredClone(places),
  });
  api = fakeEntitiesApi({ records: { organizations: structuredClone(organizations) }, fallback: fakeViewsApi([], lists.fetch).fetch, references });
  vi.stubGlobal("fetch", fakeCustomFieldsApi([website, linkedinPage, ...customFields], api.fetch).fetch);
}

beforeEach(() => setup());

afterEach(() => {
  onlineManager.setOnline(true);
  focusManager.setFocused(undefined);
  vi.unstubAllGlobals();
  window.history.replaceState(null, "", "/");
  localStorage.clear();
});

async function openList() {
  render(<App />);
  fireEvent.click(await screen.findByRole("link", { name: organizationsTitle }));
  await screen.findByRole("heading", { level: 1, name: organizationsTitle });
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
  fireEvent.pointerDown(screen.getByRole("button", { name: copy.common.moreActions }), { button: 0, ctrlKey: false });
  return screen.findByRole("menu");
}

async function deleteFromMenu() {
  fireEvent.click(within(await openMoreMenu()).getByRole("menuitem", { name: copy.records.delete.action(copy.terms.organization) }));
}

function toastOf(message: HTMLElement): HTMLElement {
  const toast = message.closest("li");
  if (!toast) throw new Error("toast not found");
  return toast;
}

// The no-matches state's button; the search box's clear and the chips' Clear share its name, as they do the same.
function emptyAction(name: string): HTMLElement {
  const state = screen.getByText(copy.lists.empty.noMatches).parentElement?.parentElement;
  if (!state) throw new Error("no empty state");
  return within(state).getByRole("button", { name });
}

// What a reader sees: hidden copies (an OverflowList's measuring row) left out.
function shownText(element: Element): string {
  const copy = element.cloneNode(true) as Element;
  for (const hidden of copy.querySelectorAll("[aria-hidden]")) hidden.remove();
  return copy.textContent ?? "";
}

type TitledRow = readonly [n: number, title: string, values: Record<string, unknown>];

// Records of a type with the given titles. A type titled by a relation gets the records it names too, titled so.
function titledRecords(type: EntityType, rows: readonly TitledRow[]): Record<string, EntityRecord[]> {
  const title = type.fields.find((field) => field.key === type.titleField);
  const own = (n: number, values: Record<string, unknown>) => testRecord(n, { ...emptyEntityValues(type), ...values });
  if (title?.kind !== "relation") return { [type.slug]: rows.map(([n, name, values]) => own(n, { [type.titleField]: name, ...values })) };
  const target = entityTypeOf(title.target) as EntityType;
  const named = rows.map(([n, name]) => testRecord(n + 300, { ...emptyEntityValues(target), [target.titleField]: name }));
  return { [target.slug]: named, [type.slug]: rows.map(([n, , values], index) => own(n, { [type.titleField]: named[index]?.id, ...values })) };
}

const titleLabel = (type: EntityType) => type.fields.find((field) => field.key === type.titleField)?.label ?? type.titleField;

async function pickOption(label: string, name: string) {
  fireEvent.click(screen.getByRole("combobox", { name: label }));
  fireEvent.click(await screen.findByRole("option", { name }));
  fireEvent.keyDown(document.activeElement as Element, { key: "Escape" });
}

// The header row shows while the records load, so wait for theirs.
async function loadedRows() {
  await waitFor(() => expect(screen.getAllByRole("row").length).toBeGreaterThan(1));
  return screen.getAllByRole("row");
}

test("Organizations opens from Collections with every Organization and its main fields", async () => {
  render(<App />);
  const collections = await screen.findByRole("group", { name: copy.app.nav.collections });
  fireEvent.click(await within(collections).findByRole("link", { name: organizationsTitle }));
  await screen.findByRole("heading", { level: 1, name: organizationsTitle });

  const rows = await loadedRows();
  await within(rows[1] as HTMLElement).findAllByText("Employer");
  expect(within(rows[0] as HTMLElement).getAllByRole("columnheader").map((cell) => cell.textContent)).toEqual([
    nameLabel,
    copy.terms.kind.title.one,
    copy.terms.location.title.one,
    "Website",
  ]);
  expect(within(rows[1] as HTMLElement).getAllByRole("cell").map(shownText)).toEqual([
    "Acme",
    "Employer",
    "Tel Aviv",
    "acme.com",
  ]);
  expect(within(rows[1] as HTMLElement).getByRole("link", { name: "acme.com" }).getAttribute("href")).toBe("https://acme.com");
  expect(within(rows[2] as HTMLElement).getByText("Bootcamp")).toBeDefined();
});

test("an empty list says so", async () => {
  setup([]);
  await openList();

  expect(await screen.findByText(copy.lists.empty.none(copy.terms.organization.title.many))).toBeDefined();
  fireEvent.click(screen.getByRole("link", { name: newOrganizationLabel }));
  expect(await screen.findByRole("heading", { level: 1, name: newOrganizationLabel })).toBeDefined();
});

test.each([
  ["on a desktop", window.innerWidth],
  ["on a phone", 400],
])("%s the list's title bar holds only its title, and New sits in the list's toolbar", async (_case, width) => {
  const before = window.innerWidth;
  window.innerWidth = width;
  try {
    window.history.replaceState(null, "", "/organizations");
    render(<App />);
    const bar = (await screen.findByRole("heading", { level: 1, name: organizationsTitle })).closest("header") as HTMLElement;
    const create = await screen.findByRole("link", { name: newOrganizationLabel });

    expect(within(bar).queryAllByRole("link")).toEqual([]);
    expect(within(bar).queryAllByRole("button")).toEqual([]);
    expect(bar.contains(create)).toBe(false);
  } finally {
    window.innerWidth = before;
  }
});

test("an unknown URL shows Page not found inside the shell, with a link to the first page", async () => {
  window.history.replaceState(null, "", "/nope");
  render(<App />);

  expect(await screen.findByRole("heading", { level: 1, name: copy.app.notFound.pageTitle })).toBeDefined();
  expect(screen.getByRole("link", { name: copy.app.notFound.goTo(copy.app.nav.dashboard) }).getAttribute("href")).toBe("/");
  expect(screen.getAllByRole("link", { name: organizationsTitle }).length).toBeGreaterThan(0);
});

async function openNewPage() {
  await openList();
  fireEvent.click(screen.getByRole("link", { name: newOrganizationLabel }));
  await screen.findByRole("heading", { level: 1, name: newOrganizationLabel });
}

test("New organization opens a draft of the record's page; Save creates it and opens its page", async () => {
  await openNewPage();

  typeInto(nameLabel, "Globex");
  act(() => box(nameLabel).blur());
  expect(screen.getByRole("textbox", { name: copy.terms.notes.title })).toBeDefined();
  expect(within(screen.getByRole("region", { name: copy.records.page.detailsTitle })).getByRole("textbox", { name: "Website" })).toBeDefined();
  await pickOption(copy.terms.location.title.one, "Haifa");
  typeInto("Website", "https://globex.com");
  act(() => box("Website").blur());
  expect(api.writes).toEqual([]);
  fireEvent.click(screen.getByRole("button", { name: copy.common.save }));

  expect(await screen.findByRole("heading", { level: 1, name: "Globex" })).toBeDefined();
  expect(await screen.findByText(copy.changes.added(copy.terms.organization, "Globex"))).toBeDefined();
  expect(screen.queryByRole("alertdialog")).toBeNull();
  expect(api.writes).toEqual([
    {
      method: "POST",
      url: "/api/entities/organizations",
      body: { name: "Globex", kind: null, location: haifa.id, notes: null, [website.id]: "https://globex.com", [linkedinPage.id]: null },
    },
  ]);
});

const historyIndex = () => (window.history.state as { __TSR_index: number }).__TSR_index;

test("Save puts the record in the New page's place, so Back returns to the list", async () => {
  await openList();
  const list = historyIndex();
  fireEvent.click(screen.getByRole("link", { name: newOrganizationLabel }));
  await screen.findByRole("heading", { level: 1, name: newOrganizationLabel });
  typeInto(nameLabel, "Globex");
  act(() => box(nameLabel).blur());
  fireEvent.click(screen.getByRole("button", { name: copy.common.save }));
  await screen.findByRole("heading", { level: 1, name: "Globex" });
  expect(historyIndex()).toBe(list + 1);

  act(() => window.history.back());
  expect(await screen.findByRole("heading", { level: 1, name: organizationsTitle })).toBeDefined();
});

test("the New page keeps Save and Cancel in the record's header, not the page bar", async () => {
  await openNewPage();

  const bar = screen.getByRole("heading", { level: 1 }).closest("header") as HTMLElement;
  expect(within(bar).queryByRole("button", { name: copy.common.save })).toBeNull();
  expect(within(bar).queryByRole("button", { name: copy.common.cancel })).toBeNull();
  const header = document.querySelector("[data-slot=record-header]") as HTMLElement;
  expect(within(header).getByRole("button", { name: copy.common.save })).toBeDefined();
  expect(within(header).getByRole("button", { name: copy.common.cancel })).toBeDefined();
});

test("on a phone the New page's Save and Cancel sit in a bar at the window's bottom", async () => {
  const desktopWidth = window.innerWidth;
  window.innerWidth = 360;
  try {
    window.history.replaceState(null, "", "/organizations/new");
    render(<App />);
    await screen.findByRole("heading", { level: 1, name: newOrganizationLabel });

    const bar = document.querySelector("[data-slot=record-form-bar]") as HTMLElement;
    expect(within(bar).getByRole("button", { name: copy.common.save })).toBeDefined();
    expect(within(bar).getByRole("button", { name: copy.common.cancel })).toBeDefined();
    expect(screen.getAllByRole("button", { name: copy.common.save })).toHaveLength(1);
  } finally {
    window.innerWidth = desktopWidth;
  }
});

test("Save pressed twice before the first answer creates one record", async () => {
  await openNewPage();
  typeInto(nameLabel, "Globex");
  act(() => box(nameLabel).blur());

  fireEvent.click(screen.getByRole("button", { name: copy.common.save }));
  fireEvent.click(screen.getByRole("button", { name: copy.common.save }));

  expect(await screen.findByRole("heading", { level: 1, name: "Globex" })).toBeDefined();
  expect(api.writes.filter((write) => write.method === "POST")).toHaveLength(1);
});

test("the draft's name hints New organization, and Save without one shows the error there and sends nothing", async () => {
  await openNewPage();

  expect(box(nameLabel).getAttribute("placeholder")).toBe(newOrganizationLabel);
  expect(box(nameLabel).getAttribute("name")).toBe("organizations-name");
  fireEvent.click(screen.getByRole("button", { name: copy.common.save }));

  expect(await screen.findByRole("alert")).toBeDefined();
  expect(box(nameLabel).getAttribute("aria-invalid")).toBe("true");
  expect(api.writes).toEqual([]);
});

test("on the draft an invalid value stays, Save refuses it and focus goes to it", async () => {
  await openNewPage();
  typeInto(nameLabel, "Globex");
  typeInto("Website", "ftp://globex");
  act(() => box("Website").blur());
  expect(await screen.findByRole("alert")).toBeDefined();
  expect(box("Website").value).toBe("ftp://globex");

  fireEvent.click(screen.getByRole("button", { name: copy.common.save }));

  await waitFor(() => expect(document.activeElement).toBe(box("Website")));
  expect(box("Website").value).toBe("ftp://globex");
  expect(box(nameLabel).value).toBe("Globex");
  expect(api.writes).toEqual([]);
});

test("a create that fails keeps every typed value and Save can be pressed again", async () => {
  await openNewPage();
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) =>
    init?.method === "POST" ? Response.json({ message: copy.server.busyError }, { status: 503 }) : api.fetch(url, init),
  );
  typeInto(nameLabel, "Globex");
  act(() => box(nameLabel).blur());

  fireEvent.click(screen.getByRole("button", { name: copy.common.save }));

  expect(await screen.findByText(`${copy.records.page.createError(copy.terms.organization)} ${copy.server.busyError}`)).toBeDefined();
  expect(screen.getByRole("heading", { level: 1, name: newOrganizationLabel })).toBeDefined();
  expect(box(nameLabel).value).toBe("Globex");
  await waitFor(() => expect(screen.getByRole("button", { name: copy.common.save })).toHaveProperty("disabled", false));
});

test("a create the api refuses field by field shows each reason at its field and focuses the first", async () => {
  await openNewPage();
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) =>
    init?.method === "POST" ? Response.json({ message: "Name is taken.", errors: { name: "Name is taken." } }, { status: 400 }) : api.fetch(url, init),
  );
  typeInto(nameLabel, "Globex");
  act(() => box(nameLabel).blur());

  fireEvent.click(screen.getByRole("button", { name: copy.common.save }));

  const error = await screen.findByRole("alert");
  expect(error.textContent).toBe("Name is taken.");
  expect(box(nameLabel).getAttribute("aria-describedby")).toBe(error.id);
  await waitFor(() => expect(document.activeElement).toBe(box(nameLabel)));
});

test("on the draft, leaving with a value still being typed asks first", async () => {
  await openNewPage();
  typeInto(nameLabel, "Globex");

  fireEvent.click(screen.getByRole("button", { name: copy.common.cancel }));

  expect(await screen.findByRole("alertdialog", { name: copy.common.components.discardChanges.title })).toBeDefined();
  expect(api.writes).toEqual([]);
});

test("Cancel on the full form steps back to the list, leaving no empty form ahead of it", async () => {
  await openList();
  const list = historyIndex();
  fireEvent.click(screen.getByRole("link", { name: newOrganizationLabel }));
  await screen.findByRole("heading", { level: 1, name: newOrganizationLabel });

  fireEvent.click(screen.getByRole("button", { name: copy.common.cancel }));

  expect(await screen.findByRole("heading", { level: 1, name: organizationsTitle })).toBeDefined();
  expect(historyIndex()).toBe(list);
  expect(api.writes).toEqual([]);
});

test("the full form's breadcrumb links back to the list", async () => {
  await openNewPage();

  fireEvent.click(within(screen.getByRole("navigation", { name: copy.common.components.breadcrumb.label })).getByRole("link", { name: organizationsTitle }));

  expect(await screen.findByRole("heading", { level: 1, name: organizationsTitle })).toBeDefined();
});

test("Cancel on the full form asks first when something was typed", async () => {
  await openNewPage();
  typeInto(nameLabel, "Globex");
  act(() => box(nameLabel).blur());

  fireEvent.click(screen.getByRole("button", { name: copy.common.cancel }));
  const confirm = await screen.findByRole("alertdialog", { name: copy.common.components.discardChanges.title });
  fireEvent.click(within(confirm).getByRole("button", { name: copy.common.components.discardChanges.cancelButton }));
  await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
  expect(box(nameLabel).value).toBe("Globex");

  fireEvent.click(screen.getByRole("button", { name: copy.common.cancel }));
  fireEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: copy.common.components.discardChanges.confirmButton }));

  expect(await screen.findByRole("heading", { level: 1, name: organizationsTitle })).toBeDefined();
  expect(api.writes).toEqual([]);
});

test("a record's page: the name and its facts in the header, the notes box, the other fields in the panel's Details", async () => {
  await openAcme();

  expect(box(nameLabel).value).toBe("Acme");
  expect(screen.getByRole("combobox", { name: copy.terms.kind.title.one }).textContent).toBe("Employer");
  expect(screen.getByRole("combobox", { name: copy.terms.location.title.one }).textContent).toBe("Tel Aviv");
  expect(screen.getByRole("textbox", { name: copy.terms.notes.title })).toBeDefined();
  const details = screen.getByRole("region", { name: copy.records.page.detailsTitle });
  expect(within(details).getAllByRole("textbox")).toHaveLength(2);
  expect(within(details).getByRole("textbox", { name: "Website" })).toHaveProperty("value", "acme.com");
  expect(within(details).getByRole("textbox", { name: "LinkedIn page" }).getAttribute("placeholder")).toBe(copy.records.fields.urlPlaceholder);
  expect(screen.queryByRole("button", { name: copy.common.edit })).toBeNull();
  expect(screen.queryByRole("button", { name: copy.common.save })).toBeNull();
});

test("a type's related records show in a record's panel, and not on a draft", async () => {
  const { related } = webEntityParts.organizations;
  webEntityParts.organizations.related = (record) => <section aria-label="Related">Related to {record.values.name as string}</section>;
  try {
    await openAcme();
    const panel = screen.getByRole("complementary");
    expect(within(panel).getByRole("region", { name: "Related" }).textContent).toBe("Related to Acme");

    fireEvent.click(screen.getAllByRole("link", { name: organizationsTitle })[0] as HTMLElement);
    fireEvent.click(await screen.findByRole("link", { name: newOrganizationLabel }));
    await screen.findByRole("heading", { level: 1, name: newOrganizationLabel });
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

  expect(screen.getByRole("combobox", { name: copy.terms.location.title.one }).textContent).toBe(copy.terms.location.title.one);
  expect(box("Website").getAttribute("placeholder")).toBe(copy.records.fields.urlPlaceholder);
  expect(box("LinkedIn page").getAttribute("placeholder")).toBe(copy.records.fields.urlPlaceholder);
});

test("a typed value saves alone on Enter and shows itself, with no toast", async () => {
  await openAcme();

  typeInto(nameLabel, "Acme Labs");
  expect(api.writes).toEqual([]);
  fireEvent.keyDown(box(nameLabel), { key: "Enter" });

  await waitFor(() => expect(api.writes).toEqual([{ method: "PATCH", url: `/api/entities/organizations/${acme.id}`, body: { name: "Acme Labs" } }]));
  await screen.findByRole("heading", { level: 1, name: "Acme Labs" });
  expect(document.querySelector("[data-sonner-toast]")).toBeNull();
  expect(box(nameLabel).value).toBe("Acme Labs");
});

test("a save reads the custom fields again only when it wrote a custom value", async () => {
  await openAcme();
  const reads = { record: 0, fields: 0 };
  const served = globalThis.fetch;
  vi.stubGlobal("fetch", (url: string, init?: RequestInit) => {
    if (!init?.method || init.method === "GET") {
      if (url === `/api/entities/organizations/${acme.id}`) reads.record++;
      if (url.startsWith("/api/custom-fields")) reads.fields++;
    }
    return served(url, init);
  });

  typeInto("Name", "Acme Labs");
  fireEvent.keyDown(box("Name"), { key: "Enter" });
  await waitFor(() => expect(reads.record).toBe(1));
  expect(reads.fields).toBe(0);

  typeInto("Website", "https://acme.io");
  fireEvent.keyDown(box("Website"), { key: "Enter" });
  await waitFor(() => expect(reads.record).toBe(2));
  await waitFor(() => expect(reads.fields).toBe(1));
});

test("a value whose save went through stays shown as saved when the refetch after it fails", async () => {
  await openAcme();
  const status = within(screen.getByRole("heading", { level: 1 }).closest("header") as HTMLElement).getByRole("status");
  let saved = false;
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    if (init?.method === "PATCH") saved = true;
    else if (saved) return Response.json({ message: "The server is busy." }, { status: 500 });
    return api.fetch(url, init);
  });

  typeInto(nameLabel, "Acme Labs");
  fireEvent.keyDown(box(nameLabel), { key: "Enter" });

  await waitFor(() => expect(status.textContent).not.toBe(""));
  expect(screen.getByRole("heading", { level: 1, name: "Acme Labs" })).toBeDefined();
  expect(box(nameLabel).value).toBe("Acme Labs");
});

test("two saves of one record answered out of order each keep their own value when the refetch after them fails", async () => {
  await openAcme();
  let release = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  let saved = false;
  let refetches = 0;
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    if (init?.method !== "PATCH") {
      if (!saved) return api.fetch(url, init);
      refetches++;
      return Response.json({ message: "The server is busy." }, { status: 500 });
    }
    saved = true;
    const answer = await api.fetch(url, init);
    if (String(init.body).includes("name")) await held;
    return answer;
  });

  typeInto(nameLabel, "Acme Labs");
  fireEvent.keyDown(box(nameLabel), { key: "Enter" });
  typeInto("Website", "https://acme.io");
  fireEvent.keyDown(box("Website"), { key: "Enter" });
  await waitFor(() => expect(refetches).toBeGreaterThan(0));
  const beforeOlderAnswer = refetches;
  release();
  await waitFor(() => expect(refetches).toBeGreaterThan(beforeOlderAnswer));

  expect(screen.getByRole("heading", { level: 1, name: "Acme Labs" })).toBeDefined();
  expect(box("Website").value).toBe("acme.io");
});

test("leaving right after a save does not wait for the refetch after it", async () => {
  await openAcme();
  const hold = holdRecordGet();

  typeInto(nameLabel, "Acme Labs");
  fireEvent.click(listLink());

  expect(await screen.findByRole("heading", { level: 1, name: organizationsTitle })).toBeDefined();
  expect(api.writes).toEqual([{ method: "PATCH", url: `/api/entities/organizations/${acme.id}`, body: { name: "Acme Labs" } }]);
  hold.release();
});

test("a typed value saves on leaving the field", async () => {
  await openAcme();

  typeInto(nameLabel, "Acme Labs");
  act(() => box(nameLabel).blur());

  await waitFor(() => expect(api.writes).toEqual([{ method: "PATCH", url: `/api/entities/organizations/${acme.id}`, body: { name: "Acme Labs" } }]));
});

test("Escape puts the saved value back and sends nothing", async () => {
  await openAcme();

  typeInto(nameLabel, "Acme Labs");
  fireEvent.keyDown(box(nameLabel), { key: "Escape" });
  act(() => box(nameLabel).blur());

  expect(box(nameLabel).value).toBe("Acme");
  expect(api.writes).toEqual([]);
});

test("the name saves in place and the page bar follows it", async () => {
  await openAcme();

  typeInto(nameLabel, "Acme Labs");
  fireEvent.keyDown(box(nameLabel), { key: "Enter" });

  expect(await screen.findByRole("heading", { level: 1, name: "Acme Labs" })).toBeDefined();
  expect(api.writes).toEqual([{ method: "PATCH", url: `/api/entities/organizations/${acme.id}`, body: { name: "Acme Labs" } }]);
});

test("an invalid value keeps what was typed with its reason at the field, and is not sent", async () => {
  await openAcme();

  typeInto("Website", "ftp://acme");
  fireEvent.keyDown(box("Website"), { key: "Enter" });
  const error = await screen.findByRole("alert");
  expect(error.textContent).toMatch(/^Website/);
  expect(box("Website").value).toBe("ftp://acme");
  expect(box("Website").getAttribute("aria-invalid")).toBe("true");
  expect(box("Website").getAttribute("aria-describedby")).toBe(error.id);
  expect(screen.queryByText(error.textContent ?? "", { selector: "[data-sonner-toast] *" })).toBeNull();

  typeInto(nameLabel, "");
  fireEvent.keyDown(box(nameLabel), { key: "Enter" });
  expect(await screen.findByText(copy.common.requiredError(nameLabel))).toBeDefined();
  expect(box(nameLabel).value).toBe("");
  expect(api.writes).toEqual([]);
});

test("the error stays while the value is still invalid and goes once it is fixed", async () => {
  await openAcme();
  typeInto("Website", "ftp://acme");
  fireEvent.keyDown(box("Website"), { key: "Enter" });
  await screen.findByRole("alert");

  typeInto("Website", "ftp://acme.com");
  expect(box("Website").getAttribute("aria-invalid")).toBe("true");

  typeInto("Website", "https://acme.io");
  expect(screen.queryByRole("alert")).toBeNull();
  expect(box("Website").getAttribute("aria-invalid")).toBeNull();
  fireEvent.keyDown(box("Website"), { key: "Enter" });
  await waitFor(() => expect(api.writes).toEqual([{ method: "PATCH", url: `/api/entities/organizations/${acme.id}`, body: { [website.id]: "https://acme.io" } }]));
});

test("Escape on an invalid value puts the saved one back", async () => {
  await openAcme();
  const saved = box("Website").value;
  typeInto("Website", "ftp://acme");
  fireEvent.keyDown(box("Website"), { key: "Enter" });
  await screen.findByRole("alert");
  expect(document.activeElement).toBe(box("Website"));

  fireEvent.keyDown(box("Website"), { key: "Escape" });
  act(() => box("Website").blur());

  expect(box("Website").value).toBe(saved);
  expect(screen.queryByRole("alert")).toBeNull();
  expect(api.writes).toEqual([]);
});

const listLink = () => screen.getAllByRole("link", { name: organizationsTitle })[0] as HTMLElement;

test("leaving a record while a value is still being typed saves it, then leaves", async () => {
  await openAcme();
  typeInto("Website", "https://acme.io");

  fireEvent.click(listLink());

  expect(await screen.findByRole("heading", { level: 1, name: organizationsTitle })).toBeDefined();
  expect(api.writes).toEqual([{ method: "PATCH", url: `/api/entities/organizations/${acme.id}`, body: { [website.id]: "https://acme.io" } }]);
});

test("while leaving waits on a slow save, the page bar says it is saving", async () => {
  await openAcme();
  let release = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    if (init?.method === "PATCH") await held;
    return api.fetch(url, init);
  });
  const status = within(screen.getByRole("heading", { level: 1 }).closest("header") as HTMLElement).getByRole("status");
  expect(status.textContent).toBe("");
  typeInto("Website", "https://acme.io");

  fireEvent.click(listLink());

  await waitFor(() => expect(status.textContent).not.toBe(""));
  release();
  expect(await screen.findByRole("heading", { level: 1, name: organizationsTitle })).toBeDefined();
});

test("Back while a value is still being typed saves it too", async () => {
  await openAcme();
  typeInto("Website", "https://acme.io");

  act(() => window.history.back());

  expect(await screen.findByRole("heading", { level: 1, name: organizationsTitle })).toBeDefined();
  expect(api.writes).toEqual([{ method: "PATCH", url: `/api/entities/organizations/${acme.id}`, body: { [website.id]: "https://acme.io" } }]);
});

test("leaving with a value that cannot be saved asks first, and Keep editing keeps it with the reason", async () => {
  await openAcme();
  typeInto("Website", "ftp://acme");

  fireEvent.click(listLink());
  const confirm = await screen.findByRole("alertdialog", { name: copy.common.components.discardChanges.title });
  fireEvent.click(within(confirm).getByRole("button", { name: copy.common.components.discardChanges.cancelButton }));

  await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
  expect(screen.getByRole("heading", { level: 1, name: "Acme" })).toBeDefined();
  expect(box("Website").value).toBe("ftp://acme");
  await waitFor(() => expect(document.activeElement).toBe(box("Website")));
  expect(screen.getByRole("alert")).toBeDefined();
  expect(api.writes).toEqual([]);
});

test("leaving with two typed values where one fails to save saves the other and asks once", async () => {
  await openAcme();
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) =>
    init?.method === "PATCH" && String(init.body).includes(website.id) ? Promise.reject(new TypeError("Failed to fetch")) : api.fetch(url, init),
  );
  fireEvent.change(box(nameLabel), { target: { value: "Acme Labs" } });
  fireEvent.change(box("Website"), { target: { value: "https://acme.io" } });

  fireEvent.click(listLink());
  const prompt = await screen.findByRole("alertdialog", { name: copy.common.components.discardChanges.title });
  expect(api.writes).toEqual([{ method: "PATCH", url: `/api/entities/organizations/${acme.id}`, body: { name: "Acme Labs" } }]);
  fireEvent.click(within(prompt).getByRole("button", { name: copy.common.components.discardChanges.confirmButton }));

  expect(await screen.findByRole("heading", { level: 1, name: organizationsTitle })).toBeDefined();
  expect(screen.queryByRole("alertdialog")).toBeNull();
});

test("leaving while offline asks first instead of dropping the typed value", async () => {
  await openAcme();
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) =>
    init?.method === "PATCH" ? Promise.reject(new TypeError("Failed to fetch")) : api.fetch(url, init),
  );
  typeInto("Website", "https://acme.io");

  fireEvent.click(listLink());

  expect(await screen.findByRole("alertdialog", { name: copy.common.components.discardChanges.title })).toBeDefined();
});

test("closing the tab with a value still being typed asks the browser to confirm", async () => {
  await openAcme();
  const quiet = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(quiet);
  expect(quiet.defaultPrevented).toBe(false);

  typeInto("Website", "https://acme.io");
  const typed = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(typed);

  expect(typed.defaultPrevented).toBe(true);
});

test("a typed value saves when the app goes to the background", async () => {
  await openAcme();
  typeInto("Website", "https://acme.io");
  const visibility = vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");

  act(() => {
    document.dispatchEvent(new Event("visibilitychange"));
  });
  visibility.mockRestore();

  await waitFor(() => expect(api.writes).toEqual([{ method: "PATCH", url: `/api/entities/organizations/${acme.id}`, body: { [website.id]: "https://acme.io" } }]));
});

function hidePage() {
  const visibility = vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
  act(() => {
    document.dispatchEvent(new Event("visibilitychange"));
  });
  visibility.mockRestore();
}

// What a page the phone closed while hidden leaves behind: its storage, with no unmount having run.
async function closePage() {
  // TanStack calls a mutation's `mutationFn` some microtasks after `mutate`, so the save sent as the page hid would
  // otherwise reach the `fetch` the test puts in place next.
  await act(async () => {});
  const kept = Object.entries(localStorage);
  cleanup();
  for (const [key, value] of kept) localStorage.setItem(key, value);
}

test("a value typed as the app went to the background comes back after the phone closed the page, and saves", async () => {
  await openAcme();
  vi.stubGlobal("fetch", (url: string, init?: RequestInit) => (init?.method === "PATCH" ? new Promise(() => {}) : api.fetch(url, init)));
  typeInto("Website", "https://acme.io");
  hidePage();
  await closePage();

  vi.stubGlobal("fetch", fakeCustomFieldsApi([website, linkedinPage], api.fetch).fetch);
  render(<App />);

  await waitFor(() => expect(api.writes).toEqual([{ method: "PATCH", url: `/api/entities/organizations/${acme.id}`, body: { [website.id]: "https://acme.io" } }]));
  await waitFor(() => expect(localStorage.length).toBe(0));
});

test("notes typed as the app went to the background come back after the phone closed the page, and save", async () => {
  await openAcme();
  vi.stubGlobal("fetch", (url: string, init?: RequestInit) => (init?.method === "PATCH" ? new Promise(() => {}) : api.fetch(url, init)));
  const editor = (screen.getByRole("textbox", { name: copy.terms.notes.title }) as HTMLElement & { editor: Editor }).editor;
  act(() => {
    editor.commands.focus();
    editor.commands.insertContent("Met Dana");
  });
  hidePage();
  await closePage();

  vi.stubGlobal("fetch", fakeCustomFieldsApi([website, linkedinPage], api.fetch).fetch);
  render(<App />);

  const doc = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Met Dana" }] }] };
  await waitFor(() => expect(api.writes).toEqual([{ method: "PATCH", url: `/api/entities/organizations/${acme.id}`, body: { notes: doc } }]));
  expect((await screen.findByRole("textbox", { name: copy.terms.notes.title })).textContent).toBe("Met Dana");
});

test("a value kept from a closed page whose value changed elsewhere since shows unsaved with why, and sends nothing", async () => {
  await openAcme();
  vi.stubGlobal("fetch", (url: string, init?: RequestInit) => (init?.method === "PATCH" ? new Promise(() => {}) : api.fetch(url, init)));
  typeInto(nameLabel, "Acme Labs");
  hidePage();
  await closePage();
  const record = api.records.organizations?.[0] as EntityRecord;
  record.values = { ...record.values, name: "Acme Inc" };

  vi.stubGlobal("fetch", fakeCustomFieldsApi([website, linkedinPage], api.fetch).fetch);
  render(<App />);

  await waitFor(() => expect(box(nameLabel).value).toBe("Acme Labs"));
  expect(screen.getByRole("alert")).toBeDefined();
  expect(api.writes).toEqual([]);
});

// A copy kept by another page (another tab, or one the phone closed) of a value typed over `base`, into a field of `kind`.
const copyKey = (field: string, kind = "text") => `draft:organizations/${acme.id}/${field}/${kind}`;
function keptByAnotherPage(field: string, value: unknown, base: unknown, kind = "text") {
  localStorage.setItem(copyKey(field, kind), JSON.stringify({ value, base, keptAt: Date.now(), page: "another" }));
}

test("a kept value is compared with the record as read again, not as cached, so it is not saved over a newer value", async () => {
  await openAcme();
  const record = api.records.organizations?.[0] as EntityRecord;
  record.values = { ...record.values, name: "Acme Inc" };
  fireEvent.click(listLink());
  await screen.findByRole("heading", { level: 1, name: organizationsTitle });
  keptByAnotherPage("name", "Acme Labs", "Acme");

  fireEvent.click(await screen.findByRole("link", { name: "Acme Inc" }));

  await waitFor(() => expect(screen.getByRole("alert")).toBeDefined());
  expect(box(nameLabel).value).toBe("Acme Labs");
  expect(api.writes).toEqual([]);
});

test("a page shown again drops the copy it kept while hidden, as its field still holds the value", async () => {
  await openAcme();
  vi.stubGlobal("fetch", (url: string, init?: RequestInit) => (init?.method === "PATCH" ? new Promise(() => {}) : api.fetch(url, init)));
  typeInto("Website", "https://acme.io");
  hidePage();
  expect(localStorage.length).toBe(1);

  act(() => {
    document.dispatchEvent(new Event("visibilitychange"));
  });

  expect(localStorage.length).toBe(0);
  expect(box("Website").value).toBe("https://acme.io");
});

test("leaving a record, or saving its value, leaves alone a copy another page kept", async () => {
  await openAcme();
  keptByAnotherPage("name", "Acme Labs", "Acme");

  typeInto(nameLabel, "Acme Co");
  fireEvent.keyDown(box(nameLabel), { key: "Enter" });
  await waitFor(() => expect(api.writes).toHaveLength(1));
  fireEvent.click(listLink());
  await screen.findByRole("heading", { level: 1, name: organizationsTitle });

  expect(localStorage.getItem(copyKey("name"))).not.toBeNull();
});

async function reopenOverChangedName() {
  await openAcme();
  vi.stubGlobal("fetch", (url: string, init?: RequestInit) => (init?.method === "PATCH" ? new Promise(() => {}) : api.fetch(url, init)));
  typeInto(nameLabel, "Acme Labs");
  hidePage();
  await closePage();
  const record = api.records.organizations?.[0] as EntityRecord;
  record.values = { ...record.values, name: "Acme Inc" };
  vi.stubGlobal("fetch", fakeCustomFieldsApi([website, linkedinPage], api.fetch).fetch);
  render(<App />);
  await waitFor(() => expect(box(nameLabel).value).toBe("Acme Labs"));
}

test("a kept value whose value changed since is not saved by hiding the app or leaving: leaving asks", async () => {
  await reopenOverChangedName();

  hidePage();
  fireEvent.click(listLink());

  expect(await screen.findByRole("alertdialog", { name: copy.common.components.discardChanges.title })).toBeDefined();
  expect(api.writes).toEqual([]);
});

test("a kept value whose value changed since stays unsaved when the phone closes the page again", async () => {
  await reopenOverChangedName();
  hidePage();
  await closePage();

  render(<App />);

  await waitFor(() => expect(box(nameLabel).value).toBe("Acme Labs"));
  expect(screen.getByRole("alert")).toBeDefined();
  expect(api.writes).toEqual([]);
});

test("a kept value whose value changed since saves on Enter, and leaving then asks nothing", async () => {
  await reopenOverChangedName();

  act(() => box(nameLabel).focus());
  fireEvent.keyDown(box(nameLabel), { key: "Enter" });
  await waitFor(() => expect(api.writes).toEqual([{ method: "PATCH", url: `/api/entities/organizations/${acme.id}`, body: { name: "Acme Labs" } }]));

  fireEvent.click(listLink());
  expect(await screen.findByRole("heading", { level: 1, name: organizationsTitle })).toBeDefined();
  expect(screen.queryByRole("alertdialog")).toBeNull();
});

test("a kept value whose value changed since is not saved by blur: focused, then left, it asks and sends nothing", async () => {
  await reopenOverChangedName();

  act(() => box(nameLabel).focus());
  act(() => box(nameLabel).blur());
  fireEvent.click(listLink());

  const prompt = await screen.findByRole("alertdialog", { name: copy.common.components.discardChanges.title });
  expect(api.writes).toEqual([]);
  fireEvent.click(within(prompt).getByRole("button", { name: copy.common.components.discardChanges.cancelButton }));
  await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
  expect(box(nameLabel).value).toBe("Acme Labs");
  expect(screen.getByRole("alert")).toBeDefined();
});

test("a kept value whose value changed since is not saved by Back: it asks", async () => {
  await reopenOverChangedName();
  act(() => box(nameLabel).focus());

  act(() => window.history.back());

  expect(await screen.findByRole("alertdialog", { name: copy.common.components.discardChanges.title })).toBeDefined();
  expect(api.writes).toEqual([]);
});

test("editing a kept value whose value changed since is the user's word: blur then saves it", async () => {
  await reopenOverChangedName();

  typeInto(nameLabel, "Acme Labs Ltd");
  expect(screen.queryByRole("alert")).toBeNull();
  act(() => box(nameLabel).blur());

  await waitFor(() => expect(api.writes).toEqual([{ method: "PATCH", url: `/api/entities/organizations/${acme.id}`, body: { name: "Acme Labs Ltd" } }]));
});

test("Escape on a kept value whose value changed since shows the newer value, and leaving then asks nothing", async () => {
  await reopenOverChangedName();
  act(() => box(nameLabel).focus());

  fireEvent.keyDown(box(nameLabel), { key: "Escape" });
  act(() => box(nameLabel).blur());

  expect(box(nameLabel).value).toBe("Acme Inc");
  expect(screen.queryByRole("alert")).toBeNull();
  fireEvent.click(listLink());
  expect(await screen.findByRole("heading", { level: 1, name: organizationsTitle })).toBeDefined();
  expect(api.writes).toEqual([]);
  expect(localStorage.length).toBe(0);
});

test("a value whose save failed is not saved by blur over a change a refetch brings in since; Enter saves it", async () => {
  await openAcme();
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) =>
    init?.method === "PATCH" ? Response.json({ message: copy.common.unexpectedError }, { status: 500 }) : api.fetch(url, init),
  );
  typeInto(nameLabel, "Acme Labs");
  fireEvent.keyDown(box(nameLabel), { key: "Enter" });
  await screen.findByRole("alert");
  const failed = screen.getByRole("alert").textContent;
  const record = api.records.organizations?.[0] as EntityRecord;
  record.values = { ...record.values, name: "Acme Inc" };
  vi.stubGlobal("fetch", fakeCustomFieldsApi([website, linkedinPage], api.fetch).fetch);

  focusManager.setFocused(false);
  act(() => focusManager.setFocused(true));
  await waitFor(() => expect(screen.getByRole("alert").textContent).not.toBe(failed));
  act(() => box(nameLabel).focus());
  act(() => box(nameLabel).blur());
  expect(api.writes).toEqual([]);

  act(() => box(nameLabel).focus());
  fireEvent.keyDown(box(nameLabel), { key: "Enter" });
  await waitFor(() => expect(api.writes).toEqual([{ method: "PATCH", url: `/api/entities/organizations/${acme.id}`, body: { name: "Acme Labs" } }]));
});

test("a save whose answer was lost, of a value the server stored cleaned, settles once the record is read again", async () => {
  await openAcme();
  const all = fakeCustomFieldsApi([website, linkedinPage], api.fetch).fetch;
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    if (init?.method !== "PATCH") return all(url, init);
    await all(url, init);
    const record = api.records.organizations?.[0] as EntityRecord;
    record.values = { ...record.values, name: "Acme Labs" };
    throw new TypeError("Failed to fetch");
  });
  typeInto(nameLabel, "Acme Labs ");
  fireEvent.keyDown(box(nameLabel), { key: "Enter" });
  await screen.findByRole("alert");

  focusManager.setFocused(false);
  act(() => focusManager.setFocused(true));

  await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
  expect(box(nameLabel).value).toBe("Acme Labs");
  expect(api.writes).toEqual([{ method: "PATCH", url: `/api/entities/organizations/${acme.id}`, body: { name: "Acme Labs " } }]);
});

function goOffline() {
  const onLine = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
  act(() => onlineManager.setOnline(false));
  vi.stubGlobal("fetch", () => Promise.reject(new TypeError("Failed to fetch")));
  return () => {
    onLine.mockRestore();
    vi.stubGlobal("fetch", fakeCustomFieldsApi([website, linkedinPage], api.fetch).fetch);
    act(() => onlineManager.setOnline(true));
  };
}

test("a value that failed to save offline saves by itself once the app is back online and the record read again", async () => {
  await openAcme();
  const goOnline = goOffline();
  typeInto("Website", "https://acme.io");
  fireEvent.keyDown(box("Website"), { key: "Enter" });
  await screen.findByRole("alert");

  goOnline();

  await waitFor(() => expect(api.writes).toEqual([{ method: "PATCH", url: `/api/entities/organizations/${acme.id}`, body: { [website.id]: "https://acme.io" } }]));
  await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
});

test("a value that failed to save offline is not sent on reconnect over a change made meanwhile", async () => {
  await openAcme();
  const goOnline = goOffline();
  typeInto("Website", "https://acme.io");
  fireEvent.keyDown(box("Website"), { key: "Enter" });
  await screen.findByRole("alert");
  const offline = screen.getByRole("alert").textContent;
  const record = api.records.organizations?.[0] as EntityRecord;
  record.values = { ...record.values, [website.id]: "https://acme.org" };

  goOnline();

  await waitFor(() => expect(screen.getByRole("alert").textContent).not.toBe(offline));
  expect(api.writes).toEqual([]);
  act(() => box("Website").focus());
  expect(box("Website").value).toBe("https://acme.io");
});

test("a kept value waits for the record read afresh, not for a save's answer put in the cache before it", async () => {
  await openAcme();
  const record = api.records.organizations?.[0] as EntityRecord;
  record.values = { ...record.values, name: "Acme Inc" };
  fireEvent.click(listLink());
  await screen.findByRole("link", { name: "Acme Inc" });
  keptByAnotherPage("name", "Acme Labs", "Acme");
  const all = fakeCustomFieldsApi([website, linkedinPage], api.fetch).fetch;
  let release = () => {};
  const reads = new Promise<void>((resolve) => {
    release = resolve;
  });
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    if (url === `/api/entities/organizations/${acme.id}` && init?.method === "GET") await reads;
    return all(url, init);
  });

  fireEvent.click(screen.getByRole("link", { name: "Acme Inc" }));
  await screen.findByRole("heading", { level: 1, name: "Acme" });
  typeInto("Website", "https://acme.io");
  fireEvent.keyDown(box("Website"), { key: "Enter" });
  await waitFor(() => expect(api.writes).toHaveLength(1));
  await act(async () => {});
  expect(api.writes).toHaveLength(1);

  release();
  await waitFor(() => expect(box(nameLabel).value).toBe("Acme Labs"));
  expect(screen.getByRole("alert")).toBeDefined();
  expect(api.writes).toEqual([{ method: "PATCH", url: `/api/entities/organizations/${acme.id}`, body: { [website.id]: "https://acme.io" } }]);
});

test("a value typed and saved before the record's read lands is the user's word: a copy kept from a closed page does not come back over it", async () => {
  await openAcme();
  const record = api.records.organizations?.[0] as EntityRecord;
  record.values = { ...record.values, name: "Acme Inc" };
  fireEvent.click(listLink());
  await screen.findByRole("link", { name: "Acme Inc" });
  keptByAnotherPage("name", "Acme Labs", "Acme");
  const all = fakeCustomFieldsApi([website, linkedinPage], api.fetch).fetch;
  let release = () => {};
  const reads = new Promise<void>((resolve) => {
    release = resolve;
  });
  let read = false;
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    if (url !== `/api/entities/organizations/${acme.id}` || init?.method !== "GET") return all(url, init);
    await reads;
    const response = await all(url, init);
    read = true;
    return response;
  });

  fireEvent.click(screen.getByRole("link", { name: "Acme Inc" }));
  await screen.findByRole("heading", { level: 1, name: "Acme" });
  typeInto(nameLabel, "Acme Two");
  fireEvent.keyDown(box(nameLabel), { key: "Enter" });
  await waitFor(() => expect(api.writes).toHaveLength(1));

  release();
  await waitFor(() => expect(read).toBe(true));
  // TanStack tells the page of the read after a macrotask.
  await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
  expect(box(nameLabel).value).toBe("Acme Two");
  expect(screen.queryByRole("alert")).toBeNull();
  expect(localStorage.length).toBe(0);
  fireEvent.click(listLink());
  expect(await screen.findByRole("heading", { level: 1, name: organizationsTitle })).toBeDefined();
  expect(api.writes).toEqual([{ method: "PATCH", url: `/api/entities/organizations/${acme.id}`, body: { name: "Acme Two" } }]);
});

test("notes kept from a closed page that the server saved, read back with their keys in its order, are no change", async () => {
  const typed = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Met Dana", marks: [{ type: "bold" }] }] }] };
  const stored = { content: [{ content: [{ text: "Met Dana", type: "text", marks: [{ type: "bold" }] }], type: "paragraph" }], type: "doc" };
  setup([testRecord(1, { ...acme.values, notes: stored }), bootcamp]);
  keptByAnotherPage("notes", typed, null, "richText");

  await openAcme();
  await waitFor(() => expect(localStorage.length).toBe(0));

  expect(screen.queryByRole("alert")).toBeNull();
  fireEvent.click(listLink());
  expect(await screen.findByRole("heading", { level: 1, name: organizationsTitle })).toBeDefined();
  expect(api.writes).toEqual([]);
});

test("a value kept while its field was of another type is not brought back into the new control", async () => {
  await openAcme();
  vi.stubGlobal("fetch", (url: string, init?: RequestInit) => (init?.method === "PATCH" ? new Promise(() => {}) : api.fetch(url, init)));
  typeInto("Website", "https://acme.io");
  hidePage();
  await closePage();
  const recordReads = () => api.fetch.mock.calls.filter(([url, init]) => url === `/api/entities/organizations/${acme.id}` && init?.method === "GET").length;
  const readsBefore = recordReads();

  vi.stubGlobal("fetch", fakeCustomFieldsApi([{ ...website, kind: "text" }, linkedinPage], api.fetch).fetch);
  render(<App />);
  await screen.findByRole("textbox", { name: "Website" });
  await waitFor(() => expect(recordReads()).toBeGreaterThan(readsBefore));
  // TanStack tells the page of the read after a macrotask.
  await act(() => new Promise((resolve) => setTimeout(resolve, 0)));

  expect(box("Website").value).toBe("https://acme.com");
  expect(screen.queryByRole("alert")).toBeNull();
  expect(api.writes).toEqual([]);
});

test("a save that fails keeps the typed value and says why in plain words", async () => {
  await openAcme();
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) =>
    init?.method === "PATCH" ? Promise.reject(new TypeError("Failed to fetch")) : api.fetch(url, init),
  );

  typeInto("Website", "https://acme.io");
  fireEvent.keyDown(box("Website"), { key: "Enter" });

  const error = await screen.findByRole("alert");
  expect(error.textContent).not.toMatch(/fetch/);
  act(() => box("Website").focus());
  expect(box("Website").value).toBe("https://acme.io");
});

test("a choice saves at once", async () => {
  await openAcme();

  fireEvent.click(screen.getByRole("combobox", { name: copy.terms.kind.title.one }));
  fireEvent.click(await screen.findByRole("option", { name: "Course" }));

  await waitFor(() =>
    expect(api.writes).toEqual([{ method: "PATCH", url: `/api/entities/organizations/${acme.id}`, body: { kind: course.id } }]),
  );
});

test("Delete waits in the more menu on the name's line, not in the page bar", async () => {
  await openAcme();

  const bar = screen.getByRole("heading", { level: 1 }).closest("header") as HTMLElement;
  expect(within(bar).queryByRole("button", { name: copy.common.moreActions })).toBeNull();
  const nameLine = document.querySelector("[data-slot=record-name]")?.parentElement as HTMLElement;
  expect(within(nameLine).getByRole("button", { name: copy.common.moreActions })).toBeDefined();
  expect(screen.queryByRole("button", { name: copy.common.delete })).toBeNull();
  expect(within(await openMoreMenu()).getAllByRole("menuitem").map((item) => item.textContent)).toEqual([copy.records.delete.action(copy.terms.organization)]);
});

test("an Organization's people are a section titled People, as on an Application", async () => {
  await openAcme();

  const people = await screen.findByRole("region", { name: copy.terms.person.title.many });
  expect(within(people).getByRole("button", { name: copy.records.links.add(copy.terms.person) })).toBeDefined();
});

test("Fields in Details links to the type's Fields page", async () => {
  await openAcme();

  const details = screen.getByRole("region", { name: copy.records.page.detailsTitle });
  expect(within(details).getByRole("link", { name: copy.terms.field.title.many }).getAttribute("href")).toBe("/fields/organizations");
});

test("the record's breadcrumb links back to the list", async () => {
  await openAcme();

  const list = within(screen.getByRole("navigation", { name: copy.common.components.breadcrumb.label })).getByRole("link", { name: organizationsTitle });
  expect(list.getAttribute("href")).toBe("/organizations");
  fireEvent.click(list);

  expect(await screen.findByRole("heading", { level: 1, name: organizationsTitle })).toBeDefined();
});

async function confirmDelete() {
  fireEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: copy.common.delete }));
}

test("Delete goes at once when nothing points at the Organization, then a toast's Undo undoes it", async () => {
  await openAcme();

  await deleteFromMenu();

  await screen.findByRole("heading", { level: 1, name: organizationsTitle });
  const toast = toastOf(await screen.findByText(copy.changes.deleted(copy.terms.organization, "Acme")));
  expect(api.writes).toEqual([{ method: "DELETE", url: `/api/entities/organizations/${acme.id}`, body: undefined }]);
  fireEvent.click(within(toast).getByRole("button", { name: copy.common.undo }));
  await waitFor(() => expect(api.fetch).toHaveBeenCalledWith("/api/changes/change-1/undo", expect.objectContaining({ method: "POST" })));
});

test("deleting a record drops the values kept for it", async () => {
  await openAcme();
  keptByAnotherPage(testId(98), "a field deleted since", null);

  await deleteFromMenu();
  await screen.findByRole("heading", { level: 1, name: organizationsTitle });

  expect(localStorage.length).toBe(0);
});

test("a new toast replaces the last one", async () => {
  await openAcme();
  typeInto("LinkedIn page", "https://linkedin.com/company/acme");
  fireEvent.keyDown(box("LinkedIn page"), { key: "Enter" });

  await deleteFromMenu();

  expect(await screen.findByText(copy.changes.deleted(copy.terms.organization, "Acme"))).toBeDefined();
  await waitFor(() => expect(screen.queryByText(copy.changes.edited(copy.terms.organization, "Acme"))).toBeNull());
});

test("Delete says how many records point at the Organization", async () => {
  setup([acme], { [acme.id]: { removedFrom: 2 } });
  await openAcme();

  await deleteFromMenu();
  const confirm = await screen.findByRole("alertdialog", { name: copy.records.delete.confirmTitle("Acme") });
  expect(within(confirm).getByText(new RegExp(countOf(2, copy.terms.record.sentence)))).toBeDefined();
  fireEvent.click(within(confirm).getByRole("button", { name: copy.common.cancel }));
  expect(api.writes).toEqual([]);

  await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
  await deleteFromMenu();
  await confirmDelete();

  await screen.findByRole("heading", { level: 1, name: organizationsTitle });
  expect(api.writes).toHaveLength(1);
});

test("Delete names the records that go with the Organization, beside those it is removed from", async () => {
  setup([acme], { [acme.id]: { removedFrom: 1, deleted: [{ type: "applications", count: 3 }] } });
  await openAcme();

  await deleteFromMenu();

  const confirm = await screen.findByRole("alertdialog", { name: copy.records.delete.confirmTitle("Acme") });
  expect(within(confirm).getByText(new RegExp(countOf(3, copy.terms.application.sentence)))).toBeDefined();
  expect(within(confirm).getByText(new RegExp(`${countOf(1, copy.terms.record.sentence)}\\b`))).toBeDefined();
});

test("a record that no longer exists says so and links back to the list", async () => {
  render(<App />);
  window.history.pushState(null, "", `/organizations/${testId(99)}`);
  fireEvent.popState(window);

  expect(await screen.findByText(organizationNotFound)).toBeDefined();
  expect(document.title).toBe(`${organizationNotFound} - ${copy.app.appName}`);
  expect(screen.getByRole("link", { name: copy.records.page.backTo(organizationsTitle) }).getAttribute("href")).toBe("/organizations");
});

async function openAddress(path: string) {
  render(<App />);
  window.history.pushState(null, "", path);
  fireEvent.popState(window);
}

test("Retry on a record that failed to load shows it loading, then the record", async () => {
  const fetchRest = globalThis.fetch;
  let fail = true;
  let release = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    if (url === `/api/entities/organizations/${acme.id}`) {
      if (fail) return Response.json({ message: copy.common.unexpectedError }, { status: 500 });
      await held;
    }
    return fetchRest(url, init);
  });
  await openAddress(`/organizations/${acme.id}`);

  const alert = await screen.findByRole("alert");
  fail = false;
  fireEvent.click(within(alert).getByRole("button", { name: copy.common.retry }));

  await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
  expect(screen.getAllByRole("status").some((status) => status.textContent === copy.common.loading)).toBe(true);
  // The panel is drawn while it loads, so it does not pop in beside the record.
  expect(screen.getByRole("heading", { level: 2, name: copy.records.page.detailsTitle })).toBeDefined();
  release();
  expect(await screen.findByRole("heading", { level: 1, name: "Acme" })).toBeDefined();
});

test("a record deleted elsewhere shows as not found once a refetch finds it gone, not as stale", async () => {
  await openAcme();
  api.records.organizations?.splice(0, 1);

  act(() => {
    window.dispatchEvent(new Event("visibilitychange"));
  });

  expect(await screen.findByText(organizationNotFound)).toBeDefined();
  const status = within(screen.getByRole("heading", { level: 1 }).closest("header") as HTMLElement).getByRole("status");
  expect(status.textContent).toBe("");
});

// Holds the record's GETs until `release`.
function holdRecordGet() {
  const fetchRest = globalThis.fetch;
  const hold = { asked: false, release: () => {} };
  const held = new Promise<void>((resolve) => {
    hold.release = resolve;
  });
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    if (url === `/api/entities/organizations/${acme.id}` && (init?.method ?? "GET") === "GET") {
      hold.asked = true;
      await held;
    }
    return fetchRest(url, init);
  });
  return hold;
}

test("a record found gone does not come back on screen while a later refetch runs", async () => {
  await openAcme();
  api.records.organizations?.splice(0, 1);
  act(() => {
    window.dispatchEvent(new Event("visibilitychange"));
  });
  await screen.findByText(organizationNotFound);

  const hold = holdRecordGet();
  act(() => {
    window.dispatchEvent(new Event("visibilitychange"));
  });

  await waitFor(() => expect(hold.asked).toBe(true));
  expect(screen.queryByRole("heading", { level: 1, name: "Acme" })).toBeNull();
  expect(screen.getByText(organizationNotFound)).toBeDefined();
  hold.release();
});

test("Delete steps back to the list the record was opened from, so Back never lands on it", async () => {
  await openList();
  const list = historyIndex();
  fireEvent.click(await screen.findByRole("link", { name: "Acme" }));
  await screen.findByRole("heading", { level: 1, name: "Acme" });
  await deleteFromMenu();

  await screen.findByRole("heading", { level: 1, name: organizationsTitle });
  expect(historyIndex()).toBe(list);
});

test("going back to a record deleted from its own page does not show it while it loads", async () => {
  await openAcme();
  await deleteFromMenu();
  await screen.findByRole("heading", { level: 1, name: organizationsTitle });

  const hold = holdRecordGet();
  act(() => {
    window.history.pushState(null, "", `/organizations/${acme.id}`);
    fireEvent.popState(window);
  });

  await waitFor(() => expect(hold.asked).toBe(true));
  expect(screen.queryByRole("heading", { level: 1, name: "Acme" })).toBeNull();
  hold.release();
  expect(await screen.findByText(organizationNotFound)).toBeDefined();
});

test("when the type's custom fields fail to load, its pages say so instead of showing only the built-in fields", async () => {
  const fetchRest = globalThis.fetch;
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) =>
    url.startsWith("/api/custom-fields") ? Response.json({ message: copy.common.unexpectedError }, { status: 500 }) : fetchRest(url, init),
  );

  await openAddress(`/organizations/${acme.id}`);
  expect(await screen.findByRole("alert")).toBeDefined();
  expect(screen.queryByRole("textbox", { name: nameLabel })).toBeNull();

  act(() => {
    window.history.pushState(null, "", "/organizations/new");
    fireEvent.popState(window);
  });
  await screen.findByRole("heading", { level: 1, name: newOrganizationLabel });
  expect(await screen.findByRole("alert")).toBeDefined();
  expect(screen.queryByRole("textbox", { name: nameLabel })).toBeNull();

  act(() => {
    window.history.pushState(null, "", "/organizations");
    fireEvent.popState(window);
  });
  await screen.findByRole("heading", { level: 1, name: organizationsTitle });
  expect(await screen.findByRole("alert")).toBeDefined();
  expect(screen.queryByRole("link", { name: "Acme" })).toBeNull();
});

const recruiter: Option = { id: testId(40), name: "Recruiter", position: 0, color: testPalette[0]?.id as string, extras: {} };
const jane = testRecord(3, { name: "Jane Doe", kind: recruiter.id, email: "jane@example.com", phone: "+1 555 123 4567", notes: null });

function setupContacts() {
  const lists = fakeOptionListsApi(optionLists, { palette: structuredClone(testPalette), "contact-kinds": [structuredClone(recruiter)] });
  api = fakeEntitiesApi({ records: { contacts: [structuredClone(jane)] }, fallback: fakeViewsApi([], lists.fetch).fetch });
  vi.stubGlobal("fetch", fakeCustomFieldsApi([], api.fetch).fetch);
}

async function openJane() {
  render(<App />);
  fireEvent.click(await screen.findByRole("link", { name: copy.terms.contact.title.many }));
  fireEvent.click(await screen.findByRole("link", { name: "Jane Doe" }));
  await screen.findByRole("heading", { level: 1, name: "Jane Doe" });
}

test("Contacts lists a created Contact", async () => {
  setupContacts();
  render(<App />);
  fireEvent.click(await screen.findByRole("link", { name: copy.terms.contact.title.many }));

  expect(await screen.findByRole("heading", { level: 1, name: copy.terms.contact.title.many })).toBeDefined();
  expect(await screen.findByRole("link", { name: "Jane Doe" })).toBeDefined();
});

test("a Contact's page: kind under the name, email and phone in Details with their links, and the Notes box", async () => {
  setupContacts();
  await openJane();

  const details = screen.getByRole("region", { name: copy.records.page.detailsTitle });
  await waitFor(() => expect(screen.getByRole("combobox", { name: copy.terms.kind.title.one }).textContent).toBe("Recruiter"));
  expect(within(details).queryByRole("combobox", { name: copy.terms.kind.title.one })).toBeNull();
  expect(within(details).getByRole("textbox", { name: copy.records.fields.email })).toHaveProperty("value", "jane@example.com");
  expect(within(details).getByRole("textbox", { name: copy.records.fields.phone })).toHaveProperty("value", "+1 555 123 4567");
  expect(within(details).getByRole("link", { name: copy.records.fields.emailLink("jane@example.com") }).getAttribute("href")).toBe("mailto:jane@example.com");
  expect(within(details).getByRole("link", { name: copy.records.fields.callLink("+1 555 123 4567") }).getAttribute("href")).toMatch(/^tel:/);
  expect(screen.getByRole("textbox", { name: copy.terms.notes.title })).toBeDefined();
});

const industry = testCustomField(5, { entityType: "organizations", label: "Sector", kind: "text", showInTable: true });
const size = testCustomField(6, { entityType: "organizations", label: "Headcount", kind: "number", min: null, max: null });
const withIndustry = testRecord(1, { ...acme.values, [industry.id]: "Software", [size.id]: 50 });

test("a record's page shows custom fields in Details after the built-ins, and saves one in place", async () => {
  setup([withIndustry], {}, [industry, size]);
  await openAcme();

  const details = screen.getByRole("region", { name: copy.records.page.detailsTitle });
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
  fireEvent.click(screen.getAllByRole("link", { name: newOrganizationLabel })[0] as HTMLElement);

  await screen.findByRole("heading", { level: 1, name: newOrganizationLabel });
  await within(screen.getByRole("region", { name: copy.records.page.detailsTitle })).findByRole("textbox", { name: "Sector" });
  typeInto(nameLabel, "Globex");
  typeInto("Sector", "Retail");
  act(() => box("Sector").blur());
  fireEvent.click(screen.getByRole("button", { name: copy.common.save }));

  await screen.findByRole("heading", { level: 1, name: "Globex" });
  expect(api.writes[0]?.body).toMatchObject({ name: "Globex", [industry.id]: "Retail" });
});

test("while a record loads its page already has the record's shape: its Details labels, no value yet", async () => {
  const fetchRest = globalThis.fetch;
  let release = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    if (String(input).endsWith(`/api/entities/organizations/${acme.id}`) && (init?.method ?? "GET") === "GET") await held;
    return fetchRest(input, init);
  });
  await openList();
  fireEvent.click(await screen.findByRole("link", { name: "Acme" }));

  const details = await screen.findByRole("region", { name: copy.records.page.detailsTitle });
  expect(within(details).getByText("Website")).toBeDefined();
  expect(within(details).queryByRole("textbox")).toBeNull();

  release();
  await screen.findByRole("heading", { level: 1, name: "Acme" });
});

test("the new page puts focus in the name, ready to type", async () => {
  setup([]);
  await openList();
  fireEvent.click(screen.getAllByRole("link", { name: newOrganizationLabel })[0] as HTMLElement);

  await screen.findByRole("heading", { level: 1, name: newOrganizationLabel });
  await waitFor(() => expect(document.activeElement).toBe(box(nameLabel)));
});

test("the list shows a custom field as a column only when it is set to show in the table", async () => {
  setup([withIndustry], {}, [industry, size]);
  await openList();

  const rows = await loadedRows();
  expect(within(rows[0] as HTMLElement).getAllByRole("columnheader").map((cell) => cell.textContent)).toEqual([
    nameLabel,
    copy.terms.kind.title.one,
    copy.terms.location.title.one,
    "Website",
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
  expect(trigger.textContent).toBe(copy.common.none);
  fireEvent.click(trigger);
  fireEvent.click(await screen.findByRole("option", { name: /Bootcamp/ }));
  await waitFor(() => expect(api.writes).toEqual([{ method: "PATCH", url: `/api/entities/organizations/${acme.id}`, body: { [partner.id]: bootcamp.id } }]));
  await waitFor(() => expect(screen.getByRole("button", { name: "Partner" }).textContent).toBe("Bootcamp"));

  fireEvent.click(screen.getByRole("link", { name: copy.records.relation.open("Bootcamp") }));
  await screen.findByRole("heading", { level: 1, name: "Bootcamp" });
});

test("a single relation clears from its picker's None, as an option does, and keeps Open beside it", async () => {
  setupRelations(linked);
  await openAcme();

  await screen.findByRole("link", { name: copy.records.relation.open("Bootcamp") });
  expect(screen.queryByRole("button", { name: copy.records.fields.clear("Partner") })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Partner" }));
  fireEvent.click(await screen.findByRole("option", { name: copy.common.none }));

  await waitFor(() => expect(api.writes).toEqual([{ method: "PATCH", url: `/api/entities/organizations/${acme.id}`, body: { [partner.id]: null } }]));
});

test("a several relation lists chips that link to the record, removes one and adds one", async () => {
  setupRelations({ ...linked, values: { ...linked.values, [peers.id]: [bootcamp.id] } });
  await openAcme();

  const group = await screen.findByRole("group", { name: "Peers" });
  expect(within(group).getByRole("link", { name: "Bootcamp" }).getAttribute("href")).toBe(`/organizations/${bootcamp.id}`);
  fireEvent.click(within(group).getByRole("button", { name: copy.records.relation.remove("Bootcamp") }));
  await waitFor(() => expect(api.writes.at(-1)?.body).toEqual({ [peers.id]: [] }));

  fireEvent.click(within(await screen.findByRole("group", { name: "Peers" })).getByRole("button", { name: copy.common.add }));
  fireEvent.click(await screen.findByRole("option", { name: /Bootcamp/ }));
  await waitFor(() => expect(api.writes.map((w) => w.body)).toEqual([{ [peers.id]: [] }, { [peers.id]: [bootcamp.id] }]));
  expect(within(screen.getByRole("group", { name: "Peers" })).getByRole("link", { name: "Bootcamp" })).toBeDefined();
});

test("a relation to the record's own type does not offer the record itself", async () => {
  setupRelations({ ...linked, values: { ...linked.values, [partner.id]: null, [peers.id]: [] } });
  await openAcme();

  fireEvent.click(await screen.findByRole("button", { name: "Partner" }));
  await screen.findByRole("option", { name: /Bootcamp/ });
  expect(screen.queryByRole("option", { name: /Acme/ })).toBeNull();
  fireEvent.keyDown(document.activeElement as HTMLElement, { key: "Escape" });

  fireEvent.click(within(await screen.findByRole("group", { name: "Peers" })).getByRole("button", { name: copy.common.add }));
  await screen.findByRole("option", { name: /Bootcamp/ });
  expect(screen.queryByRole("option", { name: /Acme/ })).toBeNull();
});

test("the list shows a relation's titles", async () => {
  setupRelations(linked);
  await openList();

  const rows = await loadedRows();
  expect(within(rows[0] as HTMLElement).getAllByRole("columnheader").map((cell) => cell.textContent)).toContain("Partner");
  expect(within(rows[1] as HTMLElement).getAllByText("Bootcamp").length).toBeGreaterThan(0);
});

describe.each(entityTypes.map((type) => [type.labels.title.many, type] as const))("%s list search and sort", (plural, type: EntityType) => {
  const titleHeader = titleLabel(type);
  // A column past the title whose order differs from the titles', with one record left empty.
  const sortColumns: Record<string, { key: string; header: string; low: unknown; high: unknown }> = {
    organizations: { key: "kind", header: copy.terms.kind.title.one, low: employer.id, high: course.id },
    contacts: { key: "email", header: copy.records.fields.email, low: "a@example.com", high: "b@example.com" },
    applications: { key: "role", header: copy.terms.role.title.one, low: analyst.id, high: writer.id },
  };
  const column = sortColumns[type.slug];
  if (!column) throw new Error(`Give ${type.slug} a sort column here.`);
  // Applications open on the most recently updated; these records share one update time, so they still read A to Z.
  const opensOnTitle = type.list?.sort === undefined;
  const named = (n: number, name: string, other: unknown = null): TitledRow => [n, name, { [column.key]: other }];
  const records = titledRecords(type, [named(41, "Beta Labs", column.high), named(42, "Alpha Works"), named(43, "Gamma Labs", column.low)]);

  beforeEach(() => {
    const lists = fakeOptionListsApi(optionLists, {
      palette: structuredClone(testPalette),
      "organization-kinds": structuredClone(kinds),
      locations: structuredClone(places),
      roles: structuredClone(jobRoles),
    });
    api = fakeEntitiesApi({ records: structuredClone(records), fallback: fakeViewsApi([], lists.fetch).fetch, lists: lists.lists });
    vi.stubGlobal("fetch", fakeCustomFieldsApi([], api.fetch).fetch);
  });

  async function openTypeList() {
    render(<App />);
    fireEvent.click(await screen.findByRole("link", { name: plural }));
    await screen.findByRole("heading", { level: 1, name: plural });
    await screen.findByRole("link", { name: "Alpha Works" });
  }

  const titles = () => screen.getAllByRole("row").slice(1).map((row) => within(row).getAllByRole("cell")[0]?.textContent);
  const search = (text: string) => typeInto(copy.lists.search.label, text);
  const header = (name: string) => screen.getByRole("columnheader", { name });
  const sortByHeader = (name: string) => fireEvent.click(within(header(name)).getByRole("button", { name }));
  const sortParam = () => JSON.parse(new URLSearchParams(window.location.search).get("sort") ?? "null");

  test("rows follow the title, A to Z, until a search hides the ones that do not match", async () => {
    await openTypeList();
    expect(titles()).toEqual(["Alpha Works", "Beta Labs", "Gamma Labs"]);

    search("labs");

    await waitFor(() => expect(titles()).toEqual(["Beta Labs", "Gamma Labs"]));
    expect(screen.getByText(countOf(2, type.labels.sentence))).toBeDefined();
  });

  test("a loaded list settles: its option lists are not read again and again", async () => {
    await openTypeList();
    const reads = () => api.fetch.mock.calls.filter(([url]) => url.startsWith("/api/option-lists")).length;
    await waitFor(() => expect(screen.getByText(countOf(3, type.labels.sentence))).toBeDefined());
    const settled = reads();

    await act(() => new Promise((resolve) => setTimeout(resolve, 300)));

    expect(reads()).toBe(settled);
  });

  test("a search that matches nothing says so, apart from an empty list, and Clear search brings the rows back", async () => {
    await openTypeList();

    search("zzz");

    expect(await screen.findByText(copy.lists.empty.noMatches)).toBeDefined();
    expect(screen.getByText(copy.lists.empty.noMatchesBody(type.labels, "search"))).toBeDefined();
    expect(screen.queryByText(copy.lists.empty.none(type.labels.sentence.many))).toBeNull();
    const clear = emptyAction(copy.lists.empty.clear("search"));
    act(() => clear.focus());
    fireEvent.click(clear);
    await waitFor(() => expect(titles()).toEqual(["Alpha Works", "Beta Labs", "Gamma Labs"]));
    expect(box(copy.lists.search.label).value).toBe("");
    expect(document.activeElement).toBe(box(copy.lists.search.label));
  });

  test("Clear search empties the search box even while the box keeps focus", async () => {
    await openTypeList();
    search("zzz");

    await screen.findByText(copy.lists.empty.noMatches);
    fireEvent.click(emptyAction(copy.lists.empty.clear("search")));

    await waitFor(() => expect(titles()).toEqual(["Alpha Works", "Beta Labs", "Gamma Labs"]));
    expect(box(copy.lists.search.label).value).toBe("");
    expect(document.activeElement).toBe(box(copy.lists.search.label));
  });

  // A list that opens on another order takes two presses: A to Z, then Z to A.
  function sortTitleDescending() {
    if (!opensOnTitle) sortByHeader(titleHeader);
    sortByHeader(titleHeader);
  }

  test("a header sorts by its column, and a second press flips it", async () => {
    await openTypeList();
    expect(header(titleHeader).getAttribute("aria-sort")).toBe(opensOnTitle ? "ascending" : null);

    sortTitleDescending();

    await waitFor(() => expect(titles()).toEqual(["Gamma Labs", "Beta Labs", "Alpha Works"]));
    expect(screen.getByRole("columnheader", { name: titleHeader }).getAttribute("aria-sort")).toBe("descending");
  });

  test("Back from a record finds the list as it was left", async () => {
    await openTypeList();
    search("labs");
    sortTitleDescending();
    await waitFor(() => expect(titles()).toEqual(["Gamma Labs", "Beta Labs"]));

    fireEvent.click(screen.getByRole("link", { name: "Beta Labs" }));
    // An Application's page is titled by its role too.
    await screen.findByRole("heading", { level: 1, name: /(^|, )Beta Labs$/ });
    fireEvent.click(screen.getByRole("button", { name: copy.common.back }));

    await screen.findByRole("heading", { level: 1, name: plural });
    await waitFor(() => expect(titles()).toEqual(["Gamma Labs", "Beta Labs"]));
    expect((screen.getByRole("textbox", { name: copy.lists.search.label }) as HTMLTextAreaElement).value).toBe("labs");
  });

  test("a header past the title sorts by its column, empties last both ways", async () => {
    await openTypeList();

    sortByHeader(column.header);

    await waitFor(() => expect(titles()).toEqual(["Gamma Labs", "Beta Labs", "Alpha Works"]));
    expect(header(column.header).getAttribute("aria-sort")).toBe("ascending");
    expect(header(titleHeader).getAttribute("aria-sort")).toBeNull();

    sortByHeader(column.header);

    await waitFor(() => expect(titles()).toEqual(["Beta Labs", "Gamma Labs", "Alpha Works"]));
    expect(header(column.header).getAttribute("aria-sort")).toBe("descending");
  });

  test("the Sort menu sorts the rows and keeps its choice in the URL", async () => {
    await openTypeList();
    expect(sortParam()).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: new RegExp(`^${copy.lists.display.title}`) }));
    fireEvent.click(await screen.findByRole("button", { name: new RegExp(`^${copy.lists.display.sortedBy("").trim()}`) }));
    const option = await screen.findByRole("option", { name: column.header });
    fireEvent.click(option);
    // A list that opened on another order turns to A to Z only once the URL has the new field.
    fireEvent.click(await screen.findByRole("button", { name: copy.common.components.sortDirection.ascending }));

    await waitFor(() => expect(titles()).toEqual(["Beta Labs", "Gamma Labs", "Alpha Works"]));
    expect(sortParam()).toEqual({ field: column.key, direction: "desc" });
    expect(header(column.header).getAttribute("aria-sort")).toBe("descending");
  });

  test.each([
    ["a field the type lacks", JSON.stringify({ field: "gone", direction: "desc" })],
    ["a field that does not sort", JSON.stringify({ field: "notes", direction: "desc" })],
    ["no sort at all", "sideways"],
  ])("a sort param naming %s falls back to the order the list opens on", async (_case, param) => {
    window.history.replaceState(null, "", `/${type.slug}?sort=${encodeURIComponent(param)}`);
    render(<App />);

    await screen.findByRole("link", { name: "Alpha Works" });
    expect(titles()).toEqual(["Alpha Works", "Beta Labs", "Gamma Labs"]);
    expect(header(titleHeader).getAttribute("aria-sort")).toBe(opensOnTitle ? "ascending" : null);
    expect(screen.getByRole("button", { name: copy.lists.display.title })).toBeDefined();
  });

  test("a reload finds the list as it was left", async () => {
    await openTypeList();
    search("labs");
    sortTitleDescending();
    await waitFor(() => expect(titles()).toEqual(["Gamma Labs", "Beta Labs"]));

    cleanup();
    render(<App />);

    await screen.findByRole("heading", { level: 1, name: plural });
    await waitFor(() => expect(titles()).toEqual(["Gamma Labs", "Beta Labs"]));
    expect(header(titleHeader).getAttribute("aria-sort")).toBe("descending");
    expect((screen.getByRole("textbox", { name: copy.lists.search.label }) as HTMLTextAreaElement).value).toBe("labs");
  });
});

describe.each(entityTypes.map((type) => [type.labels.title.many, type] as const))("%s list filter and group", (plural, type: EntityType) => {
  const stageList = testId(500);
  const [seed, seriesA] = ["Seed", "Series A"].map((name, index) => ({ id: testId(510 + index), name, position: index, color: "gray", extras: {} })) as [
    Option,
    Option,
  ];
  const entityType = type.slug as EntitySlug;
  const score = testCustomField(51, { entityType, label: "Score", kind: "number", min: null, max: null });
  const stage = testCustomField(52, { entityType, label: "Funding", kind: "list", list: stageList, several: false });
  const founded = testCustomField(53, { entityType, label: "Founded", kind: "date", time: false });
  const met = testCustomField(54, { entityType, label: "Met", kind: "date", time: true });
  const rounds = testCustomField(55, { entityType, label: "Rounds", kind: "list", list: stageList, several: true });
  const remote = testCustomField(56, { entityType, label: "Remote", kind: "checkbox" });
  const named = (n: number, name: string, values: Record<string, unknown> = {}): TitledRow => [n, name, values];
  // Times at midday UTC, so each falls on the same day in every zone the tests may run in.
  const records = titledRecords(type, [
    named(61, "Alpha Works", {
      [score.id]: 10,
      [stage.id]: seed.id,
      [founded.id]: "2024-01-10",
      [met.id]: "2024-03-05T12:00:00.000Z",
      [rounds.id]: [seed.id, seriesA.id],
      [remote.id]: true,
    }),
    named(62, "Beta Labs", {
      [score.id]: 50,
      [stage.id]: seriesA.id,
      [founded.id]: "2024-02-01",
      [met.id]: "2024-03-15T12:00:00.000Z",
      [rounds.id]: [seriesA.id],
      [remote.id]: false,
    }),
    named(63, "Gamma Labs"),
  ]);
  let fieldsApi: ReturnType<typeof fakeCustomFieldsApi>;

  beforeEach(() => {
    const lists = fakeOptionListsApi(optionLists, {
      palette: structuredClone(testPalette),
      "organization-kinds": structuredClone(kinds),
      locations: structuredClone(places),
      [stageList]: [structuredClone(seed), structuredClone(seriesA)],
    });
    lists.userLists.push({ id: stageList, title: "Stages" });
    api = fakeEntitiesApi({ records: structuredClone(records), fallback: fakeViewsApi([], lists.fetch).fetch });
    fieldsApi = fakeCustomFieldsApi([score, stage, founded, met, rounds, remote], api.fetch);
    vi.stubGlobal("fetch", fieldsApi.fetch);
  });

  async function openTypeList() {
    render(<App />);
    fireEvent.click(await screen.findByRole("link", { name: plural }));
    await screen.findByRole("heading", { level: 1, name: plural });
    await screen.findByRole("link", { name: "Alpha Works" });
  }

  // Band rows hold no cell.
  const titles = () =>
    screen.getAllByRole("row").flatMap((row) => {
      const cell = within(row).queryAllByRole("cell")[0];
      return cell ? [cell.textContent] : [];
    });
  const bands = () => screen.queryAllByRole("rowheader").map((band) => band.textContent);
  const count = (n: number) => countOf(n, type.labels.sentence);
  const param = (key: string) => new URLSearchParams(window.location.search).get(key);

  async function openFilterField(label: string) {
    fireEvent.click(screen.getByRole("button", { name: new RegExp(`^${copy.lists.filter.title}`) }));
    fireEvent.click(await screen.findByRole("option", { name: new RegExp(`^${label}`) }));
  }

  async function filterBoth() {
    await openFilterField("Score");
    fireEvent.click(within(screen.getByRole("radiogroup", { name: copy.lists.filter.condition })).getByRole("radio", { name: copy.lists.filter.ops.gt }));
    fireEvent.change(screen.getByRole("textbox", { name: copy.lists.filter.ops.gt }), { target: { value: "5" } });
    await waitFor(() => expect(titles()).toEqual(["Alpha Works", "Beta Labs"]));
    expect(screen.getByText(count(2))).toBeDefined();

    fireEvent.click(within(screen.getByRole("dialog", { name: copy.lists.filter.title })).getByRole("button", { name: copy.common.back }));
    fireEvent.click(await screen.findByRole("option", { name: /^Funding/ }));
    fireEvent.click(within(screen.getByRole("listbox", { name: "Funding" })).getByRole("option", { name: "Series A" }));
    await waitFor(() => expect(titles()).toEqual(["Beta Labs"]));
    closeFilterMenu();
  }

  // The first Escape goes back to the fields, the second closes the menu.
  function closeFilterMenu() {
    fireEvent.keyDown(document.activeElement as Element, { key: "Escape" });
    fireEvent.keyDown(document.activeElement as Element, { key: "Escape" });
  }

  // In one go: the Filter popover closed just before hands focus back a tick later, which would close Display.
  async function groupByStage() {
    fireEvent.click(screen.getByRole("button", { name: new RegExp(`^${copy.lists.display.title}`) }));
    fireEvent.click(screen.getByRole("button", { name: copy.lists.display.noGrouping }));
    fireEvent.click(screen.getByRole("option", { name: "Funding" }));
    fireEvent.keyDown(document.activeElement as Element, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog", { name: copy.lists.display.title })).toBeNull());
  }

  test("a custom number and a custom list filter together keep the rows both match, and the count, chips and URL follow", async () => {
    await openTypeList();

    await filterBoth();

    expect(screen.getByText(count(1))).toBeDefined();
    expect(screen.getByRole("button", { name: copy.lists.filter.active(copy.lists.filter.title, 2) })).toBeDefined();
    const chips = within(screen.getByRole("list", { name: copy.lists.filter.filters }));
    expect(chips.getAllByRole("button", { name: /^(Score|Funding):/ }).map((chip) => chip.textContent)).toEqual([`Score: ${copy.lists.filter.over("5")}`, "Funding: Series A"]);
    expect(JSON.parse(param("filters") ?? "null")).toEqual([
      { field: score.id, type: "number", op: "gt", value: 5 },
      { field: stage.id, type: "options", ids: [seriesA.id] },
    ]);

    fireEvent.click(chips.getByRole("button", { name: copy.lists.filter.removeChip("Funding") }));
    await waitFor(() => expect(titles()).toEqual(["Alpha Works", "Beta Labs"]));
    expect(screen.getByText(count(2))).toBeDefined();
  });

  const filtersParam = () => JSON.parse(param("filters") ?? "null");
  const chipTexts = () => within(screen.getByRole("list", { name: copy.lists.filter.filters })).getAllByRole("button", { name: /:/ }).map((chip) => chip.textContent);

  test.each([
    ["a date", "Founded", "2024-01-15", ["Beta Labs"]],
    ["a date and time, by its day", "Met", "2024-03-10", ["Alpha Works"]],
  ])("%s filters by day through the menu, and the URL keeps it", async (_case, label, day, kept) => {
    await openTypeList();
    const field = label === "Founded" ? founded : met;
    const [op, chipOp] =
      label === "Founded" ? ([copy.lists.filter.ops.after, copy.lists.filter.after("")] as const) : ([copy.lists.filter.ops.before, copy.lists.filter.before("")] as const);

    await openFilterField(label);
    fireEvent.click(within(screen.getByRole("radiogroup", { name: copy.lists.filter.condition })).getByRole("radio", { name: op }));
    fireEvent.change(screen.getByLabelText(op), { target: { value: day } });

    await waitFor(() => expect(titles()).toEqual(kept));
    expect(filtersParam()).toEqual([{ field: field.id, type: "date", op: label === "Founded" ? "after" : "before", date: day }]);
    expect(chipTexts()[0]).toMatch(new RegExp(`^${label}: ${chipOp}`));
  });

  test("a multi select keeps the rows holding any chosen option, and the URL keeps it", async () => {
    await openTypeList();

    await openFilterField("Rounds");
    fireEvent.click(within(screen.getByRole("listbox", { name: "Rounds" })).getByRole("option", { name: "Seed" }));
    await waitFor(() => expect(titles()).toEqual(["Alpha Works"]));
    fireEvent.click(within(screen.getByRole("listbox", { name: "Rounds" })).getByRole("option", { name: "Series A" }));

    await waitFor(() => expect(titles()).toEqual(["Alpha Works", "Beta Labs"]));
    expect(filtersParam()).toEqual([{ field: rounds.id, type: "options", ids: [seed.id, seriesA.id] }]);
    expect(chipTexts()).toEqual(["Rounds: Seed, Series A"]);
  });

  test("a checkbox keeps the boxes not checked, never set included, and the URL keeps it", async () => {
    await openTypeList();

    await openFilterField("Remote");
    fireEvent.click(within(screen.getByRole("listbox", { name: "Remote" })).getByRole("option", { name: copy.lists.filter.notChecked }));

    await waitFor(() => expect(titles()).toEqual(["Beta Labs", "Gamma Labs"]));
    expect(filtersParam()).toEqual([{ field: remote.id, type: "checkbox", checked: false }]);
  });

  test("filters of every type read from the URL keep the rows all match, and show as chips", async () => {
    const filters = [
      { field: founded.id, type: "date", op: "between", from: "2024-01-01", to: null },
      { field: met.id, type: "date", op: "between", from: null, to: "2024-03-31" },
      { field: rounds.id, type: "options", ids: [seriesA.id] },
      { field: remote.id, type: "checkbox", checked: true },
      { field: score.id, type: "number", op: "between", from: 10, to: null },
    ];
    window.history.replaceState(null, "", `/${type.slug}?filters=${encodeURIComponent(JSON.stringify(filters))}`);
    render(<App />);

    await screen.findByRole("heading", { level: 1, name: plural });
    await waitFor(() => expect(titles()).toEqual(["Alpha Works"]));
    expect(chipTexts().map((text) => text?.split(":")[0])).toEqual(["Founded", "Met", "Rounds", "Remote", "Score"]);
    expect(screen.getByRole("button", { name: copy.lists.filter.active(copy.lists.filter.title, 5) })).toBeDefined();
  });

  test("grouping by a single select heads each option's rows with its band and count, the records without one last", async () => {
    await openTypeList();

    await groupByStage();

    await waitFor(() => expect(bands()).toEqual(["Seed1", "Series A1", `${copy.lists.state.noValue("Funding")}1`]));
    expect(titles()).toEqual(["Alpha Works", "Beta Labs", "Gamma Labs"]);
    expect(screen.getByRole("button", { name: `${copy.lists.display.title}, ${copy.lists.display.groupChanged("Funding")}` })).toBeDefined();
    expect(param("group")).toBe(stage.id);
    expect(screen.getByText(count(3))).toBeDefined();
  });

  test("filters and a group are kept by a reload and by Back from a record", async () => {
    await openTypeList();
    await filterBoth();
    await groupByStage();
    await waitFor(() => expect(bands()).toEqual(["Series A1"]));

    cleanup();
    render(<App />);
    await screen.findByRole("heading", { level: 1, name: plural });
    await waitFor(() => expect(bands()).toEqual(["Series A1"]));
    expect(titles()).toEqual(["Beta Labs"]);

    fireEvent.click(screen.getByRole("link", { name: "Beta Labs" }));
    // An Application's page is titled by its role too.
    await screen.findByRole("heading", { level: 1, name: /(^|, )Beta Labs$/ });
    fireEvent.click(screen.getByRole("button", { name: copy.common.back }));

    await screen.findByRole("heading", { level: 1, name: plural });
    await waitFor(() => expect(bands()).toEqual(["Series A1"]));
    expect(screen.getByRole("button", { name: copy.lists.filter.active(copy.lists.filter.title, 2) })).toBeDefined();
  });

  test("a filter or group naming a deleted field or option is dropped as the list is read, with no error", async () => {
    const filters = [
      { field: testId(998), type: "number", op: "gt", value: 1 },
      { field: stage.id, type: "options", ids: [testId(999)] },
    ];
    window.history.replaceState(null, "", `/${type.slug}?filters=${encodeURIComponent(JSON.stringify(filters))}&group=${encodeURIComponent(JSON.stringify(testId(997)))}`);
    render(<App />);

    await screen.findByRole("link", { name: "Alpha Works" });
    expect(titles()).toEqual(["Alpha Works", "Beta Labs", "Gamma Labs"]);
    expect(screen.getByText(count(3))).toBeDefined();
    expect(screen.getByRole("button", { name: copy.lists.filter.title })).toBeDefined();
    expect(screen.getByRole("button", { name: copy.lists.display.title })).toBeDefined();
    expect(within(screen.getByRole("list", { name: copy.lists.filter.filters })).queryAllByRole("listitem")).toEqual([]);
    expect(bands()).toEqual([]);
  });

  test("deleting a field a filter and the group name drops both from the list shown", async () => {
    await openTypeList();
    await filterBoth();
    await groupByStage();
    await waitFor(() => expect(bands()).toEqual(["Series A1"]));

    fieldsApi.definitions = [score];
    cleanup();
    render(<App />);

    await screen.findByRole("heading", { level: 1, name: plural });
    await waitFor(() => expect(titles()).toEqual(["Alpha Works", "Beta Labs"]));
    expect(bands()).toEqual([]);
    expect(screen.getByRole("button", { name: copy.lists.filter.active(copy.lists.filter.title, 1) })).toBeDefined();
  });

  test.each([
    ["filters" as const, false, copy.lists.empty.clear("filters")],
    ["both" as const, true, copy.lists.empty.clear("both")],
  ])("no matches names %s, and its button clears them", async (hiding, searching, button) => {
    await openTypeList();
    await filterBoth();
    if (searching) typeInto(copy.lists.search.label, "beta");
    await openFilterField("Score");
    fireEvent.change(screen.getByRole("textbox", { name: copy.lists.filter.ops.gt }), { target: { value: "500" } });
    closeFilterMenu();

    expect(await screen.findByText(copy.lists.empty.noMatchesBody(type.labels, hiding))).toBeDefined();
    fireEvent.click(emptyAction(button));

    await waitFor(() => expect(titles()).toEqual(["Alpha Works", "Beta Labs", "Gamma Labs"]));
    expect(box(copy.lists.search.label).value).toBe("");
    expect(within(screen.getByRole("list", { name: copy.lists.filter.filters })).queryAllByRole("listitem")).toEqual([]);
  });

  test("grouping by a multi select shows a record under each option it holds, while the count stays the number of records", async () => {
    await openTypeList();

    fireEvent.click(screen.getByRole("button", { name: new RegExp(`^${copy.lists.display.title}`) }));
    fireEvent.click(screen.getByRole("button", { name: copy.lists.display.noGrouping }));
    fireEvent.click(screen.getByRole("option", { name: "Rounds" }));
    fireEvent.keyDown(document.activeElement as Element, { key: "Escape" });

    await waitFor(() => expect(bands()).toEqual(["Seed1", "Series A2", `${copy.lists.state.noValue("Rounds")}1`]));
    expect(titles()).toEqual(["Alpha Works", "Alpha Works", "Beta Labs", "Gamma Labs"]);
    expect(screen.getAllByRole("link", { name: "Alpha Works" }).map((link) => link.getAttribute("href"))).toEqual([
      `/${type.slug}/${testId(61)}`,
      `/${type.slug}/${testId(61)}`,
    ]);
    expect(screen.getByText(count(3))).toBeDefined();
  });
});

describe.each(entityTypes.map((type) => [type.labels.title.many, type] as const))("%s list columns", (plural, type: EntityType) => {
  const titleHeader = titleLabel(type);
  const stageList = testId(600);
  const [seed, seriesA] = ["Seed", "Series A"].map((name, index) => ({ id: testId(610 + index), name, position: index, color: "gray", extras: {} })) as [
    Option,
    Option,
  ];
  const entityType = type.slug as EntitySlug;
  const score = testCustomField(61, { entityType, label: "Score", kind: "number", min: null, max: null, showInTable: true });
  const stage = testCustomField(62, { entityType, label: "Funding", kind: "list", list: stageList, several: false });
  const named = (n: number, name: string, values: Record<string, unknown> = {}): TitledRow => [n, name, values];
  const records = titledRecords(type, [
    named(71, "Alpha Works", { [score.id]: 10, [stage.id]: seed.id }),
    named(72, "Beta Labs", { [score.id]: 50, [stage.id]: seriesA.id }),
    named(73, "Gamma Labs"),
  ]);
  const builtIns = type.fields.filter((field) => field.kind !== "richText");
  const builtInKeys = builtIns.filter((field) => field.key !== type.titleField).map((field) => field.key);
  const defaultHeaders = [...builtIns.map((field) => field.label), "Score"];

  beforeEach(() => {
    const lists = fakeOptionListsApi(optionLists, {
      palette: structuredClone(testPalette),
      "organization-kinds": structuredClone(kinds),
      locations: structuredClone(places),
      [stageList]: [structuredClone(seed), structuredClone(seriesA)],
    });
    lists.userLists.push({ id: stageList, title: "Stages" });
    api = fakeEntitiesApi({ records: structuredClone(records), fallback: fakeViewsApi([], lists.fetch).fetch });
    vi.stubGlobal("fetch", fakeCustomFieldsApi([score, stage], api.fetch).fetch);
  });

  async function openTypeList(search = "") {
    if (search) window.history.replaceState(null, "", `/${type.slug}?${search}`);
    render(<App />);
    if (!search) fireEvent.click(await screen.findByRole("link", { name: plural }));
    await screen.findByRole("heading", { level: 1, name: plural });
    await screen.findByRole("link", { name: "Alpha Works" });
  }

  const headers = () => screen.getAllByRole("columnheader").map((header) => header.textContent);
  const titles = () =>
    screen.getAllByRole("row").flatMap((row) => {
      const cell = within(row).queryAllByRole("cell")[0];
      return cell ? [cell.textContent] : [];
    });
  const colsParam = () => JSON.parse(new URLSearchParams(window.location.search).get("cols") ?? "null");
  const json = (value: unknown) => encodeURIComponent(JSON.stringify(value));

  async function toggleColumn(label: string) {
    fireEvent.click(screen.getByRole("button", { name: new RegExp(`^${copy.lists.display.title}`) }));
    fireEvent.click(within(await screen.findByRole("group", { name: copy.lists.columns.title })).getByRole("checkbox", { name: label }));
  }

  test("the table starts with the built-ins and Show in table fields; Columns shows and hides one, the URL keeps it, and Reset brings the default back", async () => {
    await openTypeList();
    expect(headers()).toEqual(defaultHeaders);

    await toggleColumn("Funding");
    await waitFor(() => expect(headers()).toEqual([...defaultHeaders, "Funding"]));
    fireEvent.click(within(screen.getByRole("group", { name: copy.lists.columns.title })).getByRole("checkbox", { name: "Score" }));

    await waitFor(() => expect(headers()).toEqual([...builtIns.map((field) => field.label), "Funding"]));
    expect(colsParam()).toEqual([...builtInKeys, stage.id]);
    expect(screen.getByRole("button", { name: `${copy.lists.display.title}, ${copy.lists.columns.shown(builtIns.length + 1, builtIns.length + 2)}` })).toBeDefined();

    fireEvent.click(screen.getByRole("button", { name: copy.lists.columns.reset }));
    await waitFor(() => expect(headers()).toEqual(defaultHeaders));
    expect(colsParam()).toBeNull();
  });

  test("a cols param shows those columns after the title, and one naming a deleted field is dropped", async () => {
    await openTypeList(`cols=${json([stage.id, testId(999)])}`);

    expect(headers()).toEqual([titleHeader, "Funding"]);
    expect(screen.getByRole("button", { name: `${copy.lists.display.title}, ${copy.lists.columns.shown(2, builtIns.length + 2)}` })).toBeDefined();
  });

  test("on a phone a stacked row shows only the shown columns", async () => {
    const width = window.innerWidth;
    window.innerWidth = 400;
    try {
      await openTypeList(`cols=${json([score.id])}`);
      const row = screen.getByRole("link", { name: "Alpha Works" }).closest("li") as HTMLElement;
      expect(row.textContent).toBe("Alpha Works10");
    } finally {
      window.innerWidth = width;
    }
  });

  test("hiding the column the list is sorted, filtered and grouped by keeps the same rows", async () => {
    const filters = [{ field: score.id, type: "number", op: "gt", value: 5 }];
    await openTypeList(`sort=${json({ field: score.id, direction: "desc" })}&filters=${json(filters)}&group=${json(stage.id)}&cols=${json([])}`);

    expect(headers()).toEqual([titleHeader]);
    expect(titles()).toEqual(["Alpha Works", "Beta Labs"]);
    expect(screen.queryAllByRole("rowheader").map((band) => band.textContent)).toEqual(["Seed1", "Series A1"]);
    expect(screen.getByRole("button", { name: copy.lists.filter.active(copy.lists.filter.title, 1) })).toBeDefined();
  });
});

describe.each(entityTypes.map((type) => [type.labels.title.many, type] as const))("%s list saved views", (plural, type: EntityType) => {
  const titleHeader = titleLabel(type);
  const stageList = testId(700);
  const [seed, seriesA] = ["Seed", "Series A"].map((name, index) => ({ id: testId(710 + index), name, position: index, color: "gray", extras: {} })) as [
    Option,
    Option,
  ];
  const entityType = type.slug as EntitySlug;
  const score = testCustomField(81, { entityType, label: "Score", kind: "number", min: null, max: null, showInTable: true });
  const stage = testCustomField(82, { entityType, label: "Funding", kind: "list", list: stageList, several: false });
  const named = (n: number, name: string, values: Record<string, unknown> = {}): TitledRow => [n, name, values];
  const records = titledRecords(type, [
    named(91, "Alpha Works", { [score.id]: 10, [stage.id]: seed.id }),
    named(92, "Beta Labs", { [score.id]: 50, [stage.id]: seriesA.id }),
    named(93, "Gamma Labs", { [score.id]: 70 }),
    named(94, "Delta Labs"),
  ]);
  const all = ["Alpha Works", "Beta Labs", "Delta Labs", "Gamma Labs"];
  const builtIns = type.fields.filter((field) => field.kind !== "richText").map((field) => field.label);
  const json = (value: unknown) => encodeURIComponent(JSON.stringify(value));
  const viewOf = (n: number, name: string, state: Partial<SavedView["state"]> = {}) =>
    testView(n, { name, entityType, state: { ...defaultListState(type), ...state } });
  let views: ReturnType<typeof fakeViewsApi>;
  let fetchViews: (url: string, init?: RequestInit) => Promise<Response>;

  function serve(saved: SavedView[] = []) {
    const lists = fakeOptionListsApi(optionLists, {
      palette: structuredClone(testPalette),
      "organization-kinds": structuredClone(kinds),
      locations: structuredClone(places),
      [stageList]: [structuredClone(seed), structuredClone(seriesA)],
    });
    lists.userLists.push({ id: stageList, title: "Stages" });
    views = fakeViewsApi(structuredClone(saved), lists.fetch);
    // Undo of a view's delete puts it back, as the api's journal would.
    const deleted = new Map<string, SavedView>();
    fetchViews = async (url, init) => {
      const undo = url.match(/^\/api\/changes\/(.+)\/undo$/);
      if (undo) {
        const view = deleted.get(undo[1] as string);
        if (!view) return Response.json({ message: copy.server.notFoundError }, { status: 404 });
        views.views = [...views.views, view].sort((a, b) => a.id.localeCompare(b.id));
        return Response.json({ undone: { id: undo[1], label: copy.changes.deleted(copy.terms.view, view.name) } });
      }
      const response = await views.fetch(url, init);
      if (init?.method === "DELETE" && response.ok) {
        const { data, change } = await response.clone().json();
        deleted.set(change.id, data);
      }
      return response;
    };
    api = fakeEntitiesApi({ records: structuredClone(records), fallback: (url, init) => fetchViews(url, init) });
    vi.stubGlobal("fetch", fakeCustomFieldsApi([score, stage], api.fetch).fetch);
  }

  beforeEach(() => serve());

  async function openTypeList(search = "") {
    window.history.replaceState(null, "", `/${type.slug}${search ? `?${search}` : ""}`);
    render(<App />);
    await screen.findByRole("heading", { level: 1, name: plural });
    await screen.findAllByRole("link", { name: /Works|Labs/ });
  }

  const tab = (name: string) => screen.getByRole("tab", { name });
  const unsaved = (name: string) =>
    (tab(name).getAttribute("aria-describedby") ?? "").split(" ").some((id) => document.getElementById(id)?.textContent === copy.lists.views.unsaved);
  const selected = () => {
    const current = screen.queryAllByRole("tab").find((tab) => tab.getAttribute("aria-selected") === "true");
    return current && shownText(current);
  };
  const titles = () =>
    screen.getAllByRole("row").flatMap((row) => {
      const cell = within(row).queryAllByRole("cell")[0];
      return cell ? [cell.textContent] : [];
    });
  const headers = () => screen.getAllByRole("columnheader").map((header) => header.textContent);
  const bands = () => screen.queryAllByRole("rowheader").map((band) => band.textContent);
  const params = () => Object.fromEntries(new URLSearchParams(window.location.search));
  const menu = () => screen.findByRole("dialog", { name: copy.lists.views.options });
  const nameBox = async () => within(await menu()).getByRole("textbox", { name: copy.lists.views.name }) as HTMLTextAreaElement;

  async function openMenu(name: string) {
    fireEvent.click(tab(name));
    return menu();
  }

  async function rename(text: string) {
    const name = await nameBox();
    fireEvent.change(name, { target: { value: text } });
    fireEvent.keyDown(name, { key: "Enter" });
  }

  // Search, a filter with one end, a sort, a group and a column choice, all as the URL holds them.
  const settings = {
    search: "labs",
    filters: [{ field: score.id, type: "number", op: "between", from: 20, to: null }],
    sort: { field: score.id, direction: "desc" },
    group: stage.id,
    columns: [stage.id],
  } as const;
  const settingsParams = `q=labs&filters=${json(settings.filters)}&sort=${json(settings.sort)}&group=${json(settings.group)}&cols=${json(settings.columns)}`;

  function expectSettingsShown() {
    expect(titles()).toEqual(["Beta Labs", "Gamma Labs"]);
    expect(bands()).toEqual(["Series A1", `${copy.lists.state.noValue("Funding")}1`]);
    expect(headers()).toEqual([titleHeader]);
    expect(box(copy.lists.search.label).value).toBe("labs");
    expect(screen.getByRole("button", { name: copy.lists.filter.active(copy.lists.filter.title, 1) })).toBeDefined();
  }

  test("Save as view keeps search, a one-ended filter, sort, group, view type and columns; All and back restore them", async () => {
    await openTypeList(settingsParams);
    expectSettingsShown();

    fireEvent.click(screen.getByRole("button", { name: copy.lists.views.saveAs }));

    await waitFor(() => expect(selected()).toBe(copy.lists.views.defaultName(1)));
    expect(views.views).toHaveLength(1);
    expect(screen.queryByText(copy.changes.added(copy.terms.view, copy.lists.views.defaultName(1)))).toBeNull();
    expect(views.views[0]?.state).toEqual({ ...settings, viewType: "table" });
    expect(params()).toEqual({ view: views.views[0]?.id });
    expect(screen.queryByRole("button", { name: copy.lists.views.saveChanges })).toBeNull();

    await rename("Labs");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(selected()).toBe("Labs");

    fireEvent.click(tab(copy.lists.views.all));
    await waitFor(() => expect(titles()).toEqual(all));
    expect(headers()).toEqual([...builtIns, "Score"]);
    expect(bands()).toEqual([]);
    expect(box(copy.lists.search.label).value).toBe("");
    expect(params()).toEqual({});

    fireEvent.click(tab("Labs"));
    await waitFor(() => expect(titles()).toEqual(["Beta Labs", "Gamma Labs"]));
    expectSettingsShown();
    expect(screen.queryByRole("button", { name: copy.lists.views.saveChanges })).toBeNull();
  });

  test("a change to a view marks it unsaved; Save writes it into the view, and Save as new view makes another", async () => {
    const mine = viewOf(1, "Mine", { search: "labs", sort: { field: type.titleField, direction: "asc" } });
    serve([mine]);
    await openTypeList(`view=${mine.id}`);
    await waitFor(() => expect(titles()).toEqual(["Beta Labs", "Delta Labs", "Gamma Labs"]));
    expect(unsaved("Mine")).toBe(false);

    fireEvent.click(within(screen.getByRole("columnheader", { name: titleHeader })).getByRole("button", { name: titleHeader }));
    await waitFor(() => expect(titles()).toEqual(["Gamma Labs", "Delta Labs", "Beta Labs"]));
    expect(unsaved("Mine")).toBe(true);

    fireEvent.click(screen.getByRole("button", { name: copy.lists.views.saveChanges }));

    await screen.findByText(copy.changes.edited(copy.terms.view, "Mine"));
    expect(views.views[0]?.state.sort).toEqual({ field: type.titleField, direction: "desc" });
    await waitFor(() => expect(params()).toEqual({ view: mine.id }));
    expect(screen.queryByRole("button", { name: copy.lists.views.saveChanges })).toBeNull();

    typeInto(copy.lists.search.label, "gamma");
    await waitFor(() => expect(titles()).toEqual(["Gamma Labs"]));
    fireEvent.click(within(await openMenu("Mine")).getByRole("button", { name: copy.lists.views.saveAsNew }));

    await waitFor(() => expect(selected()).toBe(copy.lists.views.defaultName(1)));
    expect(views.views.map((view) => view.name)).toEqual(["Mine", copy.lists.views.defaultName(1)]);
    expect(views.views[1]?.state.search).toBe("gamma");
    expect(views.views[0]?.state.search).toBe("labs");
    expect((await nameBox()).value).toBe(copy.lists.views.defaultName(1));
  });

  test("Reset drops the changes and keeps the view", async () => {
    const mine = viewOf(1, "Mine", { search: "labs" });
    serve([mine]);
    await openTypeList(`view=${mine.id}&q=beta`);
    await waitFor(() => expect(titles()).toEqual(["Beta Labs"]));

    fireEvent.click(screen.getByRole("button", { name: copy.lists.views.resetChanges }));

    await waitFor(() => expect(titles()).toEqual(["Beta Labs", "Delta Labs", "Gamma Labs"]));
    expect(params()).toEqual({ view: mine.id });
    expect(selected()).toBe("Mine");
  });

  test("a rename shows in the tab with no toast; a name another view has, in any case, is refused at the name", async () => {
    const remote = viewOf(1, "Remote");
    const berlin = viewOf(2, "Berlin");
    serve([remote, berlin]);
    await openTypeList(`view=${berlin.id}`);
    await openMenu("Berlin");

    await rename("remote");

    const name = await nameBox();
    await waitFor(() => expect(name.getAttribute("aria-invalid")).toBe("true"));
    expect(screen.getByText(viewNameTaken)).toBeDefined();
    expect(tab("Berlin")).toBeDefined();
    expect(views.views.map((view) => view.name)).toEqual(["Remote", "Berlin"]);

    await rename("Haifa");

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(selected()).toBe("Haifa");
    expect(views.views.map((view) => view.name)).toEqual(["Remote", "Haifa"]);
    expect(screen.queryByText(copy.changes.renamed("Berlin", "Haifa"))).toBeNull();
  });

  test("deleting the current view lands on All, and Undo brings it back and returns to it", async () => {
    const mine = viewOf(1, "Mine", { search: "labs" });
    serve([mine]);
    await openTypeList(`view=${mine.id}&q=beta`);
    await waitFor(() => expect(titles()).toEqual(["Beta Labs"]));

    fireEvent.click(within(await openMenu("Mine")).getByRole("button", { name: copy.lists.views.delete }));

    const toast = toastOf(await screen.findByText(copy.changes.deleted(copy.terms.view, "Mine")));
    await waitFor(() => expect(titles()).toEqual(all));
    expect(screen.queryByRole("tab", { name: "Mine" })).toBeNull();
    expect(selected()).toBe(copy.lists.views.all);
    expect(params()).toEqual({});

    fireEvent.click(within(toast).getByRole("button", { name: copy.common.undo }));

    expect(await screen.findByRole("tab", { name: "Mine" })).toBeDefined();
    await waitFor(() => expect(selected()).toBe("Mine"));
    await waitFor(() => expect(titles()).toEqual(all.filter((title) => title.includes("Labs"))));
  });

  test("a view naming a deleted field opens without it and shows no unsaved changes", async () => {
    const stale = viewOf(1, "Stale", {
      search: "labs",
      filters: [{ field: testId(998), type: "number", op: "gt", value: 1 }],
      group: testId(997),
      sort: { field: testId(996), direction: "desc" },
      columns: [testId(995), stage.id],
    });
    serve([stale]);
    await openTypeList(`view=${stale.id}`);

    await waitFor(() => expect(titles()).toEqual(["Beta Labs", "Delta Labs", "Gamma Labs"]));
    expect(headers()).toEqual([titleHeader, "Funding"]);
    expect(bands()).toEqual([]);
    expect(selected()).toBe("Stale");
    expect(unsaved("Stale")).toBe(false);
    expect(screen.queryByRole("button", { name: copy.lists.views.saveChanges })).toBeNull();
    expect(screen.queryByRole("button", { name: copy.lists.views.resetChanges })).toBeNull();
  });

  test("a reload and Back from a record keep the view and its unsaved change", async () => {
    const mine = viewOf(1, "Mine", { search: "labs" });
    serve([mine]);
    await openTypeList(`view=${mine.id}`);
    await waitFor(() => expect(titles()).toEqual(["Beta Labs", "Delta Labs", "Gamma Labs"]));
    typeInto(copy.lists.search.label, "beta");
    await waitFor(() => expect(titles()).toEqual(["Beta Labs"]));

    cleanup();
    render(<App />);
    await waitFor(() => expect(titles()).toEqual(["Beta Labs"]));
    expect(selected()).toBe("Mine");
    expect(screen.getByRole("button", { name: copy.lists.views.saveChanges })).toBeDefined();

    fireEvent.click(screen.getByRole("link", { name: "Beta Labs" }));
    // An Application's page is titled by its role too.
    await screen.findByRole("heading", { level: 1, name: /(^|, )Beta Labs$/ });
    fireEvent.click(screen.getByRole("button", { name: copy.common.back }));

    await screen.findByRole("heading", { level: 1, name: plural });
    await waitFor(() => expect(titles()).toEqual(["Beta Labs"]));
    expect(selected()).toBe("Mine");
    expect(box(copy.lists.search.label).value).toBe("beta");
  });

  test("a switch takes the entry's place; a record opened from a view returns to it, and the nav opens the list at All", async () => {
    const mine = viewOf(1, "Mine", { search: "labs" });
    serve([mine]);
    await openTypeList(`view=${mine.id}`);
    await waitFor(() => expect(titles()).toEqual(["Beta Labs", "Delta Labs", "Gamma Labs"]));
    typeInto(copy.lists.search.label, "beta");
    await waitFor(() => expect(titles()).toEqual(["Beta Labs"]));
    const entries = window.history.length;

    fireEvent.click(tab(copy.lists.views.all));
    await waitFor(() => expect(titles()).toEqual(all));
    expect(selected()).toBe(copy.lists.views.all);
    expect(window.history.length).toBe(entries);

    // A record opened from a view returns to it, its own history entry untouched by the switch.
    fireEvent.click(tab("Mine"));
    await waitFor(() => expect(titles()).toEqual(["Beta Labs", "Delta Labs", "Gamma Labs"]));
    fireEvent.click(screen.getByRole("link", { name: "Gamma Labs" }));
    await screen.findByRole("heading", { level: 1, name: "Gamma Labs" });
    fireEvent.click(screen.getByRole("button", { name: copy.common.back }));
    await waitFor(() => expect(titles()).toEqual(["Beta Labs", "Delta Labs", "Gamma Labs"]));
    expect(selected()).toBe("Mine");

    // The nav opens the list at All.
    fireEvent.click(within(screen.getByRole("group", { name: copy.app.nav.collections })).getByRole("link", { name: plural }));
    await waitFor(() => expect(titles()).toEqual(all));
    expect(selected()).toBe(copy.lists.views.all);
    expect(params()).toEqual({});
  });

  test("while the views load, the list waits for the view the URL names instead of showing All first", async () => {
    const mine = viewOf(1, "Mine", { search: "beta" });
    serve([mine]);
    let release = () => {};
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    const served = fetchViews;
    fetchViews = async (url, init) => {
      if (url.startsWith("/api/views")) await held;
      return served(url, init);
    };
    window.history.replaceState(null, "", `/${type.slug}?view=${mine.id}`);
    render(<App />);
    await screen.findByRole("heading", { level: 1, name: plural });
    await waitFor(() => expect(api.fetch).toHaveBeenCalledWith(expect.stringMatching(new RegExp(`^/api/entities/${type.slug}`)), expect.anything()));
    await act(() => new Promise((resolve) => setTimeout(resolve, 50)));

    expect(screen.queryByRole("link", { name: "Alpha Works" })).toBeNull();
    expect(selected()).toBeUndefined();
    expect(screen.queryByText(countOf(4, type.labels.sentence))).toBeNull();
    // Every row ever drawn, even for a beat: the rows a deferred render would have shown before the view's.
    const drawn = new Set<string>();
    const observer = new MutationObserver((records) => {
      for (const record of records)
        for (const node of record.addedNodes)
          if (node instanceof Element) for (const link of [node, ...node.querySelectorAll("a")]) if (link.matches("tr a")) drawn.add(link.textContent ?? "");
    });
    observer.observe(document.body, { childList: true, subtree: true });

    act(release);

    await waitFor(() => expect(titles()).toEqual(["Beta Labs"]));
    observer.disconnect();
    expect([...drawn]).toEqual(["Beta Labs"]);
    expect(selected()).toBe("Mine");
  });

  test("when the views fail to load, the list still shows and searches, and the tabs say so", async () => {
    const served = fetchViews;
    fetchViews = async (url, init) =>
      url.startsWith("/api/views") ? Response.json({ message: copy.common.unexpectedError }, { status: 400 }) : served(url, init);
    window.history.replaceState(null, "", `/${type.slug}?view=${json(testId(801))}`);
    render(<App />);

    await waitFor(() => expect(titles()).toEqual(all));
    expect(within(await screen.findByRole("alert")).getByRole("button", { name: copy.common.retry })).toBeDefined();
    expect(screen.queryByRole("button", { name: copy.lists.views.saveAs })).toBeNull();
    typeInto(copy.lists.search.label, "gamma");
    await waitFor(() => expect(titles()).toEqual(["Gamma Labs"]));
  });

  test("a failed save or delete says why once", async () => {
    const mine = viewOf(1, "Mine");
    serve([mine]);
    const served = fetchViews;
    fetchViews = async (url, init) =>
      url.startsWith("/api/views/") && init?.method !== undefined
        ? Response.json({ message: `Refused ${init.method}.` }, { status: 409 })
        : served(url, init);
    await openTypeList(`view=${mine.id}&q=beta`);
    await waitFor(() => expect(titles()).toEqual(["Beta Labs"]));

    fireEvent.click(screen.getByRole("button", { name: copy.lists.views.saveChanges }));
    await screen.findByText(/Refused PATCH\./);
    await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
    expect(screen.getAllByText(/Refused PATCH/)).toHaveLength(1);
    expect(params()).toEqual({ view: mine.id, q: "beta" });

    fireEvent.click(within(await openMenu("Mine")).getByRole("button", { name: copy.lists.views.delete }));
    await screen.findByText(/Refused DELETE\./);
    await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
    expect(screen.getAllByText(/Refused DELETE\./)).toHaveLength(1);
    expect(selected()).toBe("Mine");
  });
});

describe("bulk actions", () => {
  async function pick(...names: string[]) {
    await openList();
    for (const name of names) fireEvent.click(await screen.findByRole("checkbox", { name: copy.common.components.selectRow(name) }));
    return screen.getByRole("toolbar", { name: copy.lists.bulk.selected(names.length) });
  }

  test("Set field picks a field, then an option, and writes it to every picked record at once, with Undo", async () => {
    const bar = await pick("Acme", "Bootcamp");

    fireEvent.click(within(bar).getByRole("button", { name: copy.lists.bulk.setField }));
    fireEvent.click(await screen.findByRole("option", { name: copy.terms.kind.title.one }));
    fireEvent.click(await screen.findByRole("option", { name: "Course" }));

    await waitFor(() =>
      expect(api.writes).toEqual([{ method: "PATCH", url: "/api/entities/organizations", body: { ids: [acme.id, bootcamp.id], values: { kind: course.id } } }]),
    );
    const undo = await screen.findByRole("button", { name: copy.common.undo });
    expect(toastOf(undo).textContent).toMatch(new RegExp(countOf(2, copy.terms.organization.sentence)));
    await waitFor(() => expect(screen.queryByRole("toolbar")).toBeNull());
  });

  test("a failed Set field keeps the selection and says why", async () => {
    const rest = globalThis.fetch;
    vi.stubGlobal("fetch", async (url: string, init?: RequestInit) =>
      url === "/api/entities/organizations" && init?.method === "PATCH" ? Response.json({ message: "Refused." }, { status: 409 }) : rest(url, init),
    );
    const bar = await pick("Acme");

    fireEvent.click(within(bar).getByRole("button", { name: copy.lists.bulk.setField }));
    fireEvent.click(await screen.findByRole("option", { name: copy.terms.location.title.one }));
    fireEvent.click(await screen.findByRole("option", { name: "Haifa" }));

    expect(await screen.findByText(/Refused\./)).toBeDefined();
    expect(screen.getByRole("toolbar", { name: copy.lists.bulk.selected(1) })).toBeDefined();
  });

  test("Delete asks first, naming the count and what goes with them, and Cancel sends nothing", async () => {
    setup([acme, bootcamp], { [acme.id]: { removedFrom: 1, deleted: [{ type: "applications", count: 2 }] }, [bootcamp.id]: { deleted: [{ type: "applications", count: 1 }] } });
    const bar = await pick("Acme", "Bootcamp");

    fireEvent.click(within(bar).getByRole("button", { name: copy.common.delete }));

    const confirm = await screen.findByRole("alertdialog", { name: copy.lists.bulk.deleteTitleMany(2, copy.terms.organization) });
    expect(within(confirm).getByText(new RegExp(countOf(3, copy.terms.application.sentence)))).toBeDefined();
    expect(api.writes).toEqual([]);
    fireEvent.click(within(confirm).getByRole("button", { name: copy.common.cancel }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(api.writes).toEqual([]);
    expect(screen.getByRole("toolbar", { name: copy.lists.bulk.selected(2) })).toBeDefined();
  });

  test("confirming a bulk Delete sends one write for every picked record, and the toast offers Undo", async () => {
    const bar = await pick("Acme", "Bootcamp");

    fireEvent.click(within(bar).getByRole("button", { name: copy.common.delete }));
    fireEvent.click(within(await screen.findByRole("alertdialog", { name: copy.lists.bulk.deleteTitleMany(2, copy.terms.organization) })).getByRole("button", { name: copy.lists.bulk.delete }));

    await waitFor(() => expect(api.writes).toEqual([{ method: "POST", url: "/api/entities/organizations/delete", body: { ids: [acme.id, bootcamp.id] } }]));
    const undo = await screen.findByRole("button", { name: copy.common.undo });
    expect(toastOf(undo).textContent).toMatch(new RegExp(countOf(2, copy.terms.organization.sentence)));
    await waitFor(() => expect(screen.queryByRole("link", { name: "Acme" })).toBeNull());
    expect(screen.queryByRole("link", { name: "Bootcamp" })).toBeNull();
    expect(screen.queryByRole("toolbar")).toBeNull();
  });

  test("the confirm goes when the selection changes under it, since what it says goes would be stale", async () => {
    setup([acme, bootcamp], { [acme.id]: { deleted: [{ type: "applications", count: 2 }] }, [bootcamp.id]: { deleted: [{ type: "applications", count: 2 }] } });
    const bar = await pick("Acme", "Bootcamp");

    fireEvent.click(within(bar).getByRole("button", { name: copy.common.delete }));
    const confirm = await screen.findByRole("alertdialog", { name: copy.lists.bulk.deleteTitleMany(2, copy.terms.organization) });
    expect(within(confirm).getByText(new RegExp(countOf(4, copy.terms.application.sentence)))).toBeDefined();
    fireEvent.click(screen.getByRole("checkbox", { name: copy.common.components.selectRow("Bootcamp"), hidden: true }));

    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(api.writes).toEqual([]);
    expect(screen.getByRole("toolbar", { name: copy.lists.bulk.selected(1) })).toBeDefined();
  });

  test("the confirm goes once nothing is left picked", async () => {
    const bar = await pick("Acme");

    fireEvent.click(within(bar).getByRole("button", { name: copy.common.delete }));
    await screen.findByRole("alertdialog");
    fireEvent.click(screen.getByRole("checkbox", { name: copy.common.components.selectRow("Acme"), hidden: true }));

    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(api.writes).toEqual([]);
  });

  test("a bulk Delete of one record names it", async () => {
    const bar = await pick("Acme");

    fireEvent.click(within(bar).getByRole("button", { name: copy.common.delete }));

    expect(await screen.findByRole("alertdialog", { name: copy.lists.bulk.deleteTitleOne("Acme") })).toBeDefined();
  });
});
