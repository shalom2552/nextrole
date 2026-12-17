import {
  applicationType,
  copy,
  type EntityRecord,
  type EntityReferences,
  type EntityType,
  emptyEntityValues,
  entityTypeOf,
  hasStartingValue,
  type Option,
  optionLists,
  organizationType,
  type CustomFieldDefinition,
  startingValue,
} from "@nextrole/shared";
import { focusManager, onlineManager } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { expect, vi } from "vitest";
import { App } from "../App";
import { fakeCustomFieldsApi, testCustomField } from "../custom-fields/fake-api";
import { fakeOptionListsApi, testId, testPalette } from "../option-lists/fake-api";
import { fakeViewsApi } from "../views/fake-api";
import { fakeEntitiesApi, testRecord } from "./fake-api";

export const organizationsTitle = copy.terms.organization.title.many;
export const newOrganizationLabel = copy.records.page.new(copy.terms.organization);
export const organizationNotFound = copy.records.page.notFound(copy.terms.organization);
export const nameLabel = copy.records.fields.name;

const option = (n: number, name: string, index: number, color = testPalette[index]?.id as string): Option => ({ id: testId(n), name, position: index, color, extras: {} });

export const kinds: Option[] = ["Employer", "Course"].map((name, index) => option(20 + index, name, index));
export const [employer, course] = kinds as [Option, Option];
export const places: Option[] = ["Haifa", "Tel Aviv"].map((name, index) => option(30 + index, name, index));
export const [haifa, telAviv] = places as [Option, Option];

export const website = testCustomField(3, { entityType: "organizations", label: "Website", kind: "url", showInTable: true });
export const linkedinPage = testCustomField(4, { entityType: "organizations", label: "LinkedIn page", kind: "url" });

export const acme = testRecord(1, { name: "Acme", kind: employer.id, location: telAviv.id, notes: null, [website.id]: "https://acme.com" });
export const bootcamp = testRecord(2, { name: "Bootcamp", kind: course.id, location: null, notes: null });

export let api: ReturnType<typeof fakeEntitiesApi>;

const organizationLists = () => fakeOptionListsApi(optionLists, { palette: structuredClone(testPalette), "organization-kinds": structuredClone(kinds), locations: structuredClone(places) });

export function serve(options: Parameters<typeof fakeEntitiesApi>[0], customFields: CustomFieldDefinition[] = []) {
  api = fakeEntitiesApi(options);
  const fields = fakeCustomFieldsApi(customFields, api.fetch);
  vi.stubGlobal("fetch", fields.fetch);
  return fields;
}

export function setup(organizations: EntityRecord[] = [acme, bootcamp], references: Record<string, Partial<EntityReferences>> = {}, customFields: CustomFieldDefinition[] = []) {
  const lists = organizationLists();
  serve({ records: { organizations: structuredClone(organizations) }, fallback: fakeViewsApi([], lists.fetch).fetch, references }, [website, linkedinPage, ...customFields]);
}

export function watchUndo() {
  const written: string[] = [];
  const undone: string[] = [];
  const rest = globalThis.fetch;
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    const asked = /^\/api\/changes\/([^/]+)\/undo$/.exec(url)?.[1];
    if (asked) {
      undone.push(asked);
      return Response.json({ undone: { id: asked, label: "undone" } });
    }
    const answer: Response = await rest(url, init);
    if (init?.method !== undefined && init.method !== "GET") {
      const change = ((await answer.clone().json()) as { change?: { id: string } | null }).change;
      if (change) written.push(change.id);
    }
    return answer;
  });
  return { written, undone };
}

export const serveAgain = () => vi.stubGlobal("fetch", fakeCustomFieldsApi([website, linkedinPage], api.fetch).fetch);

export function resetPage() {
  cleanup();
  onlineManager.setOnline(true);
  focusManager.setFocused(undefined);
  vi.unstubAllGlobals();
  window.history.replaceState(null, "", "/");
}

export function panelBeside() {
  document.documentElement.style.setProperty("--container-record-panel-beside", "37rem");
  document.documentElement.style.fontSize = "16px";
  Object.defineProperty(HTMLElement.prototype, "clientWidth", {
    configurable: true,
    get(this: HTMLElement) {
      return this.tagName === "MAIN" ? 1200 : 0;
    },
  });
}

export function resetPanelBeside() {
  document.documentElement.style.removeProperty("--container-record-panel-beside");
  document.documentElement.style.removeProperty("font-size");
  Reflect.deleteProperty(HTMLElement.prototype, "clientWidth");
}

export async function openAddress(path: string) {
  window.history.replaceState(null, "", path);
  render(<App />);
}

export async function openList() {
  await openAddress("/organizations");
  await screen.findByRole("heading", { level: 1, name: organizationsTitle });
}

const acmeShown = async () => {
  await screen.findByRole("heading", { level: 1, name: "Acme" });
  await screen.findByText("Employer");
};

export async function openAcme() {
  await openAddress(`/organizations/${acme.id}`);
  await acmeShown();
}

export async function openAcmeFromList() {
  await openList();
  fireEvent.click(await screen.findByRole("link", { name: "Acme" }));
  await acmeShown();
}

export async function openNewPage() {
  await openList();
  fireEvent.click(screen.getByRole("link", { name: newOrganizationLabel }));
  await screen.findByRole("heading", { level: 1, name: newOrganizationLabel });
}

export const box = (name: string) => screen.getByRole("textbox", { name }) as HTMLTextAreaElement;

export function typeInto(name: string, text: string) {
  act(() => box(name).focus());
  fireEvent.change(box(name), { target: { value: text } });
}

export const listLink = () => screen.getAllByRole("link", { name: organizationsTitle })[0] as HTMLElement;

export const historyIndex = () => (window.history.state as { __TSR_index: number }).__TSR_index;

export const pageBarStatus = () => within(screen.getByRole("heading", { level: 1 }).closest("header") as HTMLElement).getByRole("status");

export const patchOf = (body: Record<string, unknown>, id = acme.id) => ({ method: "PATCH", url: `/api/entities/organizations/${id}`, body });

export async function openMoreMenu() {
  fireEvent.click(screen.getByRole("button", { name: copy.common.moreActions }));
  return screen.findByRole("menu");
}

export async function deleteFromMenu() {
  fireEvent.click(within(await openMoreMenu()).getByRole("menuitem", { name: copy.records.delete.action(copy.terms.organization) }));
}

export function toastOf(message: HTMLElement): HTMLElement {
  const toast = message.closest("li");
  if (!toast) throw new Error("toast not found");
  return toast;
}

export function emptyAction(name: string): HTMLElement {
  const state = screen.getByText(copy.lists.empty.noMatches).parentElement?.parentElement;
  if (!state) throw new Error("no empty state");
  return within(state).getByRole("button", { name });
}

export function shownText(element: Element): string {
  const shown = element.cloneNode(true) as Element;
  for (const hidden of shown.querySelectorAll("[aria-hidden]")) hidden.remove();
  return shown.textContent ?? "";
}

export async function pickOption(label: string, name: string) {
  fireEvent.click(screen.getByRole("combobox", { name: label }));
  fireEvent.click(await screen.findByRole("option", { name }));
  fireEvent.keyDown(document.activeElement as Element, { key: "Escape" });
}

export async function loadedRows() {
  await waitFor(() => expect(screen.getAllByRole("row").some((row) => row.hasAttribute("data-row"))).toBe(true));
  return screen.getAllByRole("row");
}

export const titles = () =>
  screen.getAllByRole("row").flatMap((row) => {
    if (!row.hasAttribute("data-row")) return [];
    const cell = within(row).queryAllByRole("cell")[0];
    return cell ? [cell.textContent] : [];
  });

export const headers = () => screen.getAllByRole("columnheader").map((header) => header.textContent);

export const bands = () => screen.queryAllByRole("rowheader").map((band) => band.textContent);

export const json = (value: unknown) => encodeURIComponent(JSON.stringify(value));

export type TitledRow = readonly [n: number, title: string, values: Record<string, unknown>];

export function titledRecords(type: EntityType, rows: readonly TitledRow[]): Record<string, EntityRecord[]> {
  const title = type.fields.find((field) => field.key === type.titleField);
  const starting = Object.fromEntries(type.fields.filter(hasStartingValue).map((field) => [field.key, startingValue(field, new Date("2026-12-01T09:00:00.000Z"))]));
  const own = (n: number, values: Record<string, unknown>) => testRecord(n, { ...emptyEntityValues(type), ...starting, ...values });
  if (title?.kind !== "relation") return { [type.slug]: rows.map(([n, name, values]) => own(n, { [type.titleField]: name, ...values })) };
  const target = entityTypeOf(title.target) as EntityType;
  const named = rows.map(([n, name]) => testRecord(n + 300, { ...emptyEntityValues(target), [target.titleField]: name }));
  return { [target.slug]: named, [type.slug]: rows.map(([n, , values], index) => own(n, { [type.titleField]: named[index]?.id, ...values })) };
}

export const titleLabel = (type: EntityType) => type.fields.find((field) => field.key === type.titleField)?.label ?? type.titleField;

export function hold() {
  const held = { release: () => {}, promise: Promise.resolve() };
  held.promise = new Promise<void>((resolve) => {
    held.release = resolve;
  });
  return held;
}

export function holdRecordGet() {
  const fetchRest = globalThis.fetch;
  const held = hold();
  const state = { asked: false, release: held.release };
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    if (url === `/api/entities/organizations/${acme.id}` && (init?.method ?? "GET") === "GET") {
      state.asked = true;
      await held.promise;
    }
    return fetchRest(url, init);
  });
  return state;
}

export function hidePage() {
  const visibility = vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
  act(() => {
    document.dispatchEvent(new Event("visibilitychange"));
  });
  visibility.mockRestore();
}

export async function closePage() {
  await act(async () => {});
  const kept = Object.entries(localStorage);
  cleanup();
  for (const [key, value] of kept) localStorage.setItem(key, value);
}

export const reopen = () => render(<App />);

export const copyKey = (field: string, kind = "text") => `draft:organizations/${acme.id}/${field}/${kind}`;

export function keptByAnotherPage(field: string, value: unknown, base: unknown, kind = "text") {
  localStorage.setItem(copyKey(field, kind), JSON.stringify({ value, base, keptAt: Date.now(), page: "another" }));
}

export function changeStored(values: Record<string, unknown>) {
  const record = api.records.organizations?.[0] as EntityRecord;
  record.values = { ...record.values, ...values };
}

export const neverAnswerSaves = () => vi.stubGlobal("fetch", (url: string, init?: RequestInit) => (init?.method === "PATCH" ? new Promise(() => {}) : api.fetch(url, init)));

export const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const stage = (n: number, name: string, position: number, category: string): Option => ({ ...option(n, name, position, testPalette[0]?.id), extras: { category } });
export const stages = [stage(22, "Saved", 2, "open"), stage(20, "Applied", 0, "active"), stage(21, "Wishlist", 1, "open"), stage(23, "Rejected", 4, "lost"), stage(24, "Accepted", 3, "won")];
export const [, applied, wishlist, rejected] = stages as [Option, Option, Option, Option];
export const roles = [option(50, "Backend Engineer", 0, testPalette[1]?.id), option(51, "Data Engineer", 1, testPalette[1]?.id)];
export const [backendRole, dataRole] = roles as [Option, Option];

export const applicationLocation = testCustomField(0, { entityType: "applications", label: "Location", kind: "list", list: "locations", several: false, showInTable: true });
export const salary = testCustomField(2, { entityType: "applications", label: "Salary", kind: "salary", showInTable: true });
const referredBy = testCustomField(4, { entityType: "applications", label: copy.starter.fields.referrer, kind: "relation", target: "contacts", several: false, showInTable: true });
export const preinstalled = [applicationLocation, salary, referredBy];

export const organization = (n: number, name: string) => testRecord(n, { ...emptyEntityValues(organizationType), name });
const plainOrganizations = [organization(1, "Acme"), organization(2, "Bootcamp")];
export const backend = testRecord(3, { ...emptyEntityValues(applicationType), organization: acme.id, role: backendRole.id, stage: applied.id, [salary.id]: { amount: 85000, period: "year" } });
export const elsewhere = testRecord(4, { ...emptyEntityValues(applicationType), organization: bootcamp.id, role: dataRole.id, stage: wishlist.id });

export const applicationLists = (more: Record<string, Option[]> = {}) =>
  fakeOptionListsApi(optionLists, { palette: structuredClone(testPalette), stages: structuredClone(stages), roles: structuredClone(roles), ...more });

export function setupApplications(
  applications: EntityRecord[] = [backend],
  { organizations = plainOrganizations, more = {}, ...options }: { organizations?: EntityRecord[]; more?: Record<string, Option[]> } & Partial<Parameters<typeof fakeEntitiesApi>[0]> = {},
) {
  const lists = applicationLists(more);
  const { records, ...rest } = options;
  return serve(
    { records: { organizations: structuredClone(organizations), applications: structuredClone(applications), ...records }, fallback: fakeViewsApi([], lists.fetch).fetch, lists: lists.lists, ...rest },
    structuredClone(preinstalled),
  );
}

export const organizationPicker = () => screen.getByRole("button", { name: copy.terms.organization.title.one });
export const stageShown = () => screen.getByRole("combobox", { name: copy.terms.stage.title.one }).textContent;
export const newApplicationLabel = copy.records.page.new(copy.terms.application);
