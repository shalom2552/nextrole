import { applicationType, contactApplicationsLink, contactType, copy, count, dayMs, emptyEntityValues, type LinkOf, type Option } from "@nextrole/shared";
import { focusManager } from "@tanstack/react-query";
import { act, cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { testId, testPalette } from "../option-lists/fake-api";
import {
  acme,
  api,
  backend,
  backendRole,
  bands,
  bootcamp,
  box,
  dataRole,
  elsewhere,
  escapeRegExp,
  hold,
  json,
  nameLabel,
  newApplicationLabel,
  openAddress,
  openMoreMenu,
  organization,
  organizationPicker,
  rejected,
  resetPage,
  salary,
  setupApplications,
  typeInto,
  wishlist,
} from "./entity-pages-fixtures";
import { testRecord } from "./fake-api";

beforeEach(() => setupApplications());

const desktopWidth = window.innerWidth;

afterEach(() => {
  window.innerWidth = desktopWidth;
  resetPage();
});

const selectRow = (name: string) => new RegExp(`^${escapeRegExp(copy.common.components.selectRow(name))}`);

test("the list names each Application by its Organization, with its role, Stage and salary", async () => {
  await openAddress("/applications");

  await waitFor(() => expect(screen.getAllByRole("row").length).toBeGreaterThan(1));
  const rows = screen.getAllByRole("row");
  const headers = within(rows[0] as HTMLElement)
    .getAllByRole("columnheader")
    .map((cell) => cell.textContent);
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
  const held = hold();
  const served = globalThis.fetch;
  const titles: string[] = [];
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    if (url === "/api/option-lists/roles") await held.promise;
    return served(url, init);
  });
  const watch = new MutationObserver(() => titles.push(document.title));
  watch.observe(document.head, { subtree: true, childList: true, characterData: true });
  await openAddress(`/applications/${backend.id}`);
  await waitFor(() => expect(api.fetch).toHaveBeenCalledWith(`/api/entities/applications/${backend.id}`, expect.anything()));

  expect(screen.queryByRole("heading", { level: 1, name: "Acme" })).toBeNull();
  act(() => held.release());
  await waitFor(() => expect(document.title).toMatch(/^Acme · Backend Engineer - /));
  watch.disconnect();
  expect(titles.filter((title) => /^Acme -/.test(title))).toEqual([]);
});

test("Stage is the header's first fact, then Role, then Waiting, and Stage is not in Details", async () => {
  setupApplications([backend], { records: { interactions: [] } });
  await openAddress(`/applications/${backend.id}`);
  await screen.findByRole("heading", { level: 1, name: "Acme" });

  const stagePicker = await screen.findByRole("combobox", { name: copy.terms.stage.title.one });
  await waitFor(() => expect(stagePicker.textContent).toBe("Applied"));
  const role = screen.getByRole("combobox", { name: copy.terms.role.title.one });
  expect(stagePicker.compareDocumentPosition(role) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  const facts = document.querySelector("[data-slot=record-facts]") as HTMLElement;
  const waiting = await waitFor(() => {
    const mark = facts.querySelector("[data-slot=value-mark]");
    if (!mark) throw new Error("No Waiting mark yet.");
    return mark;
  });
  expect(role.compareDocumentPosition(waiting) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(within(screen.getByRole("region", { name: copy.records.page.detailsTitle })).queryByText(copy.terms.stage.title.one)).toBeNull();
});

test("the Organization picker offers every Organization and no None, as it is required, and picking one saves it and renames the page", async () => {
  await openAddress(`/applications/${backend.id}`);
  await screen.findByRole("heading", { level: 1, name: "Acme" });

  fireEvent.click(organizationPicker());
  const other = await screen.findByRole("option", { name: /Bootcamp/ });
  expect(screen.queryByRole("option", { name: copy.common.none })).toBeNull();
  fireEvent.click(other);

  await waitFor(() => expect(api.writes).toEqual([{ method: "PATCH", url: `/api/entities/applications/${backend.id}`, body: { organization: bootcamp.id } }]));
  expect(await screen.findByRole("heading", { level: 1, name: "Bootcamp" })).toBeDefined();
});

test("the Organization picker reaches past its first page of Organizations with Show more", async () => {
  const many = Array.from({ length: 25 }, (_, index) => organization(100 + index, `Org ${String(index).padStart(2, "0")}`));
  setupApplications([backend], { organizations: [organization(1, "Acme"), ...many] });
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
  fireEvent.click(await screen.findByRole("option", { name: new RegExp(`^${salary.label}`) }));

  const box = await screen.findByRole("textbox", { name: copy.lists.filter.ops.lt });
  const hint = document.getElementById(box.getAttribute("aria-describedby") ?? "");
  expect(hint?.textContent).toBe(copy.lists.filter.salaryHint);
});

test("an Organization's page lists its own Applications with role and Stage, and New application opens the New page on it", async () => {
  setupApplications([backend, elsewhere]);
  await openAddress(`/organizations/${acme.id}`);

  const section = await screen.findByRole("region", { name: copy.terms.application.title.many });
  const row = await within(section).findByRole("link", { name: /Backend Engineer/ });
  expect(row.getAttribute("href")).toBe(`/applications/${backend.id}`);
  expect((await within(row).findAllByText("Applied")).length).toBeGreaterThan(0);
  expect(within(section).queryByText("Data Engineer")).toBeNull();
  expect(within(section).queryByRole("link", { name: copy.records.links.add(copy.terms.application) })).toBeNull();
  expect(within(section).queryByText(copy.records.page.noRole)).toBeNull();

  fireEvent.click(screen.getByRole("link", { name: newApplicationLabel }));
  await screen.findByRole("heading", { level: 1, name: newApplicationLabel });
  await waitFor(() => expect(organizationPicker().textContent).toBe("Acme"));
});

test("a record's more menu sits on its name's line, not in the page bar, on a phone too", async () => {
  window.innerWidth = 360;
  await openAddress(`/organizations/${acme.id}`);

  const bar = (await screen.findByRole("heading", { level: 1, name: "Acme" })).closest("header") as HTMLElement;
  expect(within(bar).queryByRole("button", { name: copy.common.moreActions })).toBeNull();
  const nameLine = document.querySelector("[data-slot=record-name]")?.parentElement as HTMLElement;
  fireEvent.click(within(nameLine).getByRole("button", { name: copy.common.moreActions }));
  expect(within(await screen.findByRole("menu")).getByRole("menuitem", { name: copy.records.delete.action(copy.terms.organization) })).toBeDefined();
});

test("an Organization's Application with no role says so, rather than repeating the Organization's name", async () => {
  const wish = testRecord(6, { ...emptyEntityValues(applicationType), organization: acme.id, stage: wishlist.id });
  setupApplications([backend, wish]);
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

test("an Organization's page reads only its own Applications, in their order, and reads them again after a write", async () => {
  const second = testRecord(7, { ...emptyEntityValues(applicationType), organization: acme.id, role: dataRole.id, stage: wishlist.id });
  setupApplications([backend, elsewhere, second]);
  await openAddress(`/organizations/${acme.id}`);

  const section = await screen.findByRole("region", { name: copy.terms.application.title.many });
  await waitFor(() =>
    expect(
      within(section)
        .getAllByRole("link")
        .map((link) => link.getAttribute("href")),
    ).toEqual([`/applications/${backend.id}`, `/applications/${second.id}`]),
  );
  const own = `/api/entities/organizations/${acme.id}/applications`;
  const reads = () => api.fetch.mock.calls.map(([url]) => url);
  expect(reads()).not.toContain("/api/entities/applications");
  const before = reads().filter((url) => url === own).length;

  api.records.applications = api.records.applications?.filter((record) => record.id !== second.id) ?? [];
  typeInto(nameLabel, "Acme Corp");
  fireEvent.keyDown(box(nameLabel), { key: "Enter" });

  await waitFor(() => expect(within(section).getAllByRole("link")).toHaveLength(1));
  expect(reads().filter((url) => url === own).length).toBeGreaterThan(before);
  expect(reads()).not.toContain("/api/entities/applications");
});

const acmeApplications = (n: number) =>
  Array.from({ length: n }, (_, at) => testRecord(100 + at, { ...emptyEntityValues(applicationType), organization: acme.id, role: dataRole.id, stage: wishlist.id }));

test("an Organization with more than 10 Applications shows the first 10 and Show All with the count, which shows the rest in order and focuses the first new one", async () => {
  const many = acmeApplications(12);
  setupApplications(many);
  await openAddress(`/organizations/${acme.id}`);

  const section = await screen.findByRole("region", { name: copy.terms.application.title.many });
  const hrefs = () =>
    within(section)
      .getAllByRole("link")
      .map((link) => link.getAttribute("href"));
  await waitFor(() => expect(hrefs()).toEqual(many.slice(0, 10).map((record) => `/applications/${record.id}`)));
  expect(within(section).getByText("12")).toBeDefined();

  fireEvent.click(within(section).getByRole("button", { name: copy.records.applications.showAll(12) }));

  expect(hrefs()).toEqual(many.map((record) => `/applications/${record.id}`));
  expect(within(section).queryByRole("button", { name: copy.records.applications.showAll(12) })).toBeNull();
  expect(document.activeElement?.getAttribute("href")).toBe(`/applications/${many[10]?.id}`);
});

test("an Organization with 10 Applications shows them all and no Show All", async () => {
  setupApplications(acmeApplications(10));
  await openAddress(`/organizations/${acme.id}`);

  const section = await screen.findByRole("region", { name: copy.terms.application.title.many });
  await waitFor(() => expect(within(section).getAllByRole("link")).toHaveLength(10));
  expect(within(section).queryByRole("button")).toBeNull();
});

test("an Organization with no Applications says so", async () => {
  setupApplications([backend]);
  await openAddress(`/organizations/${bootcamp.id}`);

  const section = await screen.findByRole("region", { name: copy.terms.application.title.many });
  expect(await within(section).findByText(copy.common.components.record.empty(applicationType.labels))).toBeDefined();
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

test("the Stage menu groups Stages under their categories in order, the current one checked and active, and offers no None as Stage is required", async () => {
  await openAddress(`/applications/${backend.id}`);
  await screen.findByRole("heading", { level: 1, name: "Acme" });

  fireEvent.click(screen.getByRole("combobox", { name: copy.terms.stage.title.one }));

  await screen.findByRole("option", { name: "Wishlist" });
  const groups = within(screen.getByRole("listbox"))
    .getAllByRole("group")
    .map((group) => [
      group.getAttribute("aria-labelledby") && document.getElementById(group.getAttribute("aria-labelledby") as string)?.textContent,
      within(group)
        .getAllByRole("option")
        .map((option) => option.textContent),
    ]);
  expect(groups).toEqual([
    [copy.optionLists.fixed.stageCategories.open, ["Wishlist", "Saved"]],
    [copy.optionLists.fixed.stageCategories.active, ["Applied"]],
    [copy.optionLists.fixed.stageCategories.won, ["Accepted"]],
    [copy.optionLists.fixed.stageCategories.lost, ["Rejected"]],
  ]);
  const checked = screen.getAllByRole("option").filter((option) => option.getAttribute("aria-checked") === "true");
  expect(checked.map((option) => option.textContent)).toEqual(["Applied"]);
  expect(screen.getByRole("listbox").querySelector("[data-selected=true]")?.textContent).toBe("Applied");
  expect(screen.queryByRole("option", { name: copy.common.none })).toBeNull();
});

const phoneRowSides = async (name: string) => {
  const row = (await screen.findByRole("link", { name })).closest("li") as HTMLElement;
  return [...row.children].filter((part) => !part.matches("[data-select]") && !part.querySelector("[data-select]")) as HTMLElement[];
};

test("on a phone a row shows the role and its state under the Organization, and only the Stage on the right", async () => {
  window.innerWidth = 360;
  await openAddress("/applications");

  const [left, right] = await phoneRowSides("Acme");
  expect(left?.textContent).toBe(`AcmeBackend Engineer${copy.optionLists.fixed.waitingStates.quiet}`);
  await waitFor(() => expect(right?.textContent).toBe("Applied"));
});

test("on a phone a row shows Follow-Up Due after its role, and nothing for a Follow-Up still ahead or a closed one", async () => {
  window.innerWidth = 360;
  const due = { at: new Date(Date.now() - 1000).toISOString(), timed: true, note: null };
  const ahead = { at: new Date(Date.now() + 3 * dayMs).toISOString(), timed: false, note: null };
  const closed = testRecord(7, { ...emptyEntityValues(applicationType), organization: bootcamp.id, role: dataRole.id, stage: rejected.id, followUp: due });
  setupApplications([{ ...backend, values: { ...backend.values, followUp: due } }, { ...elsewhere, values: { ...elsewhere.values, followUp: ahead } }, closed], { records: { interactions: [] } });
  await openAddress("/applications");

  const states = copy.optionLists.fixed.waitingStates;
  await waitFor(async () => expect((await phoneRowSides("Acme"))[0]?.textContent).toBe(`AcmeBackend Engineer${states.followUpDue}`));
  const others = screen.getAllByRole("link", { name: "Bootcamp" }).map((link) => (link.closest("li") as HTMLElement).textContent);
  expect(others).toHaveLength(2);
  expect(others.filter((text) => text?.includes(states.followUpDue))).toEqual([]);
});

test("the list opens on Relevance: Follow-Up Due first, then open ones by newest activity, closed ones last", async () => {
  const due = { at: new Date(Date.now() - 1000).toISOString(), timed: true, note: null };
  const dueOne = { ...backend, updatedAt: "2026-10-01T09:00:00.000Z", values: { ...backend.values, followUp: due } };
  const lateWish = { ...elsewhere, id: testId(9), updatedAt: "2026-11-01T09:00:00.000Z" };
  const closed = { ...testRecord(7, { ...emptyEntityValues(applicationType), organization: bootcamp.id, role: dataRole.id, stage: rejected.id }), updatedAt: "2026-12-01T09:00:00.000Z" };
  setupApplications([closed, lateWish, dueOne, { ...elsewhere, updatedAt: "2026-11-12T09:00:00.000Z" }], { records: { interactions: [] } });
  await openAddress("/applications");

  await screen.findByRole("link", { name: "Acme" });
  const rows = screen.getAllByRole("row").slice(1);
  expect(rows.map((row) => within(row).getAllByRole("link")[0]?.getAttribute("href"))).toEqual([backend.id, elsewhere.id, lateWish.id, closed.id].map((id) => `/applications/${id}`));
});

test("the list groups and filters by Organization, offering the Organizations it links to and no No Organization", async () => {
  const another = testRecord(8, { ...emptyEntityValues(applicationType), organization: acme.id, role: dataRole.id, stage: wishlist.id });
  setupApplications([backend, elsewhere, another]);
  const fetch = vi.fn(globalThis.fetch);
  vi.stubGlobal("fetch", fetch);
  await openAddress(`/applications?group=${json("organization")}`);
  await waitFor(() => expect(bands()).toEqual(["Acme2", "Bootcamp1"]));

  fireEvent.click(screen.getByRole("button", { name: new RegExp(`^${copy.lists.filter.title}`) }));
  fireEvent.click(await screen.findByRole("option", { name: new RegExp(`^${copy.terms.organization.title.one}`) }));
  const choices = within(screen.getByRole("listbox", { name: copy.terms.organization.title.one })).getAllByRole("option");
  expect(choices.map((choice) => choice.textContent)).toEqual(["Acme", "Bootcamp"]);
  fireEvent.click(screen.getByRole("option", { name: "Bootcamp" }));
  await waitFor(() => expect(bands()).toEqual(["Bootcamp1"]));
  expect(JSON.parse(new URLSearchParams(window.location.search).get("filters") ?? "null")).toEqual([{ field: "organization", type: "options", ids: [bootcamp.id] }]);
  expect(fetch.mock.calls.map(([url]) => String(url)).filter((url) => url.startsWith("/api/entities/organizations/"))).toEqual([]);
});

test("a filter by an Organization no Application links to any more stays, names it, keeps it checked and shows no match; one since deleted is dropped", async () => {
  const initech = organization(5, "Initech");
  setupApplications([backend, elsewhere], { organizations: [acme, bootcamp, initech] });
  await openAddress(`/applications?filters=${json([{ field: "organization", type: "options", ids: [initech.id] }])}`);

  const chip = await screen.findByRole("button", { name: `${copy.terms.organization.title.one}: Initech` });
  expect(await screen.findByText(copy.lists.empty.noMatches)).toBeDefined();
  expect(screen.queryByRole("link", { name: "Acme" })).toBeNull();
  fireEvent.click(chip);
  expect((await screen.findByRole("option", { name: "Initech" })).getAttribute("aria-checked")).toBe("true");
  fireEvent.keyDown(document.activeElement as Element, { key: "Escape" });

  api.records.organizations = (api.records.organizations ?? []).filter((record) => record.id !== initech.id);
  focusManager.setFocused(false);
  act(() => focusManager.setFocused(true));
  expect(await screen.findByRole("link", { name: "Acme" })).toBeDefined();
  expect(screen.queryByRole("button", { name: `${copy.terms.organization.title.one}: Initech` })).toBeNull();
  cleanup();

  setupApplications([backend, elsewhere]);
  await openAddress(`/applications?filters=${json([{ field: "organization", type: "options", ids: [testId(98)] }])}`);
  await screen.findByRole("link", { name: "Bootcamp" });
  expect(screen.getByRole("link", { name: "Acme" })).toBeDefined();
  expect(screen.queryByRole("button", { name: new RegExp(`^${copy.terms.organization.title.one}:`) })).toBeNull();
});

function setupPeople(links: LinkOf[]) {
  setupApplications([backend, elsewhere], {
    more: { "hiring-roles": [recruiter] },
    records: { contacts: [lena] },
    link: contactApplicationsLink,
    links,
    roles: [{ id: recruiter.id, name: recruiter.name }],
  });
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

test("a Contact's page lists their Applications by Organization, with the role title and their role, beside their Organizations", async () => {
  setupPeople([lenaOnBackend]);
  await openAddress(`/contacts/${lena.id}`);

  const applications = await screen.findByRole("region", { name: copy.terms.application.title.many });
  const row = await within(applications).findByRole("link", { name: /Acme/ });
  await waitFor(() => expect(row.textContent).toMatch(/^Acme.*Backend Engineer.*Recruiter.*Applied$/));
  expect(row.getAttribute("href")).toBe(`/applications/${backend.id}`);
  expect(screen.getByRole("region", { name: copy.terms.organization.title.many })).toBeDefined();
});

test("a Contact's Application rows show their Stage from the link rows, so a failed Applications list does not hide it", async () => {
  setupPeople([lenaOnBackend]);
  const served = vi.mocked(fetch);
  vi.stubGlobal(
    "fetch",
    vi.fn((url: string, init?: RequestInit) => (url === "/api/entities/applications" ? Promise.resolve(Response.json({ message: "The server is busy." }, { status: 500 })) : served(url, init))),
  );
  await openAddress(`/contacts/${lena.id}`);

  const applications = await screen.findByRole("region", { name: copy.terms.application.title.many });
  const row = await within(applications).findByRole("link", { name: /Acme/ });
  await waitFor(() => expect(row.textContent).toMatch(/Applied$/));
  expect(within(applications).getByRole("button", { name: new RegExp(`${escapeRegExp(copy.records.links.edit(""))}.*Acme.*Backend Engineer`) })).toBeDefined();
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

test("Move to stage moves every picked Application in one write, each gets a Stage history entry, and the toast offers Undo", async () => {
  setupApplications([backend, elsewhere]);
  await openAddress("/applications");
  fireEvent.click(await screen.findByRole("checkbox", { name: selectRow("Acme") }));
  fireEvent.click(screen.getByRole("checkbox", { name: selectRow("Bootcamp") }));
  const bar = screen.getByRole("toolbar", { name: copy.lists.bulk.selected(2) });

  fireEvent.click(within(bar).getByRole("button", { name: copy.lists.bulk.moveToStage }));
  await screen.findByRole("option", { name: "Wishlist" });
  expect(screen.queryByRole("option", { name: copy.common.none })).toBeNull();
  expect(screen.queryByRole("option", { name: copy.optionLists.picker.editList })).toBeNull();
  fireEvent.click(screen.getByRole("option", { name: "Rejected" }));

  await waitFor(() => expect(api.writes).toEqual([{ method: "PATCH", url: "/api/entities/applications", body: { ids: [backend.id, elsewhere.id], values: { stage: rejected.id } } }]));
  expect(api.stageHistory[backend.id]?.[0]?.stageId).toBe(rejected.id);
  expect(api.stageHistory[elsewhere.id]?.[0]?.stageId).toBe(rejected.id);
  const undo = await screen.findByRole("button", { name: copy.common.undo });
  expect(undo.closest("li")?.textContent).toMatch(new RegExp(escapeRegExp(count(2, copy.terms.application.title))));
});

test("Set field on Applications offers the other single choices but not Stage, which has its own action", async () => {
  setupApplications([backend, elsewhere]);
  await openAddress("/applications");
  fireEvent.click(await screen.findByRole("checkbox", { name: selectRow("Acme") }));

  fireEvent.click(within(screen.getByRole("toolbar", { name: copy.lists.bulk.selected(1) })).getByRole("button", { name: copy.lists.bulk.setField }));

  await screen.findByRole("option", { name: copy.starter.fields.location });
  expect(screen.queryByRole("option", { name: copy.terms.stage.title.one })).toBeNull();
});
