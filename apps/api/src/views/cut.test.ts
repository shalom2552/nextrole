import {
  applyListState,
  contactType,
  copy,
  type EntityRecord,
  type EntityType,
  entityTypeOf,
  type ListFilter,
  type ListState,
  linkedRecordsOf,
  listFieldsOf,
  type Option,
  optionListRefsOf,
  resolveEntityType,
  resolveListState,
  showChoices,
  type ViewCut,
  viewState,
} from "@nextrole/shared";
import { afterAll, afterEach, beforeAll, beforeEach, expect, test, vi } from "vitest";
import { applications, contacts, customFieldDefinitions, organizations, savedViews } from "../db/schema.js";
import { withoutJournal } from "../journal/journal.js";
import { countStatements, createTestApp, optionNamed, type TestApp } from "../test-app.js";
import { installBuiltInViews } from "./built-in.js";

let testApp: TestApp;
let clock: Date;

const start = new Date("2026-11-26T12:00:00.000Z");
const today = "2026-11-26";

beforeAll(async () => {
  testApp = await createTestApp({ now: () => clock });
});

afterAll(async () => {
  await testApp.close();
});

beforeEach(async () => {
  clock = start;
  await withoutJournal(testApp.database.db, async (tx) => {
    await tx.delete(savedViews);
    await tx.delete(applications);
    await tx.delete(organizations);
    await tx.delete(contacts);
    await tx.delete(customFieldDefinitions);
  });
  await installBuiltInViews(testApp.database.db);
});

afterEach(() => {
  vi.unstubAllEnvs();
});

const inject = (method: "GET" | "POST" | "PATCH" | "DELETE", url: string, payload?: object) => testApp.app.inject({ method, url, payload });

async function create(slug: string, values: object): Promise<EntityRecord> {
  const response = await inject("POST", `/api/entities/${slug}`, values);
  expect(response.statusCode, response.body).toBe(200);
  return response.json().data;
}

async function saveView(entityType: string, state: Partial<ListState>, name = "Mine"): Promise<string> {
  const response = await inject("POST", "/api/views", { entityType, name, state });
  expect(response.statusCode, response.body).toBe(200);
  return response.json().data.id;
}

const cutPath = (id: string, query: Record<string, string> = {}) =>
  `/api/views/${id}/cut?${new URLSearchParams({ show: "5", today, timeZone: "UTC", ...query })}`;

async function cutOf(id: string, query: Record<string, string> = {}): Promise<ViewCut> {
  const response = await inject("GET", cutPath(id, query));
  expect(response.statusCode, response.body).toBe(200);
  return response.json();
}

async function listPage(type: EntityType, state: ListState, day: string) {
  const records: EntityRecord[] = (await inject("GET", `/api/entities/${type.slug}`)).json();
  const resolved = resolveEntityType(type, (await inject("GET", `/api/custom-fields?entityType=${type.slug}`)).json());
  const lists = new Map<string, Option[]>();
  for (const ref of optionListRefsOf(resolved)) lists.set(ref, (await inject("GET", `/api/option-lists/${ref}`)).json());
  const fields = listFieldsOf(resolved);
  const context = { options: (ref: string) => lists.get(ref) ?? [], linked: linkedRecordsOf(records) };
  return { result: applyListState(records, state, fields, context, day), state: resolveListState(state, fields, context) };
}

const idsOf = (rows: readonly EntityRecord[]) => rows.map((row) => row.id);
const namesIn = (cut: Pick<ViewCut, "groups">) => cut.groups.flatMap((group) => group.rows.map((row) => row.values.name));

async function expectListPage(id: string, show: number, zone = "UTC", day = today) {
  vi.stubEnv("TZ", zone);
  const { view, ...answer } = await cutOf(id, { show: String(show), timeZone: zone, today: day });
  const type = entityTypeOf(view.entityType) as EntityType;
  const page = await listPage(type, viewState(view), day);
  expect(answer.state).toEqual(page.state);
  expect(answer.matched).toBe(page.result.records.length);
  expect(answer.total).toBe(page.result.total);
  if (page.state.viewType === "kanban") {
    expect(answer.groups.map((group) => ({ key: group.key, count: group.count, rows: idsOf(group.rows) }))).toEqual(
      page.result.groups.map((group) => ({ key: group.key, count: group.rows.length, rows: idsOf(group.rows.slice(0, show)) })),
    );
    return answer;
  }
  const bands = page.result.groups.filter((group) => group.rows.length > 0);
  expect(answer.groups.map((group) => ({ key: group.key, label: group.label, count: group.count }))).toEqual(
    bands.slice(0, answer.groups.length).map((group) => ({ key: group.key, label: group.label, count: group.rows.length })),
  );
  expect(answer.groups.flatMap((group) => idsOf(group.rows))).toEqual(bands.flatMap((group) => idsOf(group.rows)).slice(0, show));
  return answer;
}

const followUp = (at: string, timed = true) => ({ followUp: { at, timed, note: null } });

async function someContacts() {
  const recruiter = await optionNamed(testApp, "contact-kinds", "Recruiter");
  const peer = await optionNamed(testApp, "contact-kinds", "Peer");
  const people = [
    ["Ana Ortiz", recruiter, followUp("2026-11-26T18:00:00.000Z")],
    ["Ben Hale", peer, followUp("2026-11-20T09:00:00.000Z")],
    ["Cara Wynn", recruiter, {}],
    ["Dan Park", null, followUp("2026-12-02T09:00:00.000Z")],
    ["Eli Shaw", peer, followUp("2026-11-27T09:00:00.000Z")],
    ["Fay Lund", recruiter, followUp("2026-11-25T09:00:00.000Z")],
    ["Gus Neal", null, {}],
    ["Hana Ito", peer, followUp("2026-11-26T08:00:00.000Z")],
  ] as const;
  for (const [name, kind, values] of people) await create("contacts", { name, ...(kind && { kind }), ...values });
  return { recruiter, peer };
}

test("a table view answers the list page's first rows for its search, filters, sort and group, with full counts", async () => {
  const { recruiter } = await someContacts();
  const dueSoon: ListFilter = { field: "followUp", type: "date", op: "between", from: { days: -1 }, to: { days: 1 } };
  const views = [
    await saveView("contacts", {}, "All"),
    await saveView("contacts", { search: "an" }, "Searched"),
    await saveView("contacts", { filters: [dueSoon] }, "Due Soon"),
    await saveView("contacts", { filters: [{ field: "kind", type: "options", ids: [recruiter], not: true }] }, "Not Recruiters"),
    await saveView("contacts", { sort: { field: "followUp", direction: "desc" } }, "Latest Follow-Up"),
    await saveView("contacts", { group: "kind", sort: { field: "name", direction: "desc" } }, "By Kind"),
    await saveView("contacts", { group: "followUp" }, "By Month"),
  ];
  for (const id of views) for (const show of showChoices) await expectListPage(id, show);
  expect(namesIn(await expectListPage(views[2] as string, 5))).toEqual(expect.arrayContaining(["Ana Ortiz", "Eli Shaw", "Fay Lund", "Hana Ito"]));
  const byKind = await expectListPage(views[5] as string, 5);
  expect(byKind.groups.map((group) => group.count)).toEqual([3, 3]);
  expect(byKind.matched).toBe(8);
});

test("a board view answers the first cards of every column, each column with its full count", async () => {
  const { recruiter, peer } = await someContacts();
  const board = await saveView("contacts", { viewType: "kanban", group: "kind" }, "Board");
  for (const show of showChoices) await expectListPage(board, show);
  const counts = (cut: ViewCut) => Object.fromEntries(cut.groups.filter((group) => group.count > 0).map((group) => [String(group.key), [group.count, group.rows.length]]));
  expect(counts(await cutOf(board, { show: "5" }))).toEqual({ [recruiter]: [3, 3], [peer]: [3, 3], null: [2, 2] });

  const hidden = await saveView("contacts", { viewType: "kanban", group: "kind", hiddenColumns: [peer] }, "Hidden");
  expect(counts(await cutOf(hidden))).toEqual({ [recruiter]: [3, 3], [peer]: [3, 0], null: [2, 2] });
});

test("the built-in Pipeline answers its board by Stage with the filters saved into it", async () => {
  const org = await create("organizations", { name: "Acme" });
  const applied = await optionNamed(testApp, "stages", "Applied");
  const interviewing = await optionNamed(testApp, "stages", "Interviewing");
  for (let n = 0; n < 7; n++) await create("applications", { organization: org.id, stage: n % 3 ? applied : interviewing });
  const pipeline = (await inject("GET", "/api/views?entityType=applications")).json().find((view: { key: string | null }) => view.key === "pipeline");
  const first = await expectListPage(pipeline.id, 5);
  expect(first.state).toMatchObject({ viewType: "kanban", group: "stage" });
  expect(first.groups.find((group) => group.key === applied)).toMatchObject({ count: 4 });

  const saved = await inject("PATCH", `/api/views/${pipeline.id}`, { state: { ...pipeline.state, filters: [{ field: "stage", type: "options", ids: [applied] }] } });
  expect(saved.statusCode, saved.body).toBe(200);
  const filtered = await expectListPage(pipeline.id, 5);
  expect(filtered.matched).toBe(4);
});

test("names sort as the browser sorts them, accents by their letter", async () => {
  for (const name of ["Zoe Lin", "Eve Park", "Émile Roy"]) await create("contacts", { name });
  const id = await saveView("contacts", { sort: { field: "name", direction: "asc" } });
  expect(namesIn(await cutOf(id))).toEqual(["Émile Roy", "Eve Park", "Zoe Lin"]);
});

test("today and a month band are read in the browser's time zone at a day edge, not the server's", async () => {
  vi.stubEnv("TZ", "Asia/Tokyo");
  await create("contacts", { name: "Late Call", ...followUp("2026-11-27T03:00:00.000Z") });
  await create("contacts", { name: "Month Edge", ...followUp("2026-12-01T03:00:00.000Z") });
  const dueToday = await saveView("contacts", { filters: [{ field: "followUp", type: "date", op: "on", date: { days: 0 } }] }, "Due Today");
  const byMonth = await saveView("contacts", { group: "followUp", sort: { field: "followUp", direction: "asc" } }, "By Month");

  expect(namesIn(await cutOf(dueToday, { today: "2026-11-26", timeZone: "America/Los_Angeles" }))).toEqual(["Late Call"]);
  expect(namesIn(await cutOf(dueToday, { today: "2026-11-26", timeZone: "UTC" }))).toEqual([]);
  expect(namesIn(await cutOf(dueToday, { today: "2026-11-27", timeZone: "UTC" }))).toEqual(["Late Call"]);

  const months = (cut: ViewCut) => cut.groups.map((group) => ({ key: group.key, names: group.rows.map((row) => row.values.name) }));
  expect(months(await cutOf(byMonth, { timeZone: "America/Los_Angeles" }))).toEqual([{ key: "2026-11", names: ["Late Call", "Month Edge"] }]);
  expect(months(await cutOf(byMonth, { timeZone: "UTC" }))).toEqual([
    { key: "2026-11", names: ["Late Call"] },
    { key: "2026-12", names: ["Month Edge"] },
  ]);
  await expectListPage(dueToday, 5, "America/Los_Angeles", "2026-11-26");
  await expectListPage(byMonth, 5, "America/Los_Angeles");
});

test("a relation filter on a record no row links to still applies; on a deleted record it falls away, as on the list page", async () => {
  const field = (await inject("POST", "/api/custom-fields", { entityType: "contacts", label: "Employer", kind: "relation", target: "organizations" })).json().data.id;
  const acme = await create("organizations", { name: "Acme" });
  const unlinked = await create("organizations", { name: "Unlinked" });
  await create("contacts", { name: "Ada", [field]: acme.id });
  await create("contacts", { name: "Bo" });
  const id = await saveView("contacts", { filters: [{ field, type: "options", ids: [unlinked.id] }] });
  expect((await cutOf(id)).matched).toBe(0);

  expect((await inject("DELETE", `/api/entities/organizations/${unlinked.id}`)).statusCode).toBe(200);
  const after = await cutOf(id);
  expect(after.matched).toBe(2);
  expect(after.state.filters).toEqual([]);
});

test("next is the soonest Follow-Up still ahead of the type's records", async () => {
  await someContacts();
  const id = await saveView("contacts", { filters: [{ field: "kind", type: "options", ids: [], empty: true }] });
  expect((await cutOf(id)).next).toBe("2026-11-26T18:00:00.000Z");
  clock = new Date("2026-12-03T00:00:00.000Z");
  expect((await cutOf(id)).next).toBeNull();
});

test("the answer names the view as stored", async () => {
  const id = await saveView("contacts", { search: "an" }, "Searched");
  const { view } = await cutOf(id);
  expect(view).toMatchObject({ id, name: "Searched", entityType: contactType.slug, key: null });
});

test("a view that does not exist is a 404", async () => {
  const id = await saveView("contacts", {});
  expect((await inject("DELETE", `/api/views/${id}`)).statusCode).toBe(200);
  for (const path of [cutPath(id), cutPath("00000000-0000-4000-8000-000000000999"), cutPath("not-an-id")]) {
    const response = await inject("GET", path);
    expect(response.statusCode).toBe(404);
    expect(response.json().message).toBe(copy.lists.views.gone);
  }
});

test.each<[string, Record<string, string | undefined>, string]>([
  ["no today", { today: undefined }, copy.server.views.todayError],
  ["today that is no day", { today: "2026-02-30" }, copy.server.views.todayError],
  ["today in words", { today: "today" }, copy.server.views.todayError],
  ["no time zone", { timeZone: undefined }, copy.server.noTimeZoneError],
  ["an unknown time zone", { timeZone: "Mars/Base" }, copy.server.fields.timeZoneError("Mars/Base")],
  ["no Show", { show: undefined }, copy.server.views.showError],
  ["a Show that is no choice", { show: "7" }, copy.server.views.showError],
  ["a Show that is no number", { show: "lots" }, copy.server.views.showError],
])("%s is a 400", async (_, query, message) => {
  const id = await saveView("contacts", {});
  const params = Object.fromEntries(Object.entries({ show: "5", today, timeZone: "UTC", ...query }).filter((entry): entry is [string, string] => entry[1] !== undefined));
  const response = await inject("GET", `/api/views/${id}/cut?${new URLSearchParams(params)}`);
  expect(response.statusCode).toBe(400);
  expect(response.json().message).toBe(message);
});

test("takes the same statements for two records as for sixty", async () => {
  const recruiter = await optionNamed(testApp, "contact-kinds", "Recruiter");
  const id = await saveView("contacts", { search: "a", group: "kind", filters: [{ field: "followUp", type: "date", op: "after", date: { days: -30 } }] });
  const read = () => inject("GET", cutPath(id, { show: "20" }));
  for (let n = 0; n < 2; n++) await create("contacts", { name: `Ada ${n}`, kind: recruiter, ...followUp("2026-11-27T09:00:00.000Z") });
  const few = await countStatements(read);

  for (let n = 2; n < 60; n++) await create("contacts", { name: `Ada ${n}`, ...(n % 2 && { kind: recruiter }), ...followUp("2026-11-27T09:00:00.000Z") });
  const cut = await cutOf(id, { show: "20" });
  expect(cut.matched).toBe(60);
  expect(cut.groups.flatMap((group) => group.rows)).toHaveLength(20);
  expect(await countStatements(read)).toBe(few);
});

test("a view's cut holds archived records only when the view shows them", async () => {
  await create("organizations", { name: "Acme" });
  const old = await create("organizations", { name: "Bolt" });
  expect((await inject("POST", `/api/entities/organizations/${old.id}/archive`)).statusCode).toBe(200);
  const hiding = await saveView("organizations", {}, "Hiding");
  const showing = await saveView("organizations", { showArchived: true }, "Showing");

  expect(namesIn(await cutOf(hiding))).toEqual(["Acme"]);
  expect(namesIn(await cutOf(showing))).toEqual(["Acme", "Bolt"]);
});
