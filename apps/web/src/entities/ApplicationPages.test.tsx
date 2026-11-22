import { applicationType, copy, count, contactApplicationsLink, contactType, type EntityRecord, emptyEntityValues, type LinkOf, type Option, optionLists, organizationType } from "@nextrole/shared";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { App } from "../App";
import { fakeCustomFieldsApi, testCustomField } from "../custom-fields/fake-api";
import { fakeOptionListsApi, testId, testPalette } from "../option-lists/fake-api";
import { fakeViewsApi } from "../views/fake-api";
import { fakeEntitiesApi, testRecord } from "./fake-api";

const stage = (n: number, name: string, position: number, category: string): Option => ({
  id: testId(n),
  name,
  position,
  color: testPalette[0]?.id as string,
  extras: { category },
});
const stages = [
  stage(22, "Saved", 2, "open"),
  stage(20, "Applied", 0, "active"),
  stage(21, "Wishlist", 1, "open"),
  stage(23, "Rejected", 4, "lost"),
  stage(24, "Accepted", 3, "won"),
];
const [, applied, wishlist] = stages as [Option, Option, Option];
const role = (n: number, name: string, position: number): Option => ({ id: testId(n), name, position, color: testPalette[1]?.id as string, extras: {} });
const roles = [role(50, "Backend Engineer", 0), role(51, "Data Engineer", 1)];
const [backendRole, dataRole] = roles as [Option, Option];

const location = testCustomField(0, { entityType: "applications", label: "Location", kind: "list", list: "locations", several: false, showInTable: true });
const salary = testCustomField(2, { entityType: "applications", label: "Salary", kind: "salary", showInTable: true });
const referredBy = testCustomField(4, { entityType: "applications", label: copy.starter.fields.referrer, kind: "relation", target: "contacts", several: false, showInTable: true });
const preinstalled = [location, salary, referredBy];

const organization = (n: number, name: string) => testRecord(n, { ...emptyEntityValues(organizationType), name });
const acme = organization(1, "Acme");
const bootcamp = organization(2, "Bootcamp");
const backend = testRecord(3, {
  ...emptyEntityValues(applicationType),
  organization: acme.id,
  role: backendRole.id,
  stage: applied.id,
  [salary.id]: { amount: 85000, period: "year" },
});

const elsewhere = testRecord(4, { ...emptyEntityValues(applicationType), organization: bootcamp.id, role: dataRole.id, stage: wishlist.id });

let api: ReturnType<typeof fakeEntitiesApi>;

const testLists = (more: Record<string, Option[]> = {}) =>
  fakeOptionListsApi(optionLists, { palette: structuredClone(testPalette), stages: structuredClone(stages), roles: structuredClone(roles), ...more });

function setup(applications: EntityRecord[] = [backend]) {
  const lists = testLists();
  api = fakeEntitiesApi({
    records: { organizations: structuredClone([acme, bootcamp]), applications: structuredClone(applications) },
    fallback: fakeViewsApi([], lists.fetch).fetch,
    lists: lists.lists,
  });
  vi.stubGlobal("fetch", fakeCustomFieldsApi(structuredClone(preinstalled), api.fetch).fetch);
}

beforeEach(() => setup());

const desktopWidth = window.innerWidth;

afterEach(() => {
  window.innerWidth = desktopWidth;
  vi.unstubAllGlobals();
  window.history.replaceState(null, "", "/");
  localStorage.clear();
});

async function openAddress(path: string) {
  window.history.replaceState(null, "", path);
  render(<App />);
}

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const selectRow = (name: string) => new RegExp(`^${escapeRegExp(copy.common.components.selectRow(name))}`);
const organizationPicker = () => screen.getByRole("button", { name: copy.terms.organization.title.one });

test("the list names each Application by its Organization, with its role, Stage and salary", async () => {
  await openAddress("/applications");

  await waitFor(() => expect(screen.getAllByRole("row").length).toBeGreaterThan(1));
  const rows = screen.getAllByRole("row");
  const headers = within(rows[0] as HTMLElement).getAllByRole("columnheader").map((cell) => cell.textContent);
  expect(headers.slice(0, 3)).toEqual([copy.terms.organization.title.one, copy.terms.role.title.one, copy.terms.stage.title.one]);
  expect(headers).toContain(copy.starter.fields.salary);
  const row = within(rows[1] as HTMLElement);
  expect(row.getByRole("link", { name: "Acme" }).getAttribute("href")).toBe(`/applications/${backend.id}`);
  expect(row.getByText("Backend Engineer")).toBeDefined();
  await row.findAllByText("Applied");
  expect(row.getByText(new RegExp(`85,000.*${escapeRegExp(copy.optionLists.fixed.salaryPeriods.year)}`, "i"))).toBeDefined();
});

test("an Application's bar names its Organization, its tab the Organization and role, its header names the Organization, and it has no Clear for it", async () => {
  await openAddress(`/applications/${backend.id}`);

  expect(await screen.findByRole("heading", { level: 1, name: "Acme" })).toBeDefined();
  await waitFor(() => expect(document.title).toMatch(new RegExp(`^Acme · Backend Engineer - ${escapeRegExp(copy.terms.application.title.many)} - `)));
  await waitFor(() => expect(organizationPicker().textContent).toBe("Acme"));
  await waitFor(() => expect(screen.getByRole("combobox", { name: copy.terms.role.title.one }).textContent).toBe("Backend Engineer"));
  expect(screen.getByRole("link", { name: copy.records.fields.openLink("Acme") }).getAttribute("href")).toBe(`/organizations/${acme.id}`);
  expect(screen.queryByRole("button", { name: copy.records.fields.clear(copy.terms.organization.title.one) })).toBeNull();
});

test("an Application's page waits for the Roles list, so its tab never names the Organization alone first", async () => {
  let release = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  const served = globalThis.fetch;
  const titles: string[] = [];
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    if (url === "/api/option-lists/roles") await held;
    return served(url, init);
  });
  const watch = new MutationObserver(() => titles.push(document.title));
  watch.observe(document.head, { subtree: true, childList: true, characterData: true });
  await openAddress(`/applications/${backend.id}`);
  await waitFor(() => expect(api.fetch).toHaveBeenCalledWith(`/api/entities/applications/${backend.id}`, expect.anything()));

  expect(screen.queryByRole("heading", { level: 1, name: "Acme" })).toBeNull();
  act(() => release());
  await waitFor(() => expect(document.title).toMatch(/^Acme · Backend Engineer - /));
  watch.disconnect();
  expect(titles.filter((title) => /^Acme -/.test(title))).toEqual([]);
});

test("Stage is the header's first fact, ahead of Role, and Stage is not in Details", async () => {
  await openAddress(`/applications/${backend.id}`);
  await screen.findByRole("heading", { level: 1, name: "Acme" });

  const stagePicker = await screen.findByRole("combobox", { name: copy.terms.stage.title.one });
  await waitFor(() => expect(stagePicker.textContent).toBe("Applied"));
  const role = screen.getByRole("combobox", { name: copy.terms.role.title.one });
  expect(stagePicker.compareDocumentPosition(role) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(within(screen.getByRole("region", { name: copy.records.page.detailsTitle })).queryByText(copy.terms.stage.title.one)).toBeNull();
});

test("a required choice offers no None", async () => {
  await openAddress(`/applications/${backend.id}`);
  await screen.findByRole("heading", { level: 1, name: "Acme" });

  fireEvent.click(screen.getByRole("combobox", { name: copy.terms.stage.title.one }));

  await screen.findByRole("option", { name: "Wishlist" });
  expect(screen.queryByRole("option", { name: copy.common.none })).toBeNull();
});

test("the Organization picker offers every Organization, and picking one saves it and renames the page", async () => {
  await openAddress(`/applications/${backend.id}`);
  await screen.findByRole("heading", { level: 1, name: "Acme" });

  fireEvent.click(organizationPicker());
  fireEvent.click(await screen.findByRole("option", { name: /Bootcamp/ }));

  await waitFor(() => expect(api.writes).toEqual([{ method: "PATCH", url: `/api/entities/applications/${backend.id}`, body: { organization: bootcamp.id } }]));
  expect(await screen.findByRole("heading", { level: 1, name: "Bootcamp" })).toBeDefined();
});

test("the Organization picker reaches past its first page of Organizations with Show more", async () => {
  const many = Array.from({ length: 25 }, (_, index) => organization(100 + index, `Org ${String(index).padStart(2, "0")}`));
  const lists = testLists();
  api = fakeEntitiesApi({
    records: { organizations: structuredClone([acme, ...many]), applications: structuredClone([backend]) },
    fallback: fakeViewsApi([], lists.fetch).fetch,
    lists: lists.lists,
  });
  vi.stubGlobal("fetch", fakeCustomFieldsApi(structuredClone(preinstalled), api.fetch).fetch);
  await openAddress(`/applications/${backend.id}`);
  await screen.findByRole("heading", { level: 1, name: "Acme" });

  fireEvent.click(organizationPicker());
  await screen.findByRole("option", { name: /Org 00/ });
  expect(screen.queryByRole("option", { name: /Org 24/ })).toBeNull();
  fireEvent.click(screen.getByRole("option", { name: copy.common.components.picker.showMore }));

  fireEvent.click(await screen.findByRole("option", { name: /Org 24/ }));
  await waitFor(() => expect(api.writes).toEqual([{ method: "PATCH", url: `/api/entities/applications/${backend.id}`, body: { organization: many[24]?.id } }]));
});

test("the Salary filter says it compares yearly amounts", async () => {
  await openAddress("/applications");
  await waitFor(() => expect(screen.getAllByRole("row").length).toBeGreaterThan(1));

  fireEvent.click(screen.getByRole("button", { name: new RegExp(`^${copy.lists.filter.title}`) }));
  fireEvent.click(await screen.findByRole("option", { name: /^Salary/ }));

  const box = await screen.findByRole("textbox", { name: copy.lists.filter.ops.lt });
  const hint = document.getElementById(box.getAttribute("aria-describedby") ?? "");
  expect(hint?.textContent).toBe(copy.lists.filter.salaryHint);
});

async function openNewPage() {
  await openAddress("/applications");
  fireEvent.click((await screen.findAllByRole("link", { name: copy.records.page.new(copy.terms.application) }))[0] as HTMLElement);
  await screen.findByRole("heading", { level: 1, name: copy.records.page.new(copy.terms.application) });
}

test("the New page starts in the first open Stage, and Save sends it", async () => {
  await openNewPage();

  await waitFor(() => expect(screen.getByRole("combobox", { name: copy.terms.stage.title.one }).textContent).toBe("Wishlist"));
  fireEvent.click(organizationPicker());
  fireEvent.click(await screen.findByRole("option", { name: /Bootcamp/ }));
  fireEvent.click(screen.getByRole("button", { name: copy.common.save }));

  expect(await screen.findByRole("heading", { level: 1, name: "Bootcamp" })).toBeDefined();
  expect(api.writes.at(-1)?.body).toMatchObject({ organization: bootcamp.id, stage: wishlist.id });
});

test("the New page asks nothing on leaving when only its starting Stage is set", async () => {
  await openNewPage();
  await waitFor(() => expect(screen.getByRole("combobox", { name: copy.terms.stage.title.one }).textContent).toBe("Wishlist"));

  fireEvent.click(screen.getByRole("button", { name: copy.common.cancel }));

  expect(await screen.findByRole("heading", { level: 1, name: copy.terms.application.title.many })).toBeDefined();
});

test("the New page focuses its Organization picker where the device can point, and not on touch, where a ring would show before any tap", async () => {
  await openNewPage();
  await waitFor(() => expect(document.activeElement).toBe(organizationPicker()));
  cleanup();

  const matchMedia = window.matchMedia;
  window.matchMedia = (query: string) => ({ ...matchMedia(query), matches: query === "(any-hover: hover)" ? false : matchMedia(query).matches });
  try {
    await openNewPage();
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(document.activeElement).not.toBe(organizationPicker());
  } finally {
    window.matchMedia = matchMedia;
  }
});

test("Save without an Organization says it is needed there, focuses it and sends nothing", async () => {
  await openNewPage();

  fireEvent.click(screen.getByRole("button", { name: copy.common.save }));

  expect(await screen.findByRole("alert")).toBeDefined();
  await waitFor(() => expect(document.activeElement).toBe(organizationPicker()));
  expect(api.writes).toEqual([]);
});

test("the picker creates an Organization from its search, and the draft takes it", async () => {
  await openNewPage();

  fireEvent.click(organizationPicker());
  fireEvent.change(await screen.findByPlaceholderText(copy.common.components.relationPicker.searchOrCreate), { target: { value: "Globex" } });
  fireEvent.click(await screen.findByRole("option", { name: copy.common.components.relationPicker.create(copy.terms.organization.title.one, "Globex") }));

  await waitFor(() => expect(organizationPicker().textContent).toBe("Globex"));
  expect(api.writes).toEqual([{ method: "POST", url: "/api/entities/organizations", body: { name: "Globex" } }]);
  const created = api.records.organizations?.find((record) => record.values.name === "Globex");
  fireEvent.click(screen.getByRole("button", { name: copy.common.save }));
  await screen.findByRole("heading", { level: 1, name: "Globex" });
  expect(api.writes.at(-1)?.body).toMatchObject({ organization: created?.id });
});

test("?organization= starts the New page on that Organization", async () => {
  await openAddress(`/applications/new?organization=${bootcamp.id}`);

  await screen.findByRole("heading", { level: 1, name: copy.records.page.new(copy.terms.application) });
  await waitFor(() => expect(organizationPicker().textContent).toBe("Bootcamp"));
  act(() => fireEvent.click(screen.getByRole("button", { name: copy.common.save })));

  await screen.findByRole("heading", { level: 1, name: "Bootcamp" });
  expect(api.writes.at(-1)?.body).toMatchObject({ organization: bootcamp.id });
});

const stageShown = () => screen.getByRole("combobox", { name: copy.terms.stage.title.one }).textContent;

test("?stage= starts the New page in that Stage, and an id that is no Stage starts it in the first open one", async () => {
  await openAddress(`/applications/new?stage=${applied.id}`);
  await waitFor(() => expect(stageShown()).toBe("Applied"));
  cleanup();

  for (const asked of ["bogus", testId(99), location.id]) {
    await openAddress(`/applications/new?stage=${asked}`);
    await waitFor(() => expect(stageShown()).toBe("Wishlist"));
    cleanup();
  }
});

test("an id that is no option of an optional choice leaves it empty", async () => {
  await openAddress(`/applications/new?role=${applied.id}`);
  await waitFor(() => expect(stageShown()).toBe("Wishlist"));
  fireEvent.click(organizationPicker());
  fireEvent.click(await screen.findByRole("option", { name: /Bootcamp/ }));
  fireEvent.click(screen.getByRole("button", { name: copy.common.save }));

  await screen.findByRole("heading", { level: 1, name: "Bootcamp" });
  expect(api.writes.at(-1)?.body).toMatchObject({ role: null });
});

test("a checkbox starts checked only from true in the address", async () => {
  const remote = testCustomField(70, { entityType: "applications", label: "Remote", kind: "checkbox" });
  vi.stubGlobal("fetch", fakeCustomFieldsApi([...structuredClone(preinstalled), remote], api.fetch).fetch);
  const checked = () => screen.getByRole("checkbox", { name: remote.label }).getAttribute("aria-checked");

  await openAddress(`/applications/new?${remote.id}=true`);
  await waitFor(() => expect(checked()).toBe("true"));
  cleanup();

  for (const asked of ["yes", "1", '"true"']) {
    await openAddress(`/applications/new?${remote.id}=${encodeURIComponent(asked)}`);
    await waitFor(() => expect(stageShown()).toBe("Wishlist"));
    expect(checked()).toBe("false");
    cleanup();
  }
});

async function openMoreMenu() {
  fireEvent.pointerDown(screen.getByRole("button", { name: copy.common.moreActions }), { button: 0, ctrlKey: false });
  return screen.findByRole("menu");
}

test("an Organization's page lists its own Applications with role and Stage, and New application opens the New page on it", async () => {
  setup([backend, elsewhere]);
  await openAddress(`/organizations/${acme.id}`);

  const section = await screen.findByRole("region", { name: copy.terms.application.title.many });
  const row = await within(section).findByRole("link", { name: /Backend Engineer/ });
  expect(row.getAttribute("href")).toBe(`/applications/${backend.id}`);
  expect((await within(row).findAllByText("Applied")).length).toBeGreaterThan(0);
  expect(within(section).queryByText("Data Engineer")).toBeNull();
  expect(within(section).queryByRole("link", { name: copy.records.links.add(copy.terms.application) })).toBeNull();
  expect(within(section).queryByText(copy.records.page.noRole)).toBeNull();

  fireEvent.click(screen.getByRole("link", { name: copy.records.page.new(copy.terms.application) }));
  await screen.findByRole("heading", { level: 1, name: copy.records.page.new(copy.terms.application) });
  await waitFor(() => expect(organizationPicker().textContent).toBe("Acme"));
});

test("a record's more menu sits on its name's line, not in the page bar, on a phone too", async () => {
  window.innerWidth = 360;
  await openAddress(`/organizations/${acme.id}`);

  const bar = (await screen.findByRole("heading", { level: 1, name: "Acme" })).closest("header") as HTMLElement;
  expect(within(bar).queryByRole("button", { name: copy.common.moreActions })).toBeNull();
  const nameLine = document.querySelector("[data-slot=record-name]")?.parentElement as HTMLElement;
  fireEvent.pointerDown(within(nameLine).getByRole("button", { name: copy.common.moreActions }), { button: 0, ctrlKey: false });
  expect(within(await screen.findByRole("menu")).getByRole("menuitem", { name: copy.records.delete.action(copy.terms.organization) })).toBeDefined();
});

test("an Organization's Application with no role says so, rather than repeating the Organization's name", async () => {
  const wish = testRecord(6, { ...emptyEntityValues(applicationType), organization: acme.id, stage: wishlist.id });
  setup([backend, wish]);
  await openAddress(`/organizations/${acme.id}`);

  const section = await screen.findByRole("region", { name: copy.terms.application.title.many });
  const row = await within(section).findByRole("link", { name: new RegExp(escapeRegExp(copy.records.page.noRole)) });
  expect(row.getAttribute("href")).toBe(`/applications/${wish.id}`);
  expect(within(section).queryByText("Acme")).toBeNull();
});

test("a Role is picked from the Roles list and saves at once", async () => {
  await openAddress(`/applications/${backend.id}`);
  await screen.findByRole("heading", { level: 1, name: "Acme" });

  fireEvent.click(screen.getByRole("combobox", { name: copy.terms.role.title.one }));
  fireEvent.click(await screen.findByRole("option", { name: "Data Engineer" }));

  await waitFor(() => expect(api.writes).toEqual([{ method: "PATCH", url: `/api/entities/applications/${backend.id}`, body: { role: dataRole.id } }]));
  await waitFor(() => expect(document.title).toMatch(/^Acme · Data Engineer - /));
});

test("a Role not in the list is created from the picker and picked", async () => {
  await openAddress(`/applications/${backend.id}`);
  await screen.findByRole("heading", { level: 1, name: "Acme" });

  fireEvent.click(screen.getByRole("combobox", { name: copy.terms.role.title.one }));
  fireEvent.change(await screen.findByPlaceholderText(copy.optionLists.picker.searchOrCreate), { target: { value: "Platform Engineer" } });
  fireEvent.click(await screen.findByRole("option", { name: copy.optionLists.picker.create("Platform Engineer") }));

  await waitFor(() => expect(screen.getByRole("combobox", { name: copy.terms.role.title.one }).textContent).toBe("Platform Engineer"));
  const created = api.lists.roles?.find((option) => option.name === "Platform Engineer");
  await waitFor(() => expect(api.writes).toEqual([{ method: "PATCH", url: `/api/entities/applications/${backend.id}`, body: { role: created?.id } }]));
});

test("an Organization with no Applications says so", async () => {
  setup([backend]);
  await openAddress(`/organizations/${bootcamp.id}`);

  const section = await screen.findByRole("region", { name: copy.terms.application.title.many });
  expect(await within(section).findByText(copy.records.applications.empty)).toBeDefined();
  expect(within(section).queryByText("0")).toBeNull();
});

test("Duplicate makes a copy in the first open Stage and opens it", async () => {
  await openAddress(`/applications/${backend.id}`);
  await screen.findByRole("heading", { level: 1, name: "Acme" });

  fireEvent.click(within(await openMoreMenu()).getByRole("menuitem", { name: copy.records.delete.duplicate(copy.terms.application) }));

  await waitFor(() => expect(window.location.pathname).not.toBe(`/applications/${backend.id}`));
  expect(api.writes).toEqual([{ method: "POST", url: `/api/entities/applications/${backend.id}/duplicate`, body: {} }]);
  const duplicated = api.records.applications?.find((record) => record.id !== backend.id);
  expect(window.location.pathname).toBe(`/applications/${duplicated?.id}`);
  expect(duplicated?.values).toMatchObject({ organization: acme.id, role: backendRole.id, stage: wishlist.id, [salary.id]: { amount: 85000, period: "year" } });
  await waitFor(() => expect(screen.getByRole("combobox", { name: copy.terms.stage.title.one }).textContent).toBe("Wishlist"));
});

test("a type that declares no duplicate offers no Duplicate", async () => {
  await openAddress(`/organizations/${acme.id}`);
  await screen.findByRole("heading", { level: 1, name: "Acme" });

  expect(within(await openMoreMenu()).queryByRole("menuitem", { name: copy.records.delete.duplicate(copy.terms.application) })).toBeNull();
});

test("the Stage menu groups Stages under their categories in order, the current one checked and active", async () => {
  await openAddress(`/applications/${backend.id}`);
  await screen.findByRole("heading", { level: 1, name: "Acme" });

  fireEvent.click(screen.getByRole("combobox", { name: copy.terms.stage.title.one }));

  await screen.findByRole("option", { name: "Wishlist" });
  const groups = within(screen.getByRole("listbox")).getAllByRole("group").map((group) => [
    group.getAttribute("aria-labelledby") && document.getElementById(group.getAttribute("aria-labelledby") as string)?.textContent,
    within(group).getAllByRole("option").map((option) => option.textContent),
  ]);
  expect(groups).toEqual([
    [copy.optionLists.fixed.stageCategories.open, ["Wishlist", "Saved"]],
    [copy.optionLists.fixed.stageCategories.active, ["Applied"]],
    [copy.optionLists.fixed.stageCategories.won, ["Accepted"]],
    [copy.optionLists.fixed.stageCategories.lost, ["Rejected"]],
  ]);
  const checked = screen.getAllByRole("option").filter((option) => option.getAttribute("data-checked") === "true");
  expect(checked.map((option) => option.textContent)).toEqual(["Applied"]);
  expect(screen.getByRole("listbox").querySelector("[data-selected=true]")?.textContent).toBe("Applied");
});

test("on a phone a row shows the role under the Organization and the Stage on the right", async () => {
  window.innerWidth = 360;
  await openAddress("/applications");

  const name = await screen.findByRole("link", { name: "Acme" });
  const row = name.closest("li") as HTMLElement;
  const [left, right] = [...row.children].filter((part) => !part.matches("[data-select]")) as HTMLElement[];
  expect(left?.textContent).toBe("AcmeBackend Engineer");
  await waitFor(() => expect(right?.textContent).toBe("Applied"));
});

test("the list opens on the most recently updated Application first", async () => {
  setup([backend, { ...elsewhere, updatedAt: "2026-11-12T09:00:00.000Z" }]);
  await openAddress("/applications");

  await screen.findByRole("link", { name: "Bootcamp" });
  const names = screen.getAllByRole("row").slice(1).map((row) => within(row).getAllByRole("link")[0]?.textContent);
  expect(names).toEqual(["Bootcamp", "Acme"]);
});

function setupPeople(links: LinkOf[], applications: EntityRecord[] = [backend, elsewhere]) {
  const lists = testLists({ "hiring-roles": [recruiter] });
  api = fakeEntitiesApi({
    records: { organizations: structuredClone([acme, bootcamp]), applications: structuredClone(applications), contacts: [lena] },
    fallback: fakeViewsApi([], lists.fetch).fetch,
    lists: lists.lists,
    link: contactApplicationsLink,
    links,
    roles: [{ id: recruiter.id, name: recruiter.name }],
  });
  vi.stubGlobal("fetch", fakeCustomFieldsApi(structuredClone(preinstalled), api.fetch).fetch);
}

const lena = testRecord(5, { ...emptyEntityValues(contactType), name: "Lena Hartmann" });
const recruiter: Option = { id: testId(30), name: "Recruiter", position: 0, color: testPalette[0]?.id as string, extras: {} };
const lenaOnBackend = { id: testId(40), contactId: lena.id, applicationId: backend.id, role: { id: recruiter.id, name: recruiter.name } } as LinkOf;

test("an Application's page lists its People with their roles in the panel", async () => {
  setupPeople([lenaOnBackend]);
  await openAddress(`/applications/${backend.id}`);

  const people = await screen.findByRole("region", { name: copy.terms.person.title.many });
  const row = await within(people).findByRole("link", { name: /Lena Hartmann/ });
  expect(row.textContent).toBe("LHLena HartmannRecruiter");
  expect(within(people).getByRole("button", { name: copy.records.links.add(copy.terms.person) })).toBeDefined();
});

test("an Application with no people shows its title and add button alone", async () => {
  setupPeople([]);
  await openAddress(`/applications/${backend.id}`);

  const people = await screen.findByRole("region", { name: copy.terms.person.title.many });
  await within(people).findByRole("button", { name: copy.records.links.add(copy.terms.person) });
  expect(within(people).queryByText(copy.lists.empty.none(copy.terms.person.sentence.many))).toBeNull();
});

test("a Contact's page lists their Applications by Organization, with the role title and their role, beside their Organizations", async () => {
  setupPeople([lenaOnBackend]);
  await openAddress(`/contacts/${lena.id}`);

  const applications = await screen.findByRole("region", { name: copy.terms.application.title.many });
  const row = await within(applications).findByRole("link", { name: /Acme/ });
  expect(row.textContent).toMatch(/^Acme.*Backend Engineer.*Recruiter.*Applied$/);
  expect(row.getAttribute("href")).toBe(`/applications/${backend.id}`);
  expect(screen.getByRole("region", { name: copy.terms.organization.title.many })).toBeDefined();
});

test("a Contact's Application rows show their Stage from the link rows, so a failed Applications list does not hide it", async () => {
  setupPeople([lenaOnBackend]);
  const served = vi.mocked(fetch);
  vi.stubGlobal(
    "fetch",
    vi.fn((url: string, init?: RequestInit) =>
      url === "/api/entities/applications" ? Promise.resolve(Response.json({ message: "The server is busy." }, { status: 500 })) : served(url, init),
    ),
  );
  await openAddress(`/contacts/${lena.id}`);

  const applications = await screen.findByRole("region", { name: copy.terms.application.title.many });
  const row = await within(applications).findByRole("link", { name: /Acme/ });
  await waitFor(() => expect(row.textContent).toMatch(/Applied$/));
  expect(within(applications).getByRole("button", { name: new RegExp(`${escapeRegExp(copy.records.links.edit(""))}.*Acme.*Backend Engineer`) })).toBeDefined();
});

test("the New page's name slot asks for an Organization, not a free name", async () => {
  await openNewPage();

  expect(organizationPicker().textContent).toBe(copy.terms.organization.title.one);
});

test("an empty choice in Details reads None, the word its picker offers to clear it", async () => {
  await openAddress(`/applications/${backend.id}`);
  await screen.findByRole("heading", { level: 1, name: "Acme" });

  const place = screen.getByRole("combobox", { name: copy.starter.fields.location });
  expect(place.textContent).toBe(copy.common.none);
  expect(screen.getByRole("button", { name: copy.starter.fields.referrer }).textContent).toBe(copy.common.none);
  fireEvent.click(place);
  expect(await screen.findByRole("option", { name: copy.common.none })).toBeDefined();
});

test("the Organization picker offers no None, as it is required", async () => {
  await openAddress(`/applications/${backend.id}`);
  await screen.findByRole("heading", { level: 1, name: "Acme" });

  fireEvent.click(organizationPicker());

  await screen.findByRole("option", { name: /Bootcamp/ });
  expect(screen.queryByRole("option", { name: copy.common.none })).toBeNull();
});

test("Move to stage moves every picked Application in one write, each gets a Stage history entry, and the toast offers Undo", async () => {
  setup([backend, elsewhere]);
  await openAddress("/applications");
  fireEvent.click(await screen.findByRole("checkbox", { name: selectRow("Acme") }));
  fireEvent.click(screen.getByRole("checkbox", { name: selectRow("Bootcamp") }));
  const bar = screen.getByRole("toolbar", { name: copy.lists.bulk.selected(2) });

  fireEvent.click(within(bar).getByRole("button", { name: copy.lists.bulk.moveToStage }));
  await screen.findByRole("option", { name: "Wishlist" });
  expect(screen.queryByRole("option", { name: copy.common.none })).toBeNull();
  expect(screen.queryByRole("option", { name: copy.optionLists.picker.editList })).toBeNull();
  fireEvent.click(screen.getByRole("option", { name: "Rejected" }));

  const rejected = stages[3] as Option;
  await waitFor(() =>
    expect(api.writes).toEqual([{ method: "PATCH", url: "/api/entities/applications", body: { ids: [backend.id, elsewhere.id], values: { stage: rejected.id } } }]),
  );
  expect(api.stageHistory[backend.id]?.[0]?.stageId).toBe(rejected.id);
  expect(api.stageHistory[elsewhere.id]?.[0]?.stageId).toBe(rejected.id);
  const undo = await screen.findByRole("button", { name: copy.common.undo });
  expect(undo.closest("li")?.textContent).toMatch(new RegExp(escapeRegExp(count(2, copy.terms.application.sentence))));
});

test("Set field on Applications offers the other single choices but not Stage, which has its own action", async () => {
  setup([backend, elsewhere]);
  await openAddress("/applications");
  fireEvent.click(await screen.findByRole("checkbox", { name: selectRow("Acme") }));

  fireEvent.click(within(screen.getByRole("toolbar", { name: copy.lists.bulk.selected(1) })).getByRole("button", { name: copy.lists.bulk.setField }));

  await screen.findByRole("option", { name: copy.starter.fields.location });
  expect(screen.queryByRole("option", { name: copy.terms.stage.title.one })).toBeNull();
});
