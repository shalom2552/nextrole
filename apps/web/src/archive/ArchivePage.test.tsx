import { applicationType, copy, shownTypes } from "@nextrole/shared";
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

test("on a phone no row rests with a box; Select starts picking, a tap picks a row, and a swipe to another tab clears the selection and closes the bulk bar", async () => {
  vi.stubGlobal("innerWidth", 400);
  setupApplications([backend], { organizations: [{ ...organization(1, "Acme"), archivedAt }, bootcamp] });
  await openAddress("/archive/organizations");
  await screen.findByRole("button", { name: words.restoreRow("Acme") });
  expect(screen.queryByRole("checkbox")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: copy.lists.bulk.select(copy.terms.organization.title.many) }));
  fireEvent.click(screen.getByRole("link", { name: /Acme/ }));
  expect(screen.getByRole("checkbox", { name: copy.common.components.selectRow("Acme") }).getAttribute("aria-checked")).toBe("true");
  expect(window.location.pathname).toBe("/archive/organizations");
  expect(await screen.findByRole("toolbar")).toBeDefined();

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
