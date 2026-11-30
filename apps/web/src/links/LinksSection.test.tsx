import { contactApplicationsLink, copy, type LinkedFrom, type Noun, type LinkOf, type Option, optionListColorKey, optionLists } from "@nextrole/shared";
import { QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from "@tanstack/react-router";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import { createQueryClient } from "../api/query-client";
import { fakeEntitiesApi, testRecord } from "../entities/fake-api";
import { fakeOptionListsApi, testId, testPalette } from "../option-lists/fake-api";
import { UndoProvider } from "../undo/undo";
import { type LinkRowDetail, LinksSection } from "./LinksSection";

type Side = "contact" | "application";

const lena = testRecord(1, { name: "Lena Hartmann" });
const halcyon = testRecord(2, { name: "Halcyon Payments" });
const seniorBackend: Option = { id: testId(30), name: "Senior Backend Engineer", position: 0, color: testPalette[0]?.id as string, extras: {} };
const backend = testRecord(3, { organization: halcyon.id, role: seniorBackend.id });
const recruiter: Option = { id: testId(20), name: "Recruiter", position: 0, color: testPalette[0]?.id as string, extras: {} };
const interviewer: Option = { id: testId(21), name: "Interviewer", position: 1, color: testPalette[0]?.id as string, extras: {} };
const lenaOnBackend = { id: testId(10), contactId: lena.id, applicationId: backend.id, role: { id: recruiter.id, name: recruiter.name } } as LinkOf;

let api: ReturnType<typeof fakeEntitiesApi>;
let lists: ReturnType<typeof fakeOptionListsApi>;

beforeEach(() => {
  lists = fakeOptionListsApi(optionLists, { palette: structuredClone(testPalette), "hiring-roles": [recruiter, interviewer], roles: [seniorBackend] });
  api = fakeEntitiesApi({
    records: { contacts: [lena], organizations: [halcyon], applications: [backend] },
    fallback: async (url, init) => (url.startsWith("/api/changes") ? Response.json({ undone: { id: "x", label: "x" } }) : lists.fetch(url, init)),
    lists: lists.lists,
    link: contactApplicationsLink,
    links: [{ ...lenaOnBackend }],
    roles: [recruiter, interviewer].map(({ id, name }) => ({ id, name })),
  });
  vi.stubGlobal("fetch", api.fetch);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function renderSection(of: LinkedFrom<Side>, props: { noun?: Noun; detail?: LinkRowDetail } = {}) {
  const router = createRouter({
    routeTree: createRootRoute({ component: () => <LinksSection link={contactApplicationsLink} of={of} {...props} /> }),
    history: createMemoryHistory(),
  });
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

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const section = (name: string) => screen.findByRole("region", { name });

test("an Application's section, titled as placed, lists each Contact with their role", async () => {
  renderSection({ application: backend.id }, { noun: copy.terms.person });
  const region = await section(copy.terms.person.title.many);

  const row = await within(region).findByRole("link", { name: /Lena Hartmann/ });
  expect(row.textContent).toBe("LHLena HartmannRecruiter");
  expect(within(region).getByRole("button", { name: copy.records.links.add(copy.terms.person) })).toBeDefined();
});

test("a Contact's section names each Application by its Organization, with its role title and then the person's role on the line under it", async () => {
  renderSection({ contact: lena.id }, { detail: "record" });
  const region = await section(copy.terms.application.title.many);

  const row = await within(region).findByRole("link", { name: /Halcyon Payments/ });
  const line = within(row).getByText("Senior Backend Engineer").parentElement;
  expect(line?.textContent).toMatch(/^Senior Backend Engineer.*Recruiter$/);
});

test("a section counts its rows, and with none says so by name", async () => {
  renderSection({ application: backend.id }, { noun: copy.terms.person });
  const region = await section(copy.terms.person.title.many);
  await within(region).findByRole("link", { name: /Lena Hartmann/ });
  expect(region.querySelector("h2")?.nextElementSibling?.textContent).toBe("1");
  expect(within(region).queryByText(copy.common.components.record.empty(copy.terms.person))).toBeNull();
  cleanup();

  vi.stubGlobal(
    "fetch",
    fakeEntitiesApi({
      records: { contacts: [lena], organizations: [halcyon], applications: [backend] },
      fallback: lists.fetch,
      lists: lists.lists,
      link: contactApplicationsLink,
      links: [],
      roles: [],
    }).fetch,
  );
  renderSection({ contact: lena.id });
  const empty = await section(copy.terms.application.title.many);
  expect(await within(empty).findByText(copy.common.components.record.empty(copy.terms.application))).toBeDefined();
  expect(empty.querySelector("h2")?.nextElementSibling).toBeNull();
});

test("adding a Contact by name on an Application links it with the link's own keys, then offers its role", async () => {
  renderSection({ application: backend.id }, { noun: copy.terms.person });
  const add = await screen.findByRole("button", { name: copy.records.links.add(copy.terms.person) });
  await waitFor(() => expect(add).toHaveProperty("disabled", false));
  fireEvent.click(add);
  fireEvent.change(await screen.findByPlaceholderText(copy.common.components.relationPicker.searchOrCreate), { target: { value: "Marco" } });
  fireEvent.click(await within(await screen.findByRole("listbox")).findByRole("option", { name: copy.common.components.relationPicker.create(copy.terms.contact.title.one, "Marco") }));

  const dialog = await screen.findByRole("dialog", { name: "Marco" });
  expect(within(dialog).getByRole("combobox", { name: copy.terms.hiringRole.title.one })).toBeDefined();
  expect(api.writes).toEqual([{ method: "POST", url: "/api/links/contact-applications", body: { newContact: { name: "Marco" }, applicationId: backend.id } }]);
});

test("an Application, named by a relation, is only picked, never created by name", async () => {
  renderSection({ contact: lena.id }, { detail: "record" });
  const add = await screen.findByRole("button", { name: copy.records.links.add(copy.terms.application) });
  await waitFor(() => expect(add).toHaveProperty("disabled", false));
  fireEvent.click(add);

  expect(await screen.findByPlaceholderText(copy.common.search)).toBeDefined();
  expect(screen.queryByPlaceholderText(/create/)).toBeNull();
});

test("the edit dialog picks the role from the link's own list", async () => {
  renderSection({ application: backend.id }, { noun: copy.terms.person });
  fireEvent.click(await screen.findByRole("button", { name: copy.records.links.edit("Lena Hartmann") }));
  const dialog = await screen.findByRole("dialog", { name: "Lena Hartmann" });
  fireEvent.click(within(dialog).getByRole("combobox", { name: copy.terms.hiringRole.title.one }));
  fireEvent.click(await within(await screen.findByRole("listbox")).findByRole("option", { name: "Interviewer" }));
  await waitFor(() => expect(api.writes).toHaveLength(1));
  expect(api.writes[0]).toEqual({ method: "PATCH", url: `/api/links/contact-applications/${lenaOnBackend.id}`, body: { roleId: interviewer.id } });
});

test("with Hiring Roles colored, the edit dialog's role box shows the chosen role's dot", async () => {
  lists.settings[optionListColorKey("hiring-roles") as string] = true;
  renderSection({ application: backend.id }, { noun: copy.terms.person });
  fireEvent.click(await screen.findByRole("button", { name: copy.records.links.edit("Lena Hartmann") }));
  const dialog = await screen.findByRole("dialog", { name: "Lena Hartmann" });
  const box = within(dialog).getByRole("combobox", { name: copy.terms.hiringRole.title.one });
  await waitFor(() => expect(box.querySelector("[data-slot=color-dot]")).not.toBeNull());
});

test("the link edit sheet says what the role is for", async () => {
  renderSection({ application: backend.id }, { noun: copy.terms.person });
  fireEvent.click(await screen.findByRole("button", { name: copy.records.links.edit("Lena Hartmann") }));
  expect(within(await screen.findByRole("dialog", { name: "Lena Hartmann" })).getByText(copy.records.links.applicationDescription)).toBeDefined();
});

test("a Contact's Application sheet is titled by its Organization and role, since two Applications can share the Organization", async () => {
  renderSection({ contact: lena.id }, { detail: "record" });
  fireEvent.click(await screen.findByRole("button", { name: new RegExp(`^${escapeRegExp(copy.records.links.edit("Halcyon Payments · Senior Backend Engineer"))}`) }));

  expect(await screen.findByRole("dialog", { name: "Halcyon Payments · Senior Backend Engineer" })).toBeDefined();
});
