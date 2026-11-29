import { applicationType, copy, count, hiringRolesList, locationsList, optionLists, organizationKindsList } from "@nextrole/shared";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { App } from "../App";
import { fakeCustomFieldsApi, testCustomField } from "../custom-fields/fake-api";
import { fakeOptionListsApi, testId, testPalette } from "./fake-api";

const option = (n: number, name: string, position: number) => ({ id: testId(n), name, position, color: testPalette[0]?.id as string, extras: {} });
const seniority = testId(700);
const recruiter = option(60, "Recruiter", 0);
const kindsRow = new RegExp(`^${organizationKindsList.title}`);
const locationsRow = new RegExp(`^${locationsList.title}`);
const hiringRow = new RegExp(`^${hiringRolesList.title}`);

let lists: ReturnType<typeof fakeOptionListsApi>;
let custom: ReturnType<typeof fakeCustomFieldsApi>;

beforeEach(() => {
  lists = fakeOptionListsApi(optionLists, {
    palette: structuredClone(testPalette),
    "organization-kinds": [option(20, "Employer", 0), option(21, "Course", 1)],
    locations: [option(30, "Berlin, Germany", 0), option(31, "Remote", 1), option(32, "Online", 2)],
    [seniority]: [option(50, "Junior", 0)],
    "hiring-roles": [recruiter, option(61, "Interviewer", 1)],
  }, { [recruiter.id]: { records: 0, links: 1, history: 0, profile: false } });
  lists.userLists.push({ id: seniority, title: "Seniority", colored: false });
  custom = fakeCustomFieldsApi(
    [testCustomField(0, { entityType: "organizations", label: "Work mode", kind: "list", list: "locations", several: false })],
    lists.fetch,
  );
  vi.stubGlobal("fetch", custom.fetch);
});

afterEach(() => {
  vi.unstubAllGlobals();
  window.history.replaceState(null, "", "/");
});

async function openLists(path = "/fields/lists") {
  window.history.replaceState(null, "", path);
  render(<App />);
  const section = await screen.findByRole("region", { name: copy.optionLists.index.title, hidden: true }, { timeout: 3000 });
  await within(section).findByRole("link", { name: /^Seniority/, hidden: true }, { timeout: 3000 });
  return section;
}

const rowNames = (section: HTMLElement) =>
  within(section)
    .getAllByRole("link")
    .map((link) => link.querySelector(".truncate")?.textContent);

test("the index has one card row per list but the Palette, A to Z, user lists too, each with its options", async () => {
  const section = await openLists();

  const expected = [...optionLists.filter((list) => !list.ownSection).map((list) => list.title), "Seniority"].toSorted((a, b) => a.localeCompare(b));
  expect(rowNames(section)).toEqual(expected);
  const kinds = within(section).getByRole("link", { name: kindsRow });
  expect(kinds.textContent).toMatch(new RegExp(`^${organizationKindsList.title}.*${count(2, copy.terms.option.sentence)}$`));
  expect(within(section).queryByRole("img", { name: copy.optionLists.sheet.builtInLabel })).toBeNull();
  for (const link of within(section).getAllByRole("link")) expect(link.parentElement?.getAttribute("data-slot")).toBe("card-row");
});

test("a list with Color on shows its first colors as dots named Color On, one link per row named by the list and described by its count, then Color On; with Color off, none", async () => {
  lists.settings.organizationKindsColor = true;
  const section = await openLists();
  const kinds = await within(section).findByRole("link", { name: organizationKindsList.title, description: new RegExp(`^${count(2, copy.terms.option.sentence)}`) });

  const mark = within(kinds).getByRole("img", { name: copy.optionLists.index.colorOn });
  const described = (kinds.getAttribute("aria-describedby") ?? "").split(" ").map((id) => document.getElementById(id));
  expect(described.at(-1)?.contains(mark)).toBe(true);
  const dots = [...mark.querySelectorAll<HTMLElement>("[data-slot=color-dot]")];
  expect(dots).toHaveLength(2);
  expect(dots.every((dot) => dot.style.cssText.includes(testPalette[0]?.color as string))).toBe(true);

  const locations = within(section).getByRole("link", { name: locationsList.title, description: count(3, copy.terms.option.sentence) });
  expect(within(locations).queryByRole("img", { name: copy.optionLists.index.colorOn })).toBeNull();
  expect(locations.querySelector("[data-slot=color-dot]")).toBeNull();
  for (const row of within(section).getAllByRole("listitem")) expect(within(row).queryAllByRole("link").length).toBeLessThanOrEqual(1);
});

test("search finds lists by name and by option name", async () => {
  const section = await openLists();
  const search = within(section).getByRole("textbox", { name: copy.lists.search.label });

  fireEvent.change(search, { target: { value: organizationKindsList.title.slice(0, 5).toLowerCase() } });
  expect(rowNames(section)).toEqual([organizationKindsList.title]);

  fireEvent.change(search, { target: { value: "berlin" } });
  expect(rowNames(section)).toEqual([locationsList.title]);

  fireEvent.change(search, { target: { value: "zzz" } });
  expect(within(section).queryAllByRole("link")).toEqual([]);
  expect(within(section).getByRole("button", { name: copy.optionLists.newList.title })).toBeDefined();
});

test("New list from a search that found nothing starts with the search as its name, and the search clears after", async () => {
  const section = await openLists();
  const search = within(section).getByRole("textbox", { name: copy.lists.search.label });
  fireEvent.change(search, { target: { value: "Offers " } });
  fireEvent.click(within(section).getByRole("button", { name: copy.optionLists.newList.title }));

  const dialog = await screen.findByRole("dialog", { name: copy.optionLists.newList.title });
  expect(within(dialog).getByRole("textbox", { name: copy.optionLists.name })).toHaveProperty("value", "Offers");
  fireEvent.click(within(dialog).getByRole("button", { name: copy.optionLists.newList.createButton }));

  expect(await screen.findByRole("dialog", { name: "Offers" })).toBeDefined();
  expect(search).toHaveProperty("value", "");
});

test("a built-in list opens in a sheet that says what it holds, marked with a lock, with no rename or delete, and its options editable", async () => {
  const section = await openLists();
  fireEvent.click(within(section).getByRole("link", { name: kindsRow }));

  const sheet = await screen.findByRole("dialog", { name: organizationKindsList.title });
  expect(window.location.pathname).toBe("/fields/lists/organization-kinds");
  expect(within(sheet).getByText(organizationKindsList.hint as string)).toBeDefined();
  expect(within(sheet).getByRole("img", { name: copy.optionLists.sheet.builtInLabel })).toBeDefined();
  expect(within(sheet).queryByRole("button", { name: copy.optionLists.sheet.deleteButton })).toBeNull();
  expect(within(sheet).queryByRole("textbox", { name: copy.optionLists.sheet.nameLabel })).toBeNull();
  const box = within(sheet).getAllByRole("textbox", { name: copy.optionLists.name })[0] as HTMLTextAreaElement;
  box.focus();
  fireEvent.change(box, { target: { value: "Company" } });
  fireEvent.keyDown(box, { key: "Enter" });
  await waitFor(() => expect(lists.saves).toHaveLength(1));
});

test("a list's address opens its sheet, whose Used by lists each field as a row that opens it, the Profile's too, and closing it replaces the entry with the index", async () => {
  await openLists("/fields/lists/locations");
  const sheet = await screen.findByRole("dialog", { name: locationsList.title });
  const usedBy = within(sheet).getByRole("region", { name: new RegExp(`^${copy.optionLists.sheet.usedByTitle}`) });
  expect(within(usedBy).getAllByRole("link").map((link) => link.getAttribute("href"))).toEqual([
    "/fields/organizations/location",
    `/fields/organizations/${testId(900)}`,
    "/settings/profile",
    "/settings/profile",
  ]);
  const [own, target] = within(usedBy).getAllByRole("link").slice(2) as [HTMLElement, HTMLElement];
  const { title, location, targetLocations } = copy.app.settings.profile;
  expect([within(own).getByText(location), within(own).getByText(title), within(target).getByText(targetLocations), within(target).getByText(title)]).toHaveLength(4);
  const before = window.history.length;

  fireEvent.keyDown(sheet, { key: "Escape" });

  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(window.location.pathname).toBe("/fields/lists");
  expect(window.history.length).toBe(before);
});

test("an address naming no list opens the index", async () => {
  await openLists("/fields/lists/nothing");

  expect(window.location.pathname).toBe("/fields/lists");
  expect(screen.queryByRole("dialog")).toBeNull();
});

test("Hiring roles opens from Lists in the shared editor, used by the people on Applications, and deleting a role counts the links that hold it, not records", async () => {
  const section = await openLists();
  fireEvent.click(within(section).getByRole("link", { name: hiringRow }));

  const sheet = await screen.findByRole("dialog", { name: hiringRolesList.title });
  expect(window.location.pathname).toBe("/fields/lists/hiring-roles");
  expect(within(sheet).getByRole("img", { name: copy.optionLists.sheet.builtInLabel })).toBeDefined();
  expect(within(sheet).getByRole("textbox", { name: copy.optionLists.options.addLabel(hiringRolesList.labels) })).toBeDefined();
  const usedBy = within(sheet).getByRole("region", { name: new RegExp(`^${copy.optionLists.sheet.usedByTitle}`) });
  expect(await within(usedBy).findByText(copy.records.links.roleLabel(copy.terms.hiringRole, applicationType.labels))).toBeDefined();
  expect(within(usedBy).getByText(copy.terms.contact.title.many)).toBeDefined();

  fireEvent.click(within(sheet).getByRole("button", { name: copy.common.components.rowDelete.label("Recruiter") }));
  const dialog = await screen.findByRole("alertdialog", { name: copy.optionLists.deleteOption.confirmTitle("Recruiter") });
  expect(dialog.textContent).toMatch(new RegExp(`\\b${count(1, copy.terms.link.sentence)}\\b`));
  expect(dialog.textContent).not.toMatch(new RegExp(copy.terms.record.sentence.one));
});

test("Used by says when the fields failed to load, rather than that no field uses the list", async () => {
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) =>
    url.startsWith("/api/custom-fields") ? Response.json({ message: copy.common.unexpectedError }, { status: 500 }) : custom.fetch(url, init),
  );
  await openLists("/fields/lists/locations");
  const sheet = await screen.findByRole("dialog", { name: locationsList.title });
  const usedBy = within(sheet).getByRole("region", { name: new RegExp(`^${copy.optionLists.sheet.usedByTitle}`) });

  expect(await within(usedBy).findByRole("alert")).toBeDefined();
  expect(within(usedBy).queryByText(copy.optionLists.sheet.unused)).toBeNull();
});

test("a user list renames by pressing its name and shows in the title", async () => {
  await openLists(`/fields/lists/${seniority}`);
  const sheet = await screen.findByRole("dialog", { name: "Seniority" });
  expect(within(sheet).queryByRole("img", { name: copy.optionLists.sheet.builtInLabel })).toBeNull();
  expect(within(sheet).getByText(copy.optionLists.sheet.description)).toBeDefined();

  const name = within(sheet).getByRole("textbox", { name: copy.optionLists.sheet.nameLabel }) as HTMLTextAreaElement;
  name.focus();
  fireEvent.change(name, { target: { value: "Pipeline" } });
  fireEvent.keyDown(name, { key: "Enter" });

  expect(await screen.findByRole("dialog", { name: "Pipeline" })).toBeDefined();
  expect(lists.userLists[0]?.title).toBe("Pipeline");
});

const writes = (method: string) => lists.fetch.mock.calls.filter(([, init]) => init?.method === method).map(([url, init]) => [url, JSON.parse(String(init?.body))]);
const swatch = (sheet: HTMLElement, name: string) => within(sheet).queryByRole("button", { name: copy.optionLists.colors.colorOf(name) });

test("a user list's sheet has a Color switch, off, that says what it does; on, every row shows its swatch at once, by one save of the list and none of its options; off again hides them", async () => {
  await openLists(`/fields/lists/${seniority}`);
  const sheet = await screen.findByRole("dialog", { name: "Seniority" });
  await within(sheet).findAllByRole("textbox", { name: copy.optionLists.name });
  const colorSwitch = within(sheet).getByRole("switch", { name: copy.terms.color.title.one });
  expect(colorSwitch.getAttribute("aria-checked")).toBe("false");
  expect(colorSwitch.getAttribute("aria-describedby")?.split(" ").map((id) => document.getElementById(id)?.textContent)).toContain(copy.optionLists.sheet.colorDescription);
  expect(swatch(sheet, "Junior")).toBeNull();

  fireEvent.click(colorSwitch);

  await waitFor(() => expect(swatch(sheet, "Junior")).not.toBeNull());
  expect(writes("PATCH")).toEqual([[`/api/option-lists/${seniority}`, { colored: true }]]);
  expect(writes("PUT")).toEqual([]);
  expect(lists.userLists[0]?.colored).toBe(true);

  fireEvent.click(within(sheet).getByRole("switch", { name: copy.terms.color.title.one }));
  await waitFor(() => expect(swatch(sheet, "Junior")).toBeNull());
  expect(lists.userLists[0]?.colored).toBe(false);
});

test("a built-in list's sheet has a Color switch that saves its own setting, and its rows take a swatch after the drag handle", async () => {
  await openLists("/fields/lists/organization-kinds");
  const sheet = await screen.findByRole("dialog", { name: organizationKindsList.title });
  await within(sheet).findAllByRole("textbox", { name: copy.optionLists.name });

  fireEvent.click(within(sheet).getByRole("switch", { name: copy.terms.color.title.one }));

  const employer = await within(sheet).findByRole("button", { name: copy.optionLists.colors.colorOf("Employer") });
  expect(writes("PATCH")).toEqual([["/api/settings", { organizationKindsColor: true }]]);
  expect(writes("PUT")).toEqual([]);
  const row = employer.closest("li") as HTMLElement;
  const handle = within(row).getByRole("button", { name: copy.common.components.sortable.move("Employer") });
  expect(handle.compareDocumentPosition(employer) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(employer.compareDocumentPosition(within(row).getByRole("textbox", { name: copy.optionLists.name })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
});

test("the Options heading folds its rows away and back, keeps saying how many there are, and takes the focus from inside", async () => {
  await openLists("/fields/lists/locations");
  const sheet = await screen.findByRole("dialog", { name: locationsList.title });
  const boxes = await within(sheet).findAllByRole("textbox", { name: copy.optionLists.name });
  const fold = within(sheet).getByRole("button", { name: new RegExp(`^${copy.optionLists.options.title}`) });
  expect(fold.getAttribute("aria-expanded")).toBe("true");
  expect(fold.closest("h3")).not.toBeNull();

  boxes[0]?.focus();
  fireEvent.click(fold);

  expect(fold.getAttribute("aria-expanded")).toBe("false");
  expect(within(sheet).queryAllByRole("textbox", { name: copy.optionLists.name })).toEqual([]);
  expect(document.activeElement).toBe(fold);
  expect(fold.textContent).toContain("3");

  fireEvent.click(fold);
  const box = (await within(sheet).findAllByRole("textbox", { name: copy.optionLists.name }))[0] as HTMLTextAreaElement;
  box.focus();
  fireEvent.change(box, { target: { value: "Lisbon, Portugal" } });
  fireEvent.keyDown(box, { key: "Enter" });
  await waitFor(() => expect(lists.saves).toHaveLength(1));
});

test("a user list a field uses refuses to delete with the api's message; once unused, deleting closes the sheet and removes the row", async () => {
  const section = await openLists(`/fields/lists/${seniority}`);
  const sheet = await screen.findByRole("dialog", { name: "Seniority" });
  expect(within(within(sheet).getByRole("region", { name: new RegExp(`^${copy.optionLists.sheet.usedByTitle}`) })).queryAllByRole("link")).toEqual([]);
  lists.refuseDelete = copy.server.optionLists.listInUseError("Seniority", [copy.server.optionLists.fieldOfType("Level", copy.terms.organization)]);

  fireEvent.click(within(sheet).getByRole("button", { name: copy.optionLists.sheet.deleteButton }));

  expect((await within(sheet).findByRole("alert")).textContent).toBe(`${copy.optionLists.sheet.deleteError} ${lists.refuseDelete}`);
  expect(screen.getByRole("dialog", { name: "Seniority" })).toBeDefined();

  lists.refuseDelete = null;
  const optionReads = () => lists.fetch.mock.calls.filter(([url, init]) => url === `/api/option-lists/${seniority}` && init?.method === "GET").length;
  const readsBefore = optionReads();
  fireEvent.click(within(sheet).getByRole("button", { name: copy.optionLists.sheet.deleteButton }));

  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  await waitFor(() => expect(within(section).queryByRole("link", { name: /^Seniority/ })).toBeNull());
  expect(window.location.pathname).toBe("/fields/lists");
  expect(optionReads()).toBe(readsBefore);
});

test("New list asks for a name only, refuses one a built-in list has, then opens the new list's sheet", async () => {
  await openLists();
  fireEvent.click(screen.getByRole("button", { name: copy.optionLists.newList.title }));

  const dialog = await screen.findByRole("dialog", { name: copy.optionLists.newList.title });
  expect(within(dialog).getAllByRole("textbox")).toHaveLength(1);
  expect(within(dialog).getByText(copy.optionLists.newList.description)).toBeDefined();
  const name = within(dialog).getByRole("textbox", { name: copy.optionLists.name });
  fireEvent.change(name, { target: { value: locationsList.title.toLowerCase() } });
  fireEvent.click(within(dialog).getByRole("button", { name: copy.optionLists.newList.createButton }));
  expect(await within(dialog).findByRole("alert")).toBeDefined();
  expect(lists.userLists).toHaveLength(1);

  fireEvent.change(name, { target: { value: "Offers" } });
  fireEvent.click(within(dialog).getByRole("button", { name: copy.optionLists.newList.createButton }));

  expect(await screen.findByRole("dialog", { name: "Offers" })).toBeDefined();
  await waitFor(() => expect(window.location.pathname).toBe(`/fields/lists/${lists.userLists.at(-1)?.id}`));
});

test("closing a sheet opened from the index steps back to the same page, its search kept, and Back with a sheet open closes it", async () => {
  const section = await openLists();
  const search = locationsList.title.slice(0, 3).toLowerCase();
  fireEvent.change(within(section).getByRole("textbox", { name: copy.lists.search.label }), { target: { value: search } });
  fireEvent.click(within(section).getByRole("link", { name: locationsRow }));
  const sheet = await screen.findByRole("dialog", { name: locationsList.title });
  const opened = window.history.length;

  fireEvent.keyDown(sheet, { key: "Escape" });
  await waitFor(() => expect(window.location.pathname).toBe("/fields/lists"));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(window.history.length).toBe(opened);
  expect(screen.getByRole("region", { name: copy.optionLists.index.title })).toBe(section);
  expect(within(section).getByRole("textbox", { name: copy.lists.search.label })).toHaveProperty("value", search);

  fireEvent.click(within(section).getByRole("link", { name: locationsRow }));
  await screen.findByRole("dialog", { name: locationsList.title });
  window.history.back();
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(window.location.pathname).toBe("/fields/lists");
});

test("from xl wide a list docks beside the index; another row swaps it, and Close steps back to the index", async () => {
  const width = window.innerWidth;
  window.innerWidth = 1440;
  try {
    const section = await openLists();
    fireEvent.click(within(section).getByRole("link", { name: locationsRow }));

    const panel = await screen.findByRole("region", { name: locationsList.title });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(within(section).getByRole("link", { name: locationsRow }).getAttribute("aria-current")).toBe("page");

    fireEvent.click(within(section).getByRole("link", { name: kindsRow }));
    expect(await screen.findByRole("region", { name: organizationKindsList.title })).toBeDefined();
    expect(panel.isConnected).toBe(false);

    fireEvent.click(screen.getByRole("button", { name: copy.common.close }));
    await waitFor(() => expect(window.location.pathname).toBe("/fields/lists"));
    expect(screen.queryByRole("region", { name: organizationKindsList.title })).toBeNull();
  } finally {
    window.innerWidth = width;
  }
});

test("from xl wide Escape in a docked list's field with text clears the field and leaves the list open; Escape on the index then closes it, as it would a modal", async () => {
  const width = window.innerWidth;
  window.innerWidth = 1440;
  try {
    const section = await openLists();
    const row = within(section).getByRole("link", { name: locationsRow });
    fireEvent.click(row);
    const panel = await screen.findByRole("region", { name: locationsList.title });
    const add = within(panel).getByRole("textbox", { name: copy.optionLists.options.addLabel(locationsList.labels) });
    fireEvent.change(add, { target: { value: "Eilat" } });

    fireEvent.keyDown(add, { key: "Escape" });

    expect(add).toHaveProperty("value", "");
    expect(panel.isConnected).toBe(true);
    expect(window.location.pathname).not.toBe("/fields/lists");

    fireEvent.keyDown(row, { key: "Escape" });
    await waitFor(() => expect(window.location.pathname).toBe("/fields/lists"));
    expect(screen.queryByRole("region", { name: locationsList.title })).toBeNull();
  } finally {
    window.innerWidth = width;
  }
});

test("when the user's lists fail to load, the index says so, and a user list's address waits instead of being dropped", async () => {
  let fail = true;
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) =>
    fail && url === "/api/option-lists" && (init?.method ?? "GET") === "GET"
      ? Response.json({ message: copy.common.unexpectedError }, { status: 500 })
      : custom.fetch(url, init),
  );
  window.history.replaceState(null, "", `/fields/lists/${seniority}`);
  render(<App />);

  const alert = await screen.findByRole("alert");
  expect(window.location.pathname).toBe(`/fields/lists/${seniority}`);

  fail = false;
  fireEvent.click(within(alert).getByRole("button", { name: copy.common.retry }));
  expect(await screen.findByRole("dialog", { name: "Seniority" })).toBeDefined();
  expect(window.location.pathname).toBe(`/fields/lists/${seniority}`);
});

test("a list whose options fail to load shows one error for the index, with Retry, and no partial list", async () => {
  let fail = true;
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) =>
    fail && url === "/api/option-lists/locations" ? Response.json({ message: copy.common.unexpectedError }, { status: 500 }) : custom.fetch(url, init),
  );
  window.history.replaceState(null, "", "/fields/lists");
  render(<App />);
  const section = await screen.findByRole("region", { name: copy.optionLists.index.title });

  const alert = await within(section).findByRole("alert", undefined, { timeout: 3000 });
  expect(within(section).getAllByRole("alert")).toHaveLength(1);
  expect(within(section).queryAllByRole("link")).toHaveLength(0);

  fail = false;
  fireEvent.click(within(alert).getByRole("button", { name: copy.common.retry }));
  await waitFor(() => expect(within(section).getByRole("link", { name: locationsRow }).textContent).toMatch(new RegExp(`^${locationsList.title}.*${count(3, copy.terms.option.sentence)}$`)));
  expect(within(section).queryByRole("alert")).toBeNull();
});

test("Back with an option name still being typed saves it, then closes the sheet", async () => {
  const section = await openLists();
  fireEvent.click(within(section).getByRole("link", { name: locationsRow }));
  const sheet = await screen.findByRole("dialog", { name: locationsList.title });
  const box = within(sheet).getAllByRole("textbox", { name: copy.optionLists.name })[0] as HTMLTextAreaElement;
  box.focus();
  fireEvent.change(box, { target: { value: "Munich, Germany" } });

  window.history.back();

  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(window.location.pathname).toBe("/fields/lists");
  expect(lists.lists.locations?.map((option) => option.name)).toContain("Munich, Germany");
});

test("Back with a list name still being typed saves the rename", async () => {
  const section = await openLists();
  fireEvent.click(within(section).getByRole("link", { name: /^Seniority/ }));
  const sheet = await screen.findByRole("dialog", { name: "Seniority" });
  const name = within(sheet).getByRole("textbox", { name: copy.optionLists.sheet.nameLabel }) as HTMLTextAreaElement;
  name.focus();
  fireEvent.change(name, { target: { value: "Pipeline" } });

  window.history.back();

  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(lists.userLists[0]?.title).toBe("Pipeline");
});

test("on a phone folding Options keeps the list sheet's height, so the heading stays under the finger", async () => {
  const desktopWidth = window.innerWidth;
  const callbacks: ((entries: ResizeObserverEntry[]) => void)[] = [];
  const Observer = window.ResizeObserver;
  window.ResizeObserver = class {
    constructor(callback: (entries: ResizeObserverEntry[]) => void) {
      callbacks.push(callback);
    }
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
  window.innerWidth = 500;
  try {
    await openLists("/fields/lists/locations");
    const sheet = await screen.findByRole("dialog", { name: locationsList.title });
    await within(sheet).findAllByRole("textbox", { name: copy.optionLists.name });
    let height = 600;
    Object.defineProperty(sheet, "offsetHeight", { configurable: true, get: () => height });
    const resized = () => {
      for (const callback of callbacks) callback([]);
    };
    resized();

    fireEvent.click(within(sheet).getByRole("button", { name: new RegExp(`^${copy.optionLists.options.title}`) }));
    height = 320;
    resized();

    expect(sheet.style.getPropertyValue("--held-height")).toBe("600px");
  } finally {
    window.ResizeObserver = Observer;
    window.innerWidth = desktopWidth;
  }
});
