import { copy, type EntityRecord, type Option, optionLists } from "@nextrole/shared";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { testCustomField } from "../custom-fields/fake-api";
import { fakeOptionListsApi, testId, testPalette } from "../option-lists/fake-api";
import { fakeViewsApi } from "../views/fake-api";
import {
  acme,
  api,
  bootcamp,
  box,
  hold,
  holdRecordGet,
  listLink,
  loadedRows,
  nameLabel,
  newOrganizationLabel,
  openAcme,
  openAcmeFromList,
  openAddress,
  openList,
  organizationsTitle,
  pageBarStatus,
  patchOf,
  resetPage,
  serve,
  setup,
  typeInto,
  website,
} from "./entity-pages-fixtures";
import { testRecord } from "./fake-api";
import { entityPageParts } from "./page-parts";

beforeEach(() => setup());
afterEach(resetPage);

const enter = (name: string) => fireEvent.keyDown(box(name), { key: "Enter" });

test("a record's page: the name and its facts in the header, the notes box, the other fields in Details with a link to the type's fields, and People in the panel", async () => {
  await openAcme();

  expect(box(nameLabel).value).toBe("Acme");
  expect(screen.getByRole("combobox", { name: copy.terms.kind.title.one }).textContent).toBe("Employer");
  expect(screen.getByRole("combobox", { name: copy.terms.location.title.one }).textContent).toBe("Tel Aviv");
  expect(screen.getByRole("textbox", { name: copy.terms.notes.title })).toBeDefined();
  const details = screen.getByRole("region", { name: copy.records.page.detailsTitle });
  expect(within(details).getAllByRole("textbox")).toHaveLength(2);
  expect(within(details).getByRole("textbox", { name: "Website" })).toHaveProperty("value", "acme.com");
  const linkedIn = within(details).getByRole("textbox", { name: "LinkedIn page" });
  expect(linkedIn.getAttribute("placeholder")).toBe(copy.common.none);
  fireEvent.focus(linkedIn);
  expect(linkedIn.getAttribute("placeholder")).toBe(copy.records.fields.urlPlaceholder);
  fireEvent.blur(linkedIn);
  expect(within(details).getByRole("link", { name: copy.terms.field.title.many }).getAttribute("href")).toBe("/fields/organizations");
  expect(screen.queryByRole("button", { name: copy.common.edit })).toBeNull();
  expect(screen.queryByRole("button", { name: copy.common.save })).toBeNull();
  const people = await screen.findByRole("region", { name: copy.terms.person.title.many });
  expect(within(people).getByRole("button", { name: copy.records.links.add(copy.terms.person) })).toBeDefined();
});

test("a record's page renders with no React warning about a spread key", async () => {
  const errors = vi.spyOn(console, "error");
  await openAcme();

  const logged = errors.mock.calls.flat().join(" ");
  errors.mockRestore();
  expect(logged).not.toMatch(/"key" prop/);
});

test("a type's related records show in a record's panel, and not on a draft", async () => {
  const parts = entityPageParts.organizations ?? {};
  const { related } = parts;
  parts.related = (record) => <section aria-label="Related">Related to {record.values.name as string}</section>;
  try {
    await openAcme();
    const panel = screen.getByRole("complementary");
    expect(within(panel).getByRole("region", { name: "Related" }).textContent).toBe("Related to Acme");

    fireEvent.click(listLink());
    fireEvent.click(await screen.findByRole("link", { name: newOrganizationLabel }));
    await screen.findByRole("heading", { level: 1, name: newOrganizationLabel });
    expect(screen.queryByRole("region", { name: "Related" })).toBeNull();
  } finally {
    parts.related = related;
  }
});

test("an empty fact hints at what it holds with its label", async () => {
  await openAddress(`/organizations/${bootcamp.id}`);
  await screen.findByRole("heading", { level: 1, name: "Bootcamp" });

  expect(screen.getByRole("combobox", { name: copy.terms.location.title.one }).textContent).toBe(copy.terms.location.title.one);
});

test("the record's breadcrumb links back to the list", async () => {
  await openAcme();

  const list = within(screen.getByRole("navigation", { name: copy.common.components.breadcrumb.label })).getByRole("link", { name: organizationsTitle });
  expect(list.getAttribute("href")).toBe("/organizations");
  fireEvent.click(list);

  expect(await screen.findByRole("heading", { level: 1, name: organizationsTitle })).toBeDefined();
});

test("a typed value saves alone on Enter, the page bar follows the name, and no toast shows", async () => {
  await openAcme();

  typeInto(nameLabel, "Acme Labs");
  expect(api.writes).toEqual([]);
  enter(nameLabel);

  await waitFor(() => expect(api.writes).toEqual([patchOf({ name: "Acme Labs" })]));
  await screen.findByRole("heading", { level: 1, name: "Acme Labs" });
  expect(document.querySelector("[data-sonner-toast]")).toBeNull();
  expect(box(nameLabel).value).toBe("Acme Labs");
});

test("a save, of a built-in or a custom value, reads neither the custom fields nor their filled counts again", async () => {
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

  typeInto(nameLabel, "Acme Labs");
  enter(nameLabel);
  await waitFor(() => expect(reads.record).toBe(1));

  typeInto("Website", "https://acme.io");
  enter("Website");
  await waitFor(() => expect(reads.record).toBe(2));
  expect(reads.fields).toBe(0);
});

test("a value whose save went through stays shown as saved when the refetch after it fails", async () => {
  await openAcme();
  const status = pageBarStatus();
  let saved = false;
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    if (init?.method === "PATCH") saved = true;
    else if (saved) return Response.json({ message: copy.server.busyError }, { status: 500 });
    return api.fetch(url, init);
  });

  typeInto(nameLabel, "Acme Labs");
  enter(nameLabel);

  await waitFor(() => expect(status.textContent).not.toBe(""));
  expect(screen.getByRole("heading", { level: 1, name: "Acme Labs" })).toBeDefined();
  expect(box(nameLabel).value).toBe("Acme Labs");
});

test("two saves of one record answered out of order each keep their own value when the refetch after them fails", async () => {
  await openAcme();
  const held = hold();
  let saved = false;
  let refetches = 0;
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    if (init?.method !== "PATCH") {
      if (!saved) return api.fetch(url, init);
      refetches++;
      return Response.json({ message: copy.server.busyError }, { status: 500 });
    }
    saved = true;
    const answer = await api.fetch(url, init);
    if (String(init.body).includes("name")) await held.promise;
    return answer;
  });

  typeInto(nameLabel, "Acme Labs");
  enter(nameLabel);
  typeInto("Website", "https://acme.io");
  enter("Website");
  await waitFor(() => expect(refetches).toBeGreaterThan(0));
  const beforeOlderAnswer = refetches;
  held.release();
  await waitFor(() => expect(refetches).toBeGreaterThan(beforeOlderAnswer));

  expect(screen.getByRole("heading", { level: 1, name: "Acme Labs" })).toBeDefined();
  expect(box("Website").value).toBe("acme.io");
});

test("leaving right after a save does not wait for the refetch after it", async () => {
  await openAcme();
  const held = holdRecordGet();

  typeInto(nameLabel, "Acme Labs");
  fireEvent.click(listLink());

  expect(await screen.findByRole("heading", { level: 1, name: organizationsTitle })).toBeDefined();
  expect(api.writes).toEqual([patchOf({ name: "Acme Labs" })]);
  held.release();
});

test("an invalid value keeps what was typed with its reason at the field, and is not sent", async () => {
  await openAcme();

  typeInto("Website", "ftp://acme");
  enter("Website");
  const error = await screen.findByRole("alert");
  expect(error.textContent).toMatch(/^Website/);
  expect(box("Website").value).toBe("ftp://acme");
  expect(box("Website").getAttribute("aria-invalid")).toBe("true");
  expect(box("Website").getAttribute("aria-describedby")).toBe(error.id);
  expect(screen.queryByText(error.textContent ?? "", { selector: "[data-sonner-toast] *" })).toBeNull();

  typeInto(nameLabel, "");
  enter(nameLabel);
  expect(await screen.findByText(copy.common.requiredError(nameLabel))).toBeDefined();
  expect(box(nameLabel).value).toBe("");
  expect(api.writes).toEqual([]);
});

test("leaving a record while a value is still being typed saves it, then leaves", async () => {
  await openAcme();
  typeInto("Website", "https://acme.io");

  fireEvent.click(listLink());

  expect(await screen.findByRole("heading", { level: 1, name: organizationsTitle })).toBeDefined();
  expect(api.writes).toEqual([patchOf({ [website.id]: "https://acme.io" })]);
});

test("while leaving waits on a slow save, the page bar says it is saving", async () => {
  await openAcme();
  const held = hold();
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    if (init?.method === "PATCH") await held.promise;
    return api.fetch(url, init);
  });
  const status = pageBarStatus();
  expect(status.textContent).toBe("");
  typeInto("Website", "https://acme.io");

  fireEvent.click(listLink());

  await waitFor(() => expect(status.textContent).not.toBe(""));
  held.release();
  expect(await screen.findByRole("heading", { level: 1, name: organizationsTitle })).toBeDefined();
});

test("Back while a value is still being typed saves it too", async () => {
  await openAcmeFromList();
  typeInto("Website", "https://acme.io");

  act(() => window.history.back());

  expect(await screen.findByRole("heading", { level: 1, name: organizationsTitle })).toBeDefined();
  expect(api.writes).toEqual([patchOf({ [website.id]: "https://acme.io" })]);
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
  expect(api.writes).toEqual([patchOf({ name: "Acme Labs" })]);
  fireEvent.click(within(prompt).getByRole("button", { name: copy.common.components.discardChanges.confirmButton }));

  expect(await screen.findByRole("heading", { level: 1, name: organizationsTitle })).toBeDefined();
  expect(screen.queryByRole("alertdialog")).toBeNull();
});

test("closing the tab with a value still being typed does not ask, since the value saves as the page hides", async () => {
  await openAcme();
  typeInto("Website", "https://acme.io");
  const typed = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(typed);

  expect(typed.defaultPrevented).toBe(false);
});

test("a typed value saves when the app goes to the background", async () => {
  await openAcme();
  typeInto("Website", "https://acme.io");
  const visibility = vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");

  act(() => {
    document.dispatchEvent(new Event("visibilitychange"));
  });
  visibility.mockRestore();

  await waitFor(() => expect(api.writes).toEqual([patchOf({ [website.id]: "https://acme.io" })]));
});

test("while a record loads its page already has the record's shape: its Details labels, no value yet", async () => {
  const held = holdRecordGet();
  await openAddress(`/organizations/${acme.id}`);

  const details = await screen.findByRole("region", { name: copy.records.page.detailsTitle });
  expect(await within(details).findByText("Website")).toBeDefined();
  expect(within(details).queryByRole("textbox")).toBeNull();

  held.release();
  await screen.findByRole("heading", { level: 1, name: "Acme" });
});

const recruiter: Option = { id: testId(40), name: "Recruiter", position: 0, color: testPalette[0]?.id as string, extras: {} };
const jane = testRecord(3, { name: "Jane Doe", kind: recruiter.id, email: "jane@example.com", phone: "+1 555 123 4567", notes: null });

test("a Contact's page keeps its round avatar from loading to loaded", async () => {
  const lists = fakeOptionListsApi(optionLists, { palette: structuredClone(testPalette), "contact-kinds": [structuredClone(recruiter)] });
  serve({ records: { contacts: [structuredClone(jane)] }, fallback: fakeViewsApi([], lists.fetch).fetch });
  const fetchRest = globalThis.fetch;
  const held = hold();
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    if (url === `/api/entities/contacts/${jane.id}`) await held.promise;
    return fetchRest(url, init);
  });
  const tile = () => document.querySelector("[data-slot=record-header] > span") as HTMLElement;
  await openAddress(`/contacts/${jane.id}`);

  await waitFor(() => expect(tile()).not.toBeNull());
  expect(tile().className).toContain("rounded-full");

  held.release();
  await screen.findByRole("heading", { level: 1, name: "Jane Doe" });
  expect(tile().className).toContain("rounded-full");
});

test("a Contact's page: kind under the name, email and phone in Details with their links, and the Notes box", async () => {
  const lists = fakeOptionListsApi(optionLists, { palette: structuredClone(testPalette), "contact-kinds": [structuredClone(recruiter)] });
  serve({ records: { contacts: [structuredClone(jane)] }, fallback: fakeViewsApi([], lists.fetch).fetch });
  await openAddress(`/contacts/${jane.id}`);
  await screen.findByRole("heading", { level: 1, name: "Jane Doe" });

  const details = screen.getByRole("region", { name: copy.records.page.detailsTitle });
  await waitFor(() => expect(screen.getByRole("combobox", { name: copy.terms.kind.title.one }).textContent).toBe("Recruiter"));
  expect(within(details).queryByRole("combobox", { name: copy.terms.kind.title.one })).toBeNull();
  expect(within(details).getByRole("textbox", { name: copy.records.fields.email })).toHaveProperty("value", "jane@example.com");
  expect(within(details).getByRole("textbox", { name: copy.records.fields.phone })).toHaveProperty("value", "+1 555 123 4567");
  expect(
    within(details)
      .getByRole("link", { name: copy.records.fields.emailLink("jane@example.com") })
      .getAttribute("href"),
  ).toBe("mailto:jane@example.com");
  expect(
    within(details)
      .getByRole("link", { name: copy.records.fields.callLink("+1 555 123 4567") })
      .getAttribute("href"),
  ).toMatch(/^tel:/);
  expect(screen.getByRole("textbox", { name: copy.terms.notes.title })).toBeDefined();
});

const industry = testCustomField(5, { entityType: "organizations", label: "Sector", kind: "text", showInTable: true });
const size = testCustomField(6, { entityType: "organizations", label: "Headcount", kind: "number", min: null, max: null });

test("a record's page shows custom fields in Details after the built-ins, and saves one in place", async () => {
  const withIndustry = testRecord(1, { ...acme.values, [industry.id]: "Software", [size.id]: 50 });
  setup([withIndustry], {}, [industry, size]);
  await openAcme();

  const details = screen.getByRole("region", { name: copy.records.page.detailsTitle });
  expect(within(details).getAllByRole("textbox")).toHaveLength(4);
  expect(within(details).getByRole("textbox", { name: "Sector" })).toHaveProperty("value", "Software");
  expect(within(details).getByRole("textbox", { name: "Headcount" })).toHaveProperty("value", "50");

  typeInto("Sector", "Fintech");
  act(() => box("Sector").blur());
  await waitFor(() => expect(api.writes).toEqual([patchOf({ [industry.id]: "Fintech" })]));
});

const partner = testCustomField(7, { entityType: "organizations", label: "Partner", kind: "relation", target: "organizations", several: false, showInTable: true });
const peers = testCustomField(8, { entityType: "organizations", label: "Peers", kind: "relation", target: "organizations", several: true });

function setupRelations(values: Record<string, unknown> = {}) {
  const record: EntityRecord = testRecord(1, { ...acme.values, [partner.id]: bootcamp.id, [peers.id]: [bootcamp.id], ...values });
  setup([record, bootcamp], {}, [partner, peers]);
}

test('a number field keeps "2,5" as typed and marks it wrong instead of saving 25', async () => {
  setup([testRecord(1, { ...acme.values, [size.id]: 50 })], {}, [size]);
  await openAcme();

  typeInto("Headcount", "2,5");
  act(() => box("Headcount").blur());
  await waitFor(() => expect(box("Headcount").getAttribute("aria-invalid")).toBe("true"));
  expect(box("Headcount").value).toBe("2,5");
  expect(api.writes).toEqual([]);

  typeInto("Headcount", "2.5");
  act(() => box("Headcount").blur());
  await waitFor(() => expect(api.writes).toEqual([patchOf({ [size.id]: 2.5 })]));
});

test("a single relation shows its record, picks another by search, and opens it", async () => {
  setupRelations({ [partner.id]: null });
  await openAcme();

  const trigger = await screen.findByRole("button", { name: "Partner" });
  expect(trigger.textContent).toBe(copy.common.none);
  fireEvent.click(trigger);
  fireEvent.click(await screen.findByRole("option", { name: /Bootcamp/ }));
  await waitFor(() => expect(api.writes).toEqual([patchOf({ [partner.id]: bootcamp.id })]));
  await waitFor(() => expect(screen.getByRole("button", { name: "Partner" }).textContent).toBe("Bootcamp"));

  fireEvent.click(screen.getByRole("link", { name: copy.records.relation.open("Bootcamp") }));
  await screen.findByRole("heading", { level: 1, name: "Bootcamp" });
});

test("a single relation clears from its picker's None, as an option does, and keeps Open beside it", async () => {
  setupRelations();
  await openAcme();

  await screen.findByRole("link", { name: copy.records.relation.open("Bootcamp") });
  expect(screen.queryByRole("button", { name: copy.records.fields.clear("Partner") })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Partner" }));
  fireEvent.click(await screen.findByRole("option", { name: copy.common.none }));

  await waitFor(() => expect(api.writes).toEqual([patchOf({ [partner.id]: null })]));
});

test("a several relation lists chips that link to the record, removes one and adds one", async () => {
  setupRelations();
  await openAcme();

  const group = await screen.findByRole("group", { name: "Peers" });
  expect(within(group).getByRole("link", { name: "Bootcamp" }).getAttribute("href")).toBe(`/organizations/${bootcamp.id}`);
  fireEvent.click(within(group).getByRole("button", { name: copy.records.relation.remove("Bootcamp") }));
  await waitFor(() => expect(api.writes.at(-1)?.body).toEqual({ [peers.id]: [] }));

  fireEvent.click(within(await screen.findByRole("group", { name: "Peers" })).getByRole("button", { name: copy.records.relation.add(copy.terms.organization) }));
  fireEvent.click(await screen.findByRole("option", { name: /Bootcamp/ }));
  await waitFor(() => expect(api.writes.map((write) => write.body)).toEqual([{ [peers.id]: [] }, { [peers.id]: [bootcamp.id] }]));
  expect(within(screen.getByRole("group", { name: "Peers" })).getByRole("link", { name: "Bootcamp" })).toBeDefined();
});

test("a relation to the record's own type does not offer the record itself", async () => {
  setupRelations({ [partner.id]: null, [peers.id]: [] });
  await openAcme();

  fireEvent.click(await screen.findByRole("button", { name: "Partner" }));
  await screen.findByRole("option", { name: /Bootcamp/ });
  expect(screen.queryByRole("option", { name: /Acme/ })).toBeNull();
  fireEvent.keyDown(document.activeElement as HTMLElement, { key: "Escape" });

  fireEvent.click(within(await screen.findByRole("group", { name: "Peers" })).getByRole("button", { name: copy.records.relation.add(copy.terms.organization) }));
  await screen.findByRole("option", { name: /Bootcamp/ });
  expect(screen.queryByRole("option", { name: /Acme/ })).toBeNull();
});

test("the list shows a relation's titles", async () => {
  setupRelations();
  await openList();

  const rows = await loadedRows();
  expect(
    within(rows[0] as HTMLElement)
      .getAllByRole("columnheader")
      .map((cell) => cell.textContent),
  ).toContain("Partner");
  expect(within(rows[1] as HTMLElement).getAllByText("Bootcamp").length).toBeGreaterThan(0);
});

test("opening a record from a loaded list shows its details at once from the list cache while the server read runs", async () => {
  await openList();
  const link = await screen.findByRole("link", { name: "Acme" });
  const held = holdRecordGet();

  fireEvent.click(link);

  await waitFor(() => expect(held.asked).toBe(true));
  expect(screen.getByRole("heading", { level: 1, name: "Acme" })).toBeDefined();
  expect(box("Website").value).toBe("acme.com");

  held.release();
  await waitFor(() => expect(box(nameLabel).value).toBe("Acme"));
});

test("a record opened from a list stays open with its typed text when the server read fails", async () => {
  await openList();
  const link = await screen.findByRole("link", { name: "Acme" });
  const rest = globalThis.fetch;
  let failed = 0;
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    if (url !== `/api/entities/organizations/${acme.id}` || (init?.method ?? "GET") !== "GET") return rest(url, init);
    failed += 1;
    return Response.json({ message: "No." }, { status: 400 });
  });

  fireEvent.click(link);
  await waitFor(() => expect(box("Website").value).toBe("acme.com"));
  fireEvent.focus(box("Website"));
  typeInto("Website", "acme.dev");
  await waitFor(() => expect(failed).toBeGreaterThan(0));
  await waitFor(() => expect(pageBarStatus().textContent).not.toBe(""));

  expect(box("Website").value).toBe("acme.dev");
  expect(screen.queryByText(copy.common.loadError("Organization"))).toBeNull();
});
