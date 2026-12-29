import { changeToast, copy } from "@nextrole/shared";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import {
  api,
  box,
  haifa,
  historyIndex,
  linkedinPage,
  nameLabel,
  newOrganizationLabel,
  openAddress,
  openList,
  openNewPage,
  organizationsTitle,
  pickOption,
  resetPage,
  setup,
  typeInto,
  website,
} from "./entity-pages-fixtures";

beforeEach(() => setup());
afterEach(resetPage);

const save = () => fireEvent.click(screen.getByRole("button", { name: copy.common.save }));

function typeName(text: string) {
  typeInto(nameLabel, text);
  act(() => box(nameLabel).blur());
}

test("New organization opens a draft of the record's page; Save creates it and opens its page", async () => {
  await openNewPage();

  typeName("Globex");
  expect(screen.getByRole("textbox", { name: copy.terms.notes.title })).toBeDefined();
  expect(within(screen.getByRole("region", { name: copy.records.page.detailsTitle })).getByRole("textbox", { name: "Website" })).toBeDefined();
  await pickOption(copy.terms.location.title.one, "Haifa");
  typeInto("Website", "https://globex.com");
  act(() => box("Website").blur());
  expect(api.writes).toEqual([]);
  save();

  expect(await screen.findByRole("heading", { level: 1, name: "Globex" })).toBeDefined();
  expect(await screen.findByText(changeToast({ kind: "added", thing: copy.terms.organization }) as string)).toBeDefined();
  expect(screen.queryByRole("alertdialog")).toBeNull();
  expect(api.writes).toEqual([
    {
      method: "POST",
      url: "/api/entities/organizations",
      body: { name: "Globex", kind: null, location: haifa.id, notes: null, [website.id]: "https://globex.com", [linkedinPage.id]: null },
    },
  ]);
});

test("Enter in the draft's name saves the record as Save does, once", async () => {
  await openNewPage();
  typeInto(nameLabel, "Globex");

  fireEvent.keyDown(box(nameLabel), { key: "Enter" });

  expect(await screen.findByRole("heading", { level: 1, name: "Globex" })).toBeDefined();
  expect(api.writes.filter((write) => write.method === "POST")).toEqual([expect.objectContaining({ url: "/api/entities/organizations", body: expect.objectContaining({ name: "Globex" }) })]);
});

test("Enter in the draft's name with no name shows the error there and sends nothing", async () => {
  await openNewPage();

  fireEvent.keyDown(box(nameLabel), { key: "Enter" });

  expect(await screen.findByRole("alert")).toBeDefined();
  expect(api.writes).toEqual([]);
});

test("Save puts the record in the New page's place, so Back returns to the list", async () => {
  await openList();
  const list = historyIndex();
  fireEvent.click(screen.getByRole("link", { name: newOrganizationLabel }));
  await screen.findByRole("heading", { level: 1, name: newOrganizationLabel });
  typeName("Globex");
  save();
  await screen.findByRole("heading", { level: 1, name: "Globex" });
  expect(historyIndex()).toBe(list + 1);

  act(() => window.history.back());
  expect(await screen.findByRole("heading", { level: 1, name: organizationsTitle })).toBeDefined();
});

test("the New page ends with Cancel and Save, not in the page bar, whose breadcrumb links to the list", async () => {
  await openAddress("/organizations/new");
  await screen.findByRole("heading", { level: 1, name: newOrganizationLabel });

  const bar = screen.getByRole("heading", { level: 1 }).closest("header") as HTMLElement;
  expect(within(bar).queryByRole("button", { name: copy.common.save })).toBeNull();
  expect(within(bar).queryByRole("button", { name: copy.common.cancel })).toBeNull();
  const end = document.querySelector("[data-slot=record-form-end]") as HTMLElement;
  expect(
    within(end)
      .getAllByRole("button")
      .map((button) => button.textContent),
  ).toEqual([copy.common.cancel, copy.common.save]);
  expect(end.nextElementSibling).toBeNull();
  const breadcrumb = within(screen.getByRole("navigation", { name: copy.common.components.breadcrumb.label }));
  expect(breadcrumb.getByRole("link", { name: organizationsTitle }).getAttribute("href")).toBe("/organizations");
});

test("on a phone the New page's Save and Cancel sit in a bar at the window's bottom", async () => {
  const desktopWidth = window.innerWidth;
  window.innerWidth = 360;
  try {
    await openAddress("/organizations/new");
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
  typeName("Globex");

  save();
  save();

  expect(await screen.findByRole("heading", { level: 1, name: "Globex" })).toBeDefined();
  expect(api.writes.filter((write) => write.method === "POST")).toHaveLength(1);
});

test("the draft's name has focus and hints New organization, and Save without one shows the error there and sends nothing", async () => {
  await openNewPage();

  await waitFor(() => expect(document.activeElement).toBe(box(nameLabel)));
  expect(box(nameLabel).getAttribute("placeholder")).toBe(newOrganizationLabel);
  expect(box(nameLabel).getAttribute("name")).toBe("organizations-name");
  save();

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

  save();

  await waitFor(() => expect(document.activeElement).toBe(box("Website")));
  expect(box("Website").value).toBe("ftp://globex");
  expect(box(nameLabel).value).toBe("Globex");
  expect(api.writes).toEqual([]);
});

function refuseCreate(answer: () => Response) {
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => (init?.method === "POST" ? answer() : api.fetch(url, init)));
}

test("a create that fails keeps every typed value and Save can be pressed again", async () => {
  await openNewPage();
  refuseCreate(() => Response.json({ message: copy.server.busyError }, { status: 503 }));
  typeName("Globex");

  save();

  expect(await screen.findByText(`${copy.records.page.createError(copy.terms.organization)} ${copy.server.busyError}`)).toBeDefined();
  expect(screen.getByRole("heading", { level: 1, name: newOrganizationLabel })).toBeDefined();
  expect(box(nameLabel).value).toBe("Globex");
  await waitFor(() => expect(screen.getByRole("button", { name: copy.common.save })).toHaveProperty("disabled", false));
});

test("a create the api refuses field by field shows each reason at its field and focuses the first", async () => {
  await openNewPage();
  refuseCreate(() => Response.json({ message: "Name is taken.", errors: { name: "Name is taken." } }, { status: 400 }));
  typeName("Globex");

  save();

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

test("Cancel on the full form asks first when something was typed", async () => {
  await openNewPage();
  typeName("Globex");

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

test("a name in the address fills the draft's name, a number as text, and Save sends it", async () => {
  await openAddress("/organizations/new?name=42");

  await waitFor(() => expect(box(nameLabel)).toHaveProperty("value", "42"));
  save();

  await waitFor(() => expect(api.writes.at(-1)?.body).toMatchObject({ name: "42" }));
});

test("a day in the address starts a follow-up on that day, as a board's day column asks", async () => {
  await openAddress("/contacts/new?name=Ada&followUp=2024-02-03");

  await waitFor(() => expect(box(nameLabel)).toHaveProperty("value", "Ada"));
  save();

  await waitFor(() => expect(api.writes.at(-1)?.body).toMatchObject({ name: "Ada", followUp: { at: "2024-02-03T00:00:00.000Z", timed: false } }));
});
