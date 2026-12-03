import { contactOrganizationsLink, copy, type LinkedFrom, type Noun, type LinkOf, type LinkSideOf, type Option, optionLists } from "@nextrole/shared";
import { QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from "@tanstack/react-router";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import { createQueryClient } from "../api/query-client";
import { fakeEntitiesApi, testRecord } from "../entities/fake-api";
import { fakeOptionListsApi, testId, testPalette } from "../option-lists/fake-api";
import { UndoProvider } from "../undo/undo";
import { LinksSection } from "./LinksSection";

type Side = LinkSideOf<typeof contactOrganizationsLink>;

const ada = testRecord(1, { name: "Ada Lovelace" });
const grace = testRecord(2, { name: "Grace" });
const acme = testRecord(3, { name: "Acme" });
const globex = testRecord(4, { name: "Globex" });
const engineer: Option = { id: testId(20), name: "Engineer", position: 0, color: testPalette[0]?.id as string, extras: {} };
const lead: Option = { id: testId(21), name: "Lead", position: 1, color: testPalette[0]?.id as string, extras: {} };
const adaAtAcme: LinkOf<Side> = { id: testId(10), contactId: ada.id, organizationId: acme.id, role: { id: engineer.id, name: engineer.name } };

let api: ReturnType<typeof fakeEntitiesApi>;
let history: ReturnType<typeof createMemoryHistory>;

beforeEach(() => {
  const lists = fakeOptionListsApi(optionLists, { palette: structuredClone(testPalette), roles: [engineer, lead] });
  api = fakeEntitiesApi({
    records: { contacts: [ada, grace], organizations: [acme, globex] },
    fallback: async (url, init) => (url.startsWith("/api/changes") ? Response.json({ undone: { id: "x", label: "x" } }) : lists.fetch(url, init)),
    links: [{ ...adaAtAcme }],
    roles: [engineer, lead].map(({ id, name }) => ({ id, name })),
  });
  vi.stubGlobal("fetch", api.fetch);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function renderSection(of: LinkedFrom<Side>) {
  history = createMemoryHistory();
  const router = createRouter({ routeTree: createRootRoute({ component: () => <LinksSection link={contactOrganizationsLink} of={of} /> }), history });
  render(
    <QueryClientProvider client={createQueryClient()}>
      <TooltipProvider>
        <UndoProvider>
          <RouterProvider router={router} />
        </UndoProvider>
      </TooltipProvider>
    </QueryClientProvider>,
  );
}

const section = (name: string) => screen.findByRole("region", { name });

async function addButton(noun: Noun) {
  const button = await screen.findByRole("button", { name: copy.records.links.add(noun) });
  await waitFor(() => expect(button).toHaveProperty("disabled", false));
  return button;
}

async function pick(noun: Noun, placeholder: string, text: string, option: RegExp | string) {
  fireEvent.click(await addButton(noun));
  fireEvent.change(await screen.findByPlaceholderText(placeholder), { target: { value: text } });
  const list = await screen.findByRole("listbox");
  const row = await waitFor(() => {
    const found = within(list).getByRole("option", { name: option });
    expect(found.getAttribute("aria-disabled")).toBe("false");
    return found;
  });
  fireEvent.click(row);
}

async function openEdit(title: string) {
  fireEvent.click(await screen.findByRole("button", { name: copy.records.links.edit(title) }));
  return screen.findByRole("dialog", { name: title });
}

test("a Contact's section lists its Organizations with their roles", async () => {
  renderSection({ contact: ada.id });
  const region = await section(copy.terms.organization.title.many);

  const row = await within(region).findByRole("link", { name: /Acme/ });
  expect(within(row).getByText("Engineer")).toBeDefined();
  expect(row.querySelector("svg.lucide-building2, svg.lucide-building-2")).not.toBeNull();
});

test("an Organization's section lists its Contacts with initials, and no role line when it has none", async () => {
  api.links.push({ id: testId(11), contactId: grace.id, organizationId: acme.id, role: null });
  renderSection({ organization: acme.id });
  const region = await section(copy.terms.contact.title.many);

  const rows = await within(region).findAllByRole("link");
  expect(rows.map((row) => row.textContent)).toEqual(["ALAda LovelaceEngineer", "GGrace"]);
});

test("an empty section shows its title and add button alone", async () => {
  renderSection({ contact: grace.id });
  const region = await section(copy.terms.organization.title.many);

  await within(region).findByRole("button", { name: copy.records.links.add(copy.terms.organization) });
  expect(within(region).queryByText(copy.lists.empty.none(copy.terms.organization.sentence.many))).toBeNull();
});

test("a row opens the record on the other side", async () => {
  renderSection({ contact: ada.id });
  fireEvent.click(await within(await section(copy.terms.organization.title.many)).findByRole("link", { name: /Acme/ }));

  await waitFor(() => expect(history.location.pathname).toBe(`/organizations/${acme.id}`));
});

test("adding an existing Organization links it", async () => {
  renderSection({ contact: ada.id });
  await pick(copy.terms.organization, copy.common.components.relationPicker.searchOrCreate, "Glo", /Globex/);

  expect(within(await screen.findByRole("dialog", { name: "Globex" })).getByRole("combobox", { name: copy.terms.role.title.one })).toBeDefined();
  expect(api.writes).toEqual([{ method: "POST", url: "/api/links/contact-organizations", body: { contactId: ada.id, organizationId: globex.id } }]);
});

test("creating a Contact inline from an Organization links it in one request", async () => {
  renderSection({ organization: globex.id });
  await pick(copy.terms.contact, copy.common.components.relationPicker.searchOrCreate, "Linus", copy.common.components.relationPicker.create(copy.terms.contact.title.one, "Linus"));

  await screen.findByRole("dialog", { name: "Linus" });
  expect(api.writes).toEqual([
    { method: "POST", url: "/api/links/contact-organizations", body: { newContact: { name: "Linus" }, organizationId: globex.id } },
  ]);
});

test("records already linked are not offered", async () => {
  renderSection({ contact: ada.id });
  fireEvent.click(await addButton(copy.terms.organization));
  const list = await screen.findByRole("listbox");

  await within(list).findByRole("option", { name: /Globex/ });
  expect(within(list).queryByRole("option", { name: /Acme/ })).toBeNull();
});

test("the edit dialog saves the role picked from Roles at once", async () => {
  renderSection({ contact: ada.id });
  const dialog = await openEdit("Acme");
  fireEvent.click(within(dialog).getByRole("combobox", { name: copy.terms.role.title.one }));
  fireEvent.click(await within(await screen.findByRole("listbox")).findByRole("option", { name: "Lead" }));

  expect(await screen.findByText("Lead", { selector: "a span" })).toBeDefined();
  expect(api.writes).toEqual([{ method: "PATCH", url: `/api/links/contact-organizations/${adaAtAcme.id}`, body: { roleId: lead.id } }]);
});

test("Remove in the edit dialog unlinks the record and offers Undo", async () => {
  renderSection({ organization: acme.id });
  const dialog = await openEdit("Ada Lovelace");
  fireEvent.click(within(dialog).getByRole("button", { name: copy.common.remove }));

  const region = await section(copy.terms.contact.title.many);
  await waitFor(() => expect(within(region).queryByRole("link")).toBeNull());
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(await screen.findByRole("button", { name: copy.common.undo })).toBeDefined();
  expect(api.writes).toEqual([{ method: "DELETE", url: `/api/links/contact-organizations/${adaAtAcme.id}`, body: undefined }]);
});

function failWrites(method: string, message: string) {
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) =>
    init?.method === method ? Response.json({ message }, { status: 409 }) : api.fetch(url, init),
  );
}

test("a link that fails says why", async () => {
  failWrites("POST", "That Organization was deleted.");
  renderSection({ contact: ada.id });
  await pick(copy.terms.organization, copy.common.components.relationPicker.searchOrCreate, "Glo", /Globex/);

  expect(await screen.findByText(`${copy.records.links.linkError("Globex")} That Organization was deleted.`)).toBeDefined();
});

test("a link that fails says why, though a second link went out before its answer", async () => {
  let answer = (_: Response) => {};
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    if (init?.method !== "POST") return api.fetch(url, init);
    const posted = JSON.parse(String(init.body)) as { contactId: string };
    return posted.contactId === ada.id ? new Promise<Response>((resolve) => (answer = resolve)) : new Promise<Response>(() => {});
  });
  renderSection({ organization: globex.id });
  await pick(copy.terms.contact, copy.common.components.relationPicker.searchOrCreate, "Ada", /Ada Lovelace/);
  await pick(copy.terms.contact, copy.common.components.relationPicker.searchOrCreate, "Grace", /Grace/);
  answer(Response.json({ message: copy.server.links.recordGoneError }, { status: 409 }));

  expect(await screen.findByText(`${copy.records.links.linkError("Ada Lovelace")} ${copy.server.links.recordGoneError}`)).toBeDefined();
});

test("a Remove that fails says why, though its dialog has closed", async () => {
  failWrites("DELETE", "The link changed since the page was loaded.");
  renderSection({ organization: acme.id });
  const dialog = await openEdit("Ada Lovelace");
  fireEvent.click(within(dialog).getByRole("button", { name: copy.common.remove }));

  expect(await screen.findByText(`${copy.records.links.removeError("Ada Lovelace")} The link changed since the page was loaded.`)).toBeDefined();
  expect(screen.queryByRole("dialog")).toBeNull();
});

test("links that fail to load say so with Retry, and Add waits for them, so nothing is linked twice", async () => {
  let fail = true;
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) =>
    fail && url.startsWith("/api/links") && (init?.method ?? "GET") === "GET"
      ? Response.json({ message: copy.common.unexpectedError }, { status: 500 })
      : api.fetch(url, init),
  );
  renderSection({ contact: ada.id });
  const region = await section(copy.terms.organization.title.many);

  const alert = await within(region).findByRole("alert");
  expect(within(region).queryByText(copy.lists.empty.none(copy.terms.organization.sentence.many))).toBeNull();
  expect(within(region).getByRole("button", { name: copy.records.links.add(copy.terms.organization) })).toHaveProperty("disabled", true);

  fail = false;
  fireEvent.click(within(alert).getByRole("button", { name: copy.common.retry }));
  expect(await within(region).findByRole("link", { name: /Acme/ })).toBeDefined();
  expect(within(region).getByRole("button", { name: copy.records.links.add(copy.terms.organization) })).toHaveProperty("disabled", false);
});
