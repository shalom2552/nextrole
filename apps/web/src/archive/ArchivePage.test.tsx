import { applicationType, bulkLimit, copy, shownTypes } from "@nextrole/shared";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { acme, api, backend, bootcamp, elsewhere, hold, openAddress, organization, resetPage, setupApplications } from "../entities/entity-pages-fixtures";

afterEach(resetPage);

const words = copy.records.archive;
const archivedAt = "2026-11-20T09:00:00.000Z";

test("Restore on a type tab takes the record out and offers Undo", async () => {
  setupApplications([backend], { organizations: [{ ...organization(1, "Acme"), archivedAt }, organization(2, "Bootcamp")] });
  await openAddress("/archive/organizations");

  fireEvent.click(await screen.findByRole("button", { name: words.restoreRow("Acme") }));

  await waitFor(() => expect(api.writes).toContainEqual({ method: "POST", url: `/api/entities/organizations/${acme.id}/restore`, body: undefined }));
  expect(await screen.findByRole("button", { name: copy.common.undo })).toBeDefined();
  expect(await screen.findByText(words.none(copy.terms.organization))).toBeDefined();
  expect(screen.queryByRole("link", { name: /Acme/ })).toBeNull();
});

const requested = () => api.fetch.mock.calls.map(([url]) => String(url));

test("on a desktop a tab requests its list only when it is open", async () => {
  vi.stubGlobal("innerWidth", 1280);
  setupApplications([backend, elsewhere], { organizations: [{ ...organization(1, "Acme"), archivedAt }, bootcamp] });
  await openAddress("/archive/organizations");
  await screen.findByRole("button", { name: words.restoreRow("Acme") });

  expect(requested()).toContain("/api/entities/organizations?archived=true");
  expect(requested()).not.toContain("/api/entities/contacts?archived=true");
  expect(requested()).not.toContain(`/api/entities/${applicationType.slug}`);

  const tabs = screen.getByRole("navigation", { name: words.sectionsLabel });
  expect(within(tabs).getAllByRole("link")).toHaveLength(6);
  expect(within(tabs).queryByRole("link", { name: new RegExp(`^${copy.terms.block.title.many}`) })).toBeNull();
  fireEvent.click(within(tabs).getByRole("link", { name: new RegExp(`^${copy.terms.contact.title.many}`) }));

  await screen.findByText(words.none(copy.terms.contact));
  expect(requested()).toContain("/api/entities/contacts?archived=true");
});

test("on a phone the neighbor tabs' lists wait until the open tab's list has drawn", async () => {
  vi.stubGlobal("innerWidth", 400);
  setupApplications([backend, elsewhere], { organizations: [{ ...organization(1, "Acme"), archivedAt }, bootcamp] });
  const open = "/api/entities/organizations?archived=true";
  const neighbors = [`/api/entities/${applicationType.slug}?archived=true`, "/api/entities/contacts?archived=true"];
  const fetchRest = globalThis.fetch;
  const held = hold();
  const asked: string[] = [];
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    asked.push(String(url));
    if (url === open) await held.promise;
    return fetchRest(url, init);
  });
  await openAddress("/archive/organizations");

  await waitFor(() => expect(asked).toContain(open));
  await new Promise((resolve) => setTimeout(resolve, 300));
  expect(asked).not.toEqual(expect.arrayContaining([neighbors[0]]));
  expect(asked).not.toEqual(expect.arrayContaining([neighbors[1]]));

  held.release();
  await screen.findByRole("button", { name: words.restoreRow("Acme") });
  await waitFor(() => expect(asked).toEqual(expect.arrayContaining(neighbors)));
  expect(asked).not.toContain("/api/entities/interactions?archived=true");
});

test("a tab whose count says 0 shows the empty message while its list is still loading", async () => {
  setupApplications([backend], { organizations: [organization(2, "Bootcamp")] });
  const open = "/api/entities/organizations?archived=true";
  const fetchRest = globalThis.fetch;
  const held = hold();
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    if (url === open) await held.promise;
    return fetchRest(url, init);
  });
  await openAddress("/archive/organizations");

  expect(await screen.findByText(words.none(copy.terms.organization))).toBeDefined();
  held.release();
});

const touch = { pointerId: 1, pointerType: "touch", isPrimary: true, button: 0, clientY: 300 };

function swipe(on: Element, from: number, to: number) {
  fireEvent.pointerDown(on, { ...touch, clientX: from });
  fireEvent.pointerMove(window, { ...touch, clientX: (from + to) / 2 });
  fireEvent.pointerUp(window, { ...touch, clientX: to });
}

const at = shownTypes.findIndex((each) => each.slug === "organizations");
const tabPath = (offset: number) => `/archive/${shownTypes[at + offset]?.slug}`;
const nextEmpty = () => screen.findByText(words.none((shownTypes[at + 1] ?? applicationType).labels));
const acmeRow = () => screen.getByRole("link", { name: /Acme/ }).closest("li") as HTMLElement;

test("on a phone a swipe that starts on a row opens the next or previous tab", async () => {
  vi.stubGlobal("innerWidth", 400);
  setupApplications([backend], { organizations: [{ ...organization(1, "Acme"), archivedAt }, bootcamp] });
  await openAddress("/archive/organizations");
  await screen.findByRole("button", { name: words.restoreRow("Acme") });

  swipe(acmeRow(), 300, 150);
  await waitFor(() => expect(window.location.pathname).toBe(tabPath(1)));
  swipe(await nextEmpty(), 150, 300);
  await waitFor(() => expect(window.location.pathname).toBe(tabPath(0)));
});

test("Select All selects every archived row, toggles off on a second click, and returns focus to Select All when the bulk bar closes", async () => {
  vi.stubGlobal("innerWidth", 1280);
  setupApplications([backend], {
    organizations: [
      { ...organization(1, "Acme"), archivedAt },
      { ...organization(2, "Bootcamp"), archivedAt },
    ],
  });
  await openAddress("/archive/organizations");
  await screen.findByRole("button", { name: words.restoreRow("Acme") });

  const selectAll = screen.getByRole("button", { name: copy.lists.bulk.selectAll });
  expect(selectAll.getAttribute("aria-pressed")).toBe("false");
  fireEvent.click(selectAll);

  expect(selectAll.getAttribute("aria-pressed")).toBe("true");
  expect(screen.getByRole("checkbox", { name: copy.common.components.selectRow("Acme") }).getAttribute("aria-checked")).toBe("true");
  expect(screen.getByRole("checkbox", { name: copy.common.components.selectRow("Bootcamp") }).getAttribute("aria-checked")).toBe("true");
  const bar = await screen.findByRole("toolbar", { name: copy.lists.bulk.selected(2) });
  expect(within(bar).getByRole("button", { name: copy.lists.bulk.restore })).toBeDefined();
  expect(within(bar).getByRole("button", { name: copy.lists.bulk.delete })).toBeDefined();

  fireEvent.click(screen.getByRole("checkbox", { name: copy.common.components.selectRow("Bootcamp") }));
  expect(selectAll.getAttribute("aria-pressed")).toBe("mixed");
  expect(screen.getByRole("toolbar", { name: copy.lists.bulk.selected(1) })).toBeDefined();

  fireEvent.click(selectAll);
  expect(selectAll.getAttribute("aria-pressed")).toBe("true");
  expect(screen.getByRole("toolbar", { name: copy.lists.bulk.selected(2) })).toBeDefined();

  fireEvent.click(selectAll);
  expect(selectAll.getAttribute("aria-pressed")).toBe("false");
  await waitFor(() => expect(screen.queryByRole("toolbar")).toBeNull());

  fireEvent.click(selectAll);
  const clear = within(await screen.findByRole("toolbar", { name: copy.lists.bulk.selected(2) })).getByRole("button", { name: copy.lists.bulk.clearSelection });
  clear.focus();
  fireEvent.click(clear);
  await waitFor(() => expect(screen.queryByRole("toolbar")).toBeNull());
  await waitFor(() => expect(document.activeElement).toBe(selectAll));
});

test("Select All on a long archive picks the first rows up to the bulk limit", async () => {
  vi.stubGlobal("innerWidth", 1280);
  const total = bulkLimit + 5;
  const organizations = Array.from({ length: total }, (_, index) => ({ ...organization(index + 1, `Org ${index + 1}`), archivedAt }));
  setupApplications([backend], { organizations });
  await openAddress("/archive/organizations");
  await screen.findByRole("button", { name: words.restoreRow("Org 1") });

  const selectAll = screen.getByRole("button", { name: copy.lists.bulk.selectAll });
  fireEvent.click(selectAll);

  expect(selectAll.getAttribute("aria-pressed")).toBe("true");
  expect(await screen.findByRole("toolbar", { name: copy.lists.bulk.selected(copy.lists.bulk.of(bulkLimit, total)) })).toBeDefined();
  fireEvent.click(selectAll);
  await waitFor(() => expect(screen.queryByRole("toolbar")).toBeNull());
});

test("on a phone no row rests with a box; Select Organizations starts with none picked, Select All in the bulk bar picks every row, a tap toggles a row, and a swipe to another tab clears the selection and closes the bulk bar", async () => {
  vi.stubGlobal("innerWidth", 400);
  setupApplications([backend], {
    organizations: [
      { ...organization(1, "Acme"), archivedAt },
      { ...organization(2, "Bootcamp"), archivedAt },
    ],
  });
  await openAddress("/archive/organizations");
  await screen.findByRole("button", { name: words.restoreRow("Acme") });
  expect(screen.queryByRole("checkbox")).toBeNull();
  const start = screen.getByRole("button", { name: copy.lists.bulk.select(copy.terms.organization.title.many) });
  fireEvent.click(start);
  expect(start.getAttribute("aria-pressed")).toBe("true");
  expect(screen.getByRole("checkbox", { name: copy.common.components.selectRow("Acme") }).getAttribute("aria-checked")).toBe("false");
  fireEvent.click(within(await screen.findByRole("toolbar", { name: copy.lists.bulk.selected(0) })).getByRole("checkbox", { name: copy.lists.bulk.selectAll }));
  expect(screen.getByRole("checkbox", { name: copy.common.components.selectRow("Acme") }).getAttribute("aria-checked")).toBe("true");
  expect(screen.getByRole("checkbox", { name: copy.common.components.selectRow("Bootcamp") }).getAttribute("aria-checked")).toBe("true");
  expect(await screen.findByRole("toolbar", { name: copy.lists.bulk.selected(2) })).toBeDefined();

  fireEvent.click(screen.getByRole("link", { name: /Acme/ }));
  expect(screen.getByRole("checkbox", { name: copy.common.components.selectRow("Acme") }).getAttribute("aria-checked")).toBe("false");
  expect(window.location.pathname).toBe("/archive/organizations");
  expect(screen.getByRole("toolbar", { name: copy.lists.bulk.selected(1) })).toBeDefined();

  swipe(acmeRow(), 300, 150);
  await waitFor(() => expect(window.location.pathname).toBe(tabPath(1)));
  swipe(await nextEmpty(), 150, 300);
  await waitFor(() => expect(window.location.pathname).toBe(tabPath(0)));
  await screen.findByRole("button", { name: words.restoreRow("Acme") });
  await waitFor(() => expect(screen.queryByRole("toolbar")).toBeNull());
  expect(screen.queryByRole("checkbox", { name: copy.common.components.selectRow("Acme") })).toBeNull();
});

test("on a desktop a touch swipe does not change the tab", async () => {
  vi.stubGlobal("innerWidth", 1280);
  setupApplications([backend], { organizations: [{ ...organization(1, "Acme"), archivedAt }, bootcamp] });
  await openAddress("/archive/organizations");
  await screen.findByRole("button", { name: words.restoreRow("Acme") });
  swipe(acmeRow(), 900, 500);
  expect(window.location.pathname).toBe("/archive/organizations");
});
