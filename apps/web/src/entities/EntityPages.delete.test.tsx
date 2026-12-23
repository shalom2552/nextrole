import { changeToast, copy, count as countOf } from "@nextrole/shared";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, onTestFinished, test, vi } from "vitest";
import { holdToPick } from "../lists/bulk/row-selection";
import { testId } from "../option-lists/fake-api";
import {
  acme,
  api,
  bootcamp,
  course,
  deleteFromMenu,
  hold,
  holdRecordGet,
  historyIndex,
  keptByAnotherPage,
  nameLabel,
  newOrganizationLabel,
  openAcme,
  openAddress,
  openList,
  openMoreMenu,
  organizationNotFound,
  organizationsTitle,
  pageBarStatus,
  resetPage,
  setup,
  toastOf,
} from "./entity-pages-fixtures";

beforeEach(() => setup());
afterEach(resetPage);

const listShown = () => screen.findByRole("heading", { level: 1, name: organizationsTitle });

function navigateTo(path: string) {
  act(() => {
    window.history.pushState(null, "", path);
    fireEvent.popState(window);
  });
}

const refetchOnShow = () =>
  act(() => {
    window.dispatchEvent(new Event("visibilitychange"));
  });

test("Delete goes at once when nothing points at the Organization, then a toast's Undo undoes it", async () => {
  await openAcme();

  await deleteFromMenu();

  await listShown();
  const toast = toastOf(await screen.findByText(changeToast({ kind: "deleted", thing: copy.terms.organization }) as string));
  expect(api.writes).toEqual([{ method: "DELETE", url: `/api/entities/organizations/${acme.id}`, body: undefined }]);
  fireEvent.click(within(toast).getByRole("button", { name: copy.common.undo }));
  await waitFor(() => expect(api.fetch).toHaveBeenCalledWith("/api/changes/change-1/undo", expect.objectContaining({ method: "POST" })));
});

test("deleting a record drops the values kept for it", async () => {
  await openAcme();
  keptByAnotherPage(testId(98), "a field deleted since", null);

  await deleteFromMenu();
  await listShown();

  expect(localStorage.length).toBe(0);
});

test("a new toast replaces the last one", async () => {
  await openList();
  fireEvent.click(await screen.findByRole("checkbox", { name: copy.common.components.selectRow("Acme") }));
  fireEvent.click(screen.getByRole("button", { name: copy.lists.bulk.setField }));
  fireEvent.click(await screen.findByRole("option", { name: copy.terms.kind.title.one }));
  fireEvent.click(await screen.findByRole("option", { name: "Course" }));
  const first = toastOf(await screen.findByRole("button", { name: copy.common.undo }));
  fireEvent.click(screen.getByRole("link", { name: "Acme" }));
  await screen.findByRole("heading", { level: 1, name: "Acme" });

  await deleteFromMenu();

  expect(await screen.findByText(changeToast({ kind: "deleted", thing: copy.terms.organization }) as string)).toBeDefined();
  await waitFor(() => expect(first.isConnected).toBe(false));
});

test("Delete asks first when records point at the Organization, naming those that go with it and those it is removed from", async () => {
  setup([acme], { [acme.id]: { removedFrom: 2, deleted: [{ type: "applications", count: 3 }] } });
  await openAcme();

  await deleteFromMenu();
  const confirm = await screen.findByRole("alertdialog", { name: copy.records.delete.confirmTitle("Acme") });
  expect(within(confirm).getByText(new RegExp(countOf(3, copy.terms.application.sentence)))).toBeDefined();
  expect(within(confirm).getByText(new RegExp(`${countOf(2, copy.terms.record.sentence)}\\b`))).toBeDefined();
  fireEvent.click(within(confirm).getByRole("button", { name: copy.common.cancel }));
  expect(api.writes).toEqual([]);

  await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
  await deleteFromMenu();
  fireEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: copy.common.delete }));

  await listShown();
  expect(api.writes).toHaveLength(1);
});

test("Delete steps back to the list the record was opened from, so Back never lands on it", async () => {
  await openList();
  const list = historyIndex();
  fireEvent.click(await screen.findByRole("link", { name: "Acme" }));
  await screen.findByRole("heading", { level: 1, name: "Acme" });
  await deleteFromMenu();

  await listShown();
  expect(historyIndex()).toBe(list);
});

test("Delete steps back to any page the record was opened from, not to the record's list", async () => {
  await openAddress("/contacts");
  await screen.findByRole("heading", { level: 1 });
  const contacts = historyIndex();
  act(() => {
    window.history.pushState({ ...window.history.state, __TSR_index: contacts + 1, __TSR_key: "acme", key: "acme" }, "", `/organizations/${acme.id}`);
    fireEvent.popState(window);
  });
  await screen.findByRole("heading", { level: 1, name: "Acme" });
  await deleteFromMenu();

  await waitFor(() => expect(window.location.pathname).toBe("/contacts"));
  expect(historyIndex()).toBe(contacts);
});

test("Delete goes to the record's list when the page it was opened from is deleted with it", async () => {
  setup([acme, bootcamp], { [acme.id]: { deleted: [{ type: "applications", count: 1 }] } });
  await openAddress(`/applications/${testId(9)}`);
  await screen.findByRole("heading", { level: 1 });
  const application = historyIndex();
  act(() => {
    window.history.pushState({ ...window.history.state, __TSR_index: application + 1, __TSR_key: "acme", key: "acme" }, "", `/organizations/${acme.id}`);
    fireEvent.popState(window);
  });
  await screen.findByRole("heading", { level: 1, name: "Acme" });
  await deleteFromMenu();
  fireEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: copy.common.delete }));

  await listShown();
  expect(window.location.pathname).toBe("/organizations");
});

test("Delete steps back past a page deleted with the record, so Back never lands on it", async () => {
  setup([acme, bootcamp], { [acme.id]: { deleted: [{ type: "applications", count: 1 }] } });
  await openList();
  const list = historyIndex();
  const visit = (index: number, path: string) =>
    act(() => {
      window.history.pushState({ ...window.history.state, __TSR_index: index, __TSR_key: path, key: path }, "", path);
      fireEvent.popState(window);
    });
  visit(list + 1, `/applications/${testId(9)}`);
  await screen.findByRole("heading", { level: 1 });
  visit(list + 2, `/organizations/${acme.id}`);
  await screen.findByRole("heading", { level: 1, name: "Acme" });
  await deleteFromMenu();
  fireEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: copy.common.delete }));

  await listShown();
  expect(historyIndex()).toBe(list);
});

test("going back to a record deleted from its own page does not show it while it loads", async () => {
  await openAcme();
  await deleteFromMenu();
  await listShown();

  const held = holdRecordGet();
  navigateTo(`/organizations/${acme.id}`);

  await waitFor(() => expect(held.asked).toBe(true));
  expect(screen.queryByRole("heading", { level: 1, name: "Acme" })).toBeNull();
  held.release();
  expect(await screen.findByText(organizationNotFound)).toBeDefined();
});

test("a record that no longer exists says so and links back to the list", async () => {
  await openAddress(`/organizations/${testId(99)}`);

  expect(await screen.findByText(organizationNotFound)).toBeDefined();
  expect(document.title).toBe(`${organizationNotFound} - ${copy.app.appName}`);
  expect(screen.getByRole("link", { name: copy.records.page.backTo(organizationsTitle) }).getAttribute("href")).toBe("/organizations");
});

test("Retry on a record that failed to load shows it loading, then the record", async () => {
  const fetchRest = globalThis.fetch;
  let fail = true;
  const held = hold();
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    if (url === `/api/entities/organizations/${acme.id}`) {
      if (fail) return Response.json({ message: copy.common.unexpectedError }, { status: 500 });
      await held.promise;
    }
    return fetchRest(url, init);
  });
  await openAddress(`/organizations/${acme.id}`);

  const alert = await screen.findByRole("alert");
  fail = false;
  fireEvent.click(within(alert).getByRole("button", { name: copy.common.retry }));

  await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
  expect(screen.getAllByRole("status").some((status) => status.textContent === copy.common.loading)).toBe(true);
  expect(screen.getByRole("heading", { level: 2, name: copy.records.page.detailsTitle })).toBeDefined();
  held.release();
  expect(await screen.findByRole("heading", { level: 1, name: "Acme" })).toBeDefined();
});

test("a record deleted elsewhere shows as not found once a refetch finds it gone, and stays so while a later refetch runs", async () => {
  await openAcme();
  api.records.organizations?.splice(0, 1);

  refetchOnShow();

  expect(await screen.findByText(organizationNotFound)).toBeDefined();
  expect(pageBarStatus().textContent).toBe("");

  const held = holdRecordGet();
  refetchOnShow();
  await waitFor(() => expect(held.asked).toBe(true));
  expect(screen.queryByRole("heading", { level: 1, name: "Acme" })).toBeNull();
  expect(screen.getByText(organizationNotFound)).toBeDefined();
  held.release();
});

test("when the type's custom fields fail to load, its pages say so instead of showing only the built-in fields", async () => {
  const fetchRest = globalThis.fetch;
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) =>
    url.startsWith("/api/custom-fields") ? Response.json({ message: copy.common.unexpectedError }, { status: 500 }) : fetchRest(url, init),
  );

  await openAddress(`/organizations/${acme.id}`);
  expect(await screen.findByRole("alert")).toBeDefined();
  expect(screen.queryByRole("textbox", { name: nameLabel })).toBeNull();

  navigateTo("/organizations/new");
  await screen.findByRole("heading", { level: 1, name: newOrganizationLabel });
  expect(await screen.findByRole("alert")).toBeDefined();
  expect(screen.queryByRole("textbox", { name: nameLabel })).toBeNull();

  navigateTo("/organizations");
  await listShown();
  expect(await screen.findByRole("alert")).toBeDefined();
  expect(screen.queryByRole("link", { name: "Acme" })).toBeNull();
});

describe("bulk actions", () => {
  test("on a phone no Organization rests with a box; a hold on one picks it and opens the bar, and Display offers Select Organizations", async () => {
    const width = window.innerWidth;
    onTestFinished(() => {
      window.innerWidth = width;
    });
    window.innerWidth = 400;
    await openList();
    const acmeLink = await screen.findByRole("link", { name: "Acme" });
    expect(screen.queryByRole("checkbox", { name: copy.common.components.selectRow("Acme") })).toBeNull();

    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    try {
      fireEvent.pointerDown(acmeLink, { pointerType: "touch", isPrimary: true, button: 0, clientX: 10, clientY: 10 });
      act(() => vi.advanceTimersByTime(holdToPick));
      fireEvent.pointerUp(acmeLink, { pointerType: "touch", isPrimary: true, button: 0 });
      fireEvent.click(acmeLink);
    } finally {
      vi.useRealTimers();
    }
    expect(await screen.findByRole("toolbar", { name: copy.lists.bulk.selected("1") })).toBeDefined();
    expect(window.location.pathname).toBe("/organizations");
    fireEvent.click(screen.getByRole("button", { name: copy.lists.bulk.clearSelection }));
    await waitFor(() => expect(screen.queryByRole("toolbar")).toBeNull());

    fireEvent.click(screen.getByRole("button", { name: new RegExp(`^${copy.lists.display.title}`) }));
    expect(await screen.findByRole("button", { name: copy.lists.bulk.select(organizationsTitle) })).toBeDefined();
  });

  async function pick(...names: string[]) {
    await openList();
    for (const name of names) fireEvent.click(await screen.findByRole("checkbox", { name: copy.common.components.selectRow(name) }));
    return screen.getByRole("toolbar", { name: copy.lists.bulk.selected(names.length) });
  }

  const unpick = (name: string) => fireEvent.click(screen.getByRole("checkbox", { name: copy.common.components.selectRow(name), hidden: true }));

  test("Set field picks a field, then an option, and writes it to every picked record at once, with Undo", async () => {
    const bar = await pick("Acme", "Bootcamp");

    fireEvent.click(within(bar).getByRole("button", { name: copy.lists.bulk.setField }));
    fireEvent.click(await screen.findByRole("option", { name: copy.terms.kind.title.one }));
    fireEvent.click(await screen.findByRole("option", { name: "Course" }));

    await waitFor(() => expect(api.writes).toEqual([{ method: "PATCH", url: "/api/entities/organizations", body: { ids: [acme.id, bootcamp.id], values: { kind: course.id } } }]));
    const undo = await screen.findByRole("button", { name: copy.common.undo });
    expect(toastOf(undo).textContent).toMatch(new RegExp(countOf(2, copy.terms.organization.title)));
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
    expect(toastOf(undo).textContent).toMatch(new RegExp(countOf(2, copy.terms.organization.title)));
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
    unpick("Bootcamp");

    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(api.writes).toEqual([]);
    expect(screen.getByRole("toolbar", { name: copy.lists.bulk.selected(1) })).toBeDefined();
  });

  test("a bulk Delete of one record names it, and its confirm goes once nothing is left picked", async () => {
    const bar = await pick("Acme");

    fireEvent.click(within(bar).getByRole("button", { name: copy.common.delete }));
    expect(await screen.findByRole("alertdialog", { name: copy.lists.bulk.deleteTitleOne("Acme") })).toBeDefined();
    unpick("Acme");

    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(api.writes).toEqual([]);
  });

  test("bulk Archive hides the picked rows before the server answers, and restores them if the write fails", async () => {
    let settle: (response: Response) => void = () => {};
    const pending = new Promise<Response>((resolve) => {
      settle = resolve;
    });
    const fetchRest = globalThis.fetch;
    vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => (url === "/api/entities/organizations/archive" ? pending : fetchRest(url, init)));
    const bar = await pick("Acme");

    fireEvent.click(within(bar).getByRole("button", { name: copy.common.archive }));

    await waitFor(() => expect(screen.queryByRole("link", { name: "Acme" })).toBeNull());
    expect(screen.getByRole("link", { name: "Bootcamp" })).toBeDefined();

    settle(Response.json({ message: copy.common.unexpectedError }, { status: 500 }));
    expect(await screen.findByRole("link", { name: "Acme" })).toBeDefined();
  });
});

test("Archive in the menu keeps the page and shows the banner and an Undo toast; the banner's Restore takes it away", async () => {
  await openAcme();
  fireEvent.click(within(await openMoreMenu()).getByRole("menuitem", { name: copy.records.archiving.archive(copy.terms.organization) }));

  const toast = toastOf(await screen.findByText(changeToast({ kind: "archived", thing: copy.terms.organization }) as string));
  expect(within(toast).getByRole("button", { name: copy.common.undo })).toBeDefined();
  expect(api.writes).toEqual([{ method: "POST", url: `/api/entities/organizations/${acme.id}/archive`, body: undefined }]);
  expect(screen.getByRole("heading", { level: 1, name: "Acme" })).toBeDefined();
  expect(within(await openMoreMenu()).getByRole("menuitem", { name: copy.records.archiving.restore(copy.terms.organization) })).toBeDefined();
  fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });

  fireEvent.click(await screen.findByRole("button", { name: copy.common.restore }));
  expect(await screen.findByText(changeToast({ kind: "restored", thing: copy.terms.organization }) as string)).toBeDefined();
  await waitFor(() => expect(screen.queryByRole("button", { name: copy.common.restore })).toBeNull());
  expect(api.writes.at(-1)).toEqual({ method: "POST", url: `/api/entities/organizations/${acme.id}/restore`, body: undefined });
});
