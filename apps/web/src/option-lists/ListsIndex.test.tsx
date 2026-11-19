import { optionLists, organizationKindsList } from "@nextrole/shared";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { App } from "../App";
import { fakeCustomFieldsApi, testCustomField } from "../custom-fields/fake-api";
import { fakeOptionListsApi, testId, testPalette } from "./fake-api";

const option = (n: number, name: string, position: number) => ({ id: testId(n), name, position, color: testPalette[0]?.id as string, extras: {} });
const seniority = testId(700);

let lists: ReturnType<typeof fakeOptionListsApi>;
let custom: ReturnType<typeof fakeCustomFieldsApi>;

beforeEach(() => {
  lists = fakeOptionListsApi(optionLists, {
    palette: structuredClone(testPalette),
    "organization-kinds": [option(20, "Employer", 0), option(21, "Course", 1)],
    locations: [option(30, "Berlin, Germany", 0), option(31, "Remote", 1), option(32, "Online", 2)],
    [seniority]: [option(50, "Junior", 0)],
  });
  lists.userLists.push({ id: seniority, title: "Seniority" });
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
  // An open sheet hides the page from the accessibility tree.
  const section = await screen.findByRole("region", { name: "Lists", hidden: true }, { timeout: 3000 });
  await within(section).findByRole("link", { name: /^Seniority/, hidden: true }, { timeout: 3000 });
  return section;
}

const rowNames = (section: HTMLElement) =>
  within(section)
    .getAllByRole("link")
    .map((link) => link.querySelector(".truncate")?.textContent);

test("the index has one row per list but the Palette, A to Z, user lists too, each with its options", async () => {
  const section = await openLists();

  const expected = [...optionLists.filter((list) => !list.ownSection).map((list) => list.title), "Seniority"].toSorted((a, b) => a.localeCompare(b));
  expect(rowNames(section)).toEqual(expected);
  const kinds = within(section).getByRole("link", { name: /^Organization kinds/ });
  expect(kinds.textContent).toBe("Organization kinds2 options");
  expect(within(section).queryByRole("img", { name: "Built-in list" })).toBeNull();
});

test("each row is a card row, so its focus outline is drawn inside the card's clipped edge", async () => {
  const section = await openLists();

  for (const link of within(section).getAllByRole("link")) expect(link.parentElement?.getAttribute("data-slot")).toBe("card-row");
});

test("a built-in list's sheet says what the list holds, under its title", async () => {
  const section = await openLists();
  fireEvent.click(within(section).getByRole("link", { name: /^Organization kinds/ }));

  const sheet = await screen.findByRole("dialog", { name: "Organization kinds" });
  expect(within(sheet).getByText(organizationKindsList.hint as string)).toBeDefined();
});

test("search finds lists by name and by option name", async () => {
  const section = await openLists();
  const search = within(section).getByRole("textbox", { name: "Search" });

  fireEvent.change(search, { target: { value: "organ" } });
  expect(rowNames(section)).toEqual(["Organization kinds"]);

  fireEvent.change(search, { target: { value: "berlin" } });
  expect(rowNames(section)).toEqual(["Locations"]);

  fireEvent.change(search, { target: { value: "zzz" } });
  expect(within(section).queryAllByRole("link")).toEqual([]);
  expect(within(section).getByRole("button", { name: "New list" })).toBeDefined();
});

test("New list from a search that found nothing starts with the search as its name, and the search clears after", async () => {
  const section = await openLists();
  const search = within(section).getByRole("textbox", { name: "Search" });
  fireEvent.change(search, { target: { value: "Offers " } });
  fireEvent.click(within(section).getByRole("button", { name: "New list" }));

  const dialog = await screen.findByRole("dialog", { name: "New list" });
  expect(within(dialog).getByRole("textbox", { name: "Name" })).toHaveProperty("value", "Offers");
  fireEvent.click(within(dialog).getByRole("button", { name: "Create list" }));

  expect(await screen.findByRole("dialog", { name: "Offers" })).toBeDefined();
  expect(search).toHaveProperty("value", "");
});

test("a built-in list opens in a sheet marked with a lock, offers no rename or delete, and keeps its options editable", async () => {
  const section = await openLists();
  fireEvent.click(within(section).getByRole("link", { name: /^Organization kinds/ }));

  const sheet = await screen.findByRole("dialog", { name: "Organization kinds" });
  expect(window.location.pathname).toBe("/fields/lists/organization-kinds");
  expect(within(sheet).getByRole("img", { name: "Built-in list" })).toBeDefined();
  expect(within(sheet).queryByRole("button", { name: "Delete list" })).toBeNull();
  const box = within(sheet).getAllByRole("textbox", { name: "Name" })[0] as HTMLTextAreaElement;
  box.focus();
  fireEvent.change(box, { target: { value: "Company" } });
  fireEvent.keyDown(box, { key: "Enter" });
  await waitFor(() => expect(lists.saves).toHaveLength(1));
});

test("closing the sheet returns to the index, and the list's address opens it", async () => {
  await openLists("/fields/lists/locations");
  const sheet = await screen.findByRole("dialog", { name: "Locations" });

  fireEvent.keyDown(sheet, { key: "Escape" });

  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(window.location.pathname).toBe("/fields/lists");
});

test("an address naming no list opens the index", async () => {
  await openLists("/fields/lists/nothing");

  expect(window.location.pathname).toBe("/fields/lists");
  expect(screen.queryByRole("dialog")).toBeNull();
});

test("Used by lists each field as a row that opens it", async () => {
  await openLists("/fields/lists/locations");
  const sheet = await screen.findByRole("dialog", { name: "Locations" });
  const usedBy = within(sheet).getByRole("region", { name: /^Used by/ });

  expect(within(usedBy).getAllByRole("link").map((link) => link.getAttribute("href"))).toEqual([
    "/fields/organizations/location",
    `/fields/organizations/${testId(900)}`,
  ]);
});

test("Hiring roles opens from Lists in the shared editor, used by the people on Applications", async () => {
  const section = await openLists();
  fireEvent.click(within(section).getByRole("link", { name: /^Hiring roles/ }));

  const sheet = await screen.findByRole("dialog", { name: "Hiring roles" });
  expect(window.location.pathname).toBe("/fields/lists/hiring-roles");
  expect(within(sheet).getByRole("img", { name: "Built-in list" })).toBeDefined();
  expect(within(sheet).getByRole("textbox", { name: "Add option" })).toBeDefined();
  const usedBy = within(sheet).getByRole("region", { name: /^Used by/ });
  expect(await within(usedBy).findByText("Application role")).toBeDefined();
  expect(within(usedBy).getByText("Contacts")).toBeDefined();
});

test("deleting a Hiring role in use counts the links that hold it, not records", async () => {
  const recruiter = option(60, "Recruiter", 0);
  lists = fakeOptionListsApi(optionLists, { palette: structuredClone(testPalette), "hiring-roles": [recruiter, option(61, "Interviewer", 1)] }, { [recruiter.id]: { records: 0, links: 1 } }, true);
  lists.userLists.push({ id: seniority, title: "Seniority" });
  vi.stubGlobal("fetch", fakeCustomFieldsApi([], lists.fetch).fetch);
  await openLists("/fields/lists/hiring-roles");
  const sheet = await screen.findByRole("dialog", { name: "Hiring roles" });

  fireEvent.click(within(sheet).getByRole("button", { name: "Delete Recruiter" }));
  const dialog = await screen.findByRole("alertdialog", { name: "Delete “Recruiter”?" });
  expect(dialog.textContent).toMatch(/\b1 link\b/);
  expect(dialog.textContent).not.toMatch(/record/);
});

test("Used by says when the fields failed to load, rather than that no field uses the list", async () => {
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) =>
    url.startsWith("/api/custom-fields") ? Response.json({ message: "Something went wrong. Try again." }, { status: 500 }) : custom.fetch(url, init),
  );
  await openLists("/fields/lists/locations");
  const sheet = await screen.findByRole("dialog", { name: "Locations" });
  const usedBy = within(sheet).getByRole("region", { name: /^Used by/ });

  expect(await within(usedBy).findByRole("alert")).toBeDefined();
  expect(within(usedBy).queryByText("Not used by any field.")).toBeNull();
});

test("a user list renames by pressing its name and shows in the title", async () => {
  await openLists(`/fields/lists/${seniority}`);
  const sheet = await screen.findByRole("dialog", { name: "Seniority" });
  expect(within(sheet).queryByRole("img", { name: "Built-in list" })).toBeNull();

  const name = within(sheet).getByRole("textbox", { name: "List name" }) as HTMLTextAreaElement;
  name.focus();
  fireEvent.change(name, { target: { value: "Pipeline" } });
  fireEvent.keyDown(name, { key: "Enter" });

  expect(await screen.findByRole("dialog", { name: "Pipeline" })).toBeDefined();
  expect(lists.userLists[0]?.title).toBe("Pipeline");
});

test("deleting an unused user list closes the sheet and removes the row", async () => {
  const section = await openLists(`/fields/lists/${seniority}`);
  const sheet = await screen.findByRole("dialog", { name: "Seniority" });
  expect(within(within(sheet).getByRole("region", { name: /^Used by/ })).queryAllByRole("link")).toEqual([]);
  const optionReads = () => lists.fetch.mock.calls.filter(([url, init]) => url === `/api/option-lists/${seniority}` && init?.method === "GET").length;
  const readsBefore = optionReads();

  fireEvent.click(within(sheet).getByRole("button", { name: "Delete list" }));

  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  await waitFor(() => expect(within(section).queryByRole("link", { name: /^Seniority/ })).toBeNull());
  expect(window.location.pathname).toBe("/fields/lists");
  // A refetch of the deleted list 404s and retries, so the delete settled seconds later and closed whatever was open by then.
  expect(optionReads()).toBe(readsBefore);
});

test("a list a field uses refuses to delete and shows the api's message", async () => {
  await openLists(`/fields/lists/${seniority}`);
  const sheet = await screen.findByRole("dialog", { name: "Seniority" });
  lists.refuseDelete = "Couldn’t delete “Seniority”: used by Level (Organizations).";

  fireEvent.click(within(sheet).getByRole("button", { name: "Delete list" }));

  expect((await within(sheet).findByRole("alert")).textContent).toBe(lists.refuseDelete);
  expect(screen.getByRole("dialog", { name: "Seniority" })).toBeDefined();
});

test("New list asks for a name only, then opens the new list's sheet", async () => {
  await openLists();
  fireEvent.click(screen.getByRole("button", { name: "New list" }));

  const dialog = await screen.findByRole("dialog", { name: "New list" });
  expect(within(dialog).getAllByRole("textbox")).toHaveLength(1);
  fireEvent.change(within(dialog).getByRole("textbox", { name: "Name" }), { target: { value: "Offers" } });
  fireEvent.click(within(dialog).getByRole("button", { name: "Create list" }));

  expect(await screen.findByRole("dialog", { name: "Offers" })).toBeDefined();
  await waitFor(() => expect(window.location.pathname).toBe(`/fields/lists/${lists.userLists.at(-1)?.id}`));
});

test("New list refuses a name a built-in list has", async () => {
  await openLists();
  fireEvent.click(screen.getByRole("button", { name: "New list" }));

  const dialog = await screen.findByRole("dialog", { name: "New list" });
  fireEvent.change(within(dialog).getByRole("textbox", { name: "Name" }), { target: { value: "locations" } });
  fireEvent.click(within(dialog).getByRole("button", { name: "Create list" }));

  expect(await within(dialog).findByRole("alert")).toBeDefined();
  expect(lists.userLists).toHaveLength(1);
});

test("opening and closing a sheet keeps the page, so its search stays", async () => {
  const section = await openLists();
  fireEvent.change(within(section).getByRole("textbox", { name: "Search" }), { target: { value: "loc" } });
  fireEvent.click(within(section).getByRole("link", { name: /^Locations/ }));
  const sheet = await screen.findByRole("dialog", { name: "Locations" });

  fireEvent.keyDown(sheet, { key: "Escape" });

  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(screen.getByRole("region", { name: "Lists" })).toBe(section);
  expect(within(section).getByRole("textbox", { name: "Search" })).toHaveProperty("value", "loc");
});

test("Back after closing a sheet opened from the index leaves the index, and Back with a sheet open closes it", async () => {
  const section = await openLists();
  fireEvent.click(within(section).getByRole("link", { name: /^Locations/ }));
  const sheet = await screen.findByRole("dialog", { name: "Locations" });
  const opened = window.history.length;

  fireEvent.keyDown(sheet, { key: "Escape" });
  await waitFor(() => expect(window.location.pathname).toBe("/fields/lists"));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(window.history.length).toBe(opened);

  fireEvent.click(within(section).getByRole("link", { name: /^Locations/ }));
  await screen.findByRole("dialog", { name: "Locations" });
  window.history.back();
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(window.location.pathname).toBe("/fields/lists");
});

test("closing a sheet opened by address replaces the entry instead of stepping back", async () => {
  await openLists("/fields/lists/locations");
  const sheet = await screen.findByRole("dialog", { name: "Locations" });
  const before = window.history.length;

  fireEvent.keyDown(sheet, { key: "Escape" });

  await waitFor(() => expect(window.location.pathname).toBe("/fields/lists"));
  expect(window.history.length).toBe(before);
});

test("from xl wide a list docks beside the index; another row swaps it, and Close steps back to the index", async () => {
  const width = window.innerWidth;
  window.innerWidth = 1440;
  try {
    const section = await openLists();
    fireEvent.click(within(section).getByRole("link", { name: /^Locations/ }));

    const panel = await screen.findByRole("region", { name: "Locations" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(within(section).getByRole("link", { name: /^Locations/ }).getAttribute("aria-current")).toBe("page");

    fireEvent.click(within(section).getByRole("link", { name: /^Organization kinds/ }));
    expect(await screen.findByRole("region", { name: "Organization kinds" })).toBeDefined();
    expect(panel.isConnected).toBe(false);

    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    await waitFor(() => expect(window.location.pathname).toBe("/fields/lists"));
    expect(screen.queryByRole("region", { name: "Organization kinds" })).toBeNull();
  } finally {
    window.innerWidth = width;
  }
});

test("from xl wide Escape on the index closes the docked list, as it would a modal", async () => {
  const width = window.innerWidth;
  window.innerWidth = 1440;
  try {
    const section = await openLists();
    const row = within(section).getByRole("link", { name: /^Locations/ });
    fireEvent.click(row);
    await screen.findByRole("region", { name: "Locations" });

    fireEvent.keyDown(row, { key: "Escape" });
    await waitFor(() => expect(window.location.pathname).toBe("/fields/lists"));
    expect(screen.queryByRole("region", { name: "Locations" })).toBeNull();
  } finally {
    window.innerWidth = width;
  }
});

test("from xl wide Escape in a docked list's field with text clears the field and leaves the list open", async () => {
  const width = window.innerWidth;
  window.innerWidth = 1440;
  try {
    const section = await openLists();
    fireEvent.click(within(section).getByRole("link", { name: /^Locations/ }));
    const panel = await screen.findByRole("region", { name: "Locations" });
    const add = within(panel).getByRole("textbox", { name: "Add option" });
    fireEvent.change(add, { target: { value: "Eilat" } });

    fireEvent.keyDown(add, { key: "Escape" });

    expect(add).toHaveProperty("value", "");
    expect(panel.isConnected).toBe(true);
    expect(window.location.pathname).not.toBe("/fields/lists");
  } finally {
    window.innerWidth = width;
  }
});

test("when the user's lists fail to load, the index says so, and a user list's address waits instead of being dropped", async () => {
  let fail = true;
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) =>
    fail && url === "/api/option-lists" && (init?.method ?? "GET") === "GET"
      ? Response.json({ message: "Something went wrong. Try again." }, { status: 500 })
      : custom.fetch(url, init),
  );
  window.history.replaceState(null, "", `/fields/lists/${seniority}`);
  render(<App />);

  const alert = await screen.findByRole("alert");
  expect(window.location.pathname).toBe(`/fields/lists/${seniority}`);

  fail = false;
  fireEvent.click(within(alert).getByRole("button", { name: "Retry" }));
  expect(await screen.findByRole("dialog", { name: "Seniority" })).toBeDefined();
  expect(window.location.pathname).toBe(`/fields/lists/${seniority}`);
});

test("a list whose options fail to load shows one error for the index, with Retry, and no partial list", async () => {
  let fail = true;
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) =>
    fail && url === "/api/option-lists/locations" ? Response.json({ message: "Something went wrong. Try again." }, { status: 500 }) : custom.fetch(url, init),
  );
  window.history.replaceState(null, "", "/fields/lists");
  render(<App />);
  const section = await screen.findByRole("region", { name: "Lists" });

  const alert = await within(section).findByRole("alert", undefined, { timeout: 3000 });
  expect(within(section).getAllByRole("alert")).toHaveLength(1);
  expect(within(section).queryAllByRole("link")).toHaveLength(0);

  fail = false;
  fireEvent.click(within(alert).getByRole("button", { name: "Retry" }));
  await waitFor(() => expect(within(section).getByRole("link", { name: /^Locations/ }).textContent).toBe("Locations3 options"));
  expect(within(section).queryByRole("alert")).toBeNull();
});

test("Back with an option name still being typed saves it, then closes the sheet", async () => {
  const section = await openLists();
  fireEvent.click(within(section).getByRole("link", { name: /^Locations/ }));
  const sheet = await screen.findByRole("dialog", { name: "Locations" });
  const box = within(sheet).getAllByRole("textbox", { name: "Name" })[0] as HTMLTextAreaElement;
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
  const name = within(sheet).getByRole("textbox", { name: "List name" }) as HTMLTextAreaElement;
  name.focus();
  fireEvent.change(name, { target: { value: "Pipeline" } });

  window.history.back();

  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(lists.userLists[0]?.title).toBe("Pipeline");
});
