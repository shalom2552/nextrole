import { applicationType, builtInViews, contactType, copy, defaultListState, interactionType, noteType, organizationType, viewNameTaken } from "@nextrole/shared";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import { customFieldDefinitions } from "../custom-fields/table.js";
import { withoutJournal } from "../journal/journal.js";
import { createTestApp, type TestApp } from "../test-app.js";
import { installBuiltInViews } from "./built-in.js";
import { savedViews } from "./table.js";

let testApp: TestApp;
let freshApplicationViews: unknown;

beforeAll(async () => {
  testApp = await createTestApp();
  freshApplicationViews = (await testApp.app.inject({ method: "GET", url: "/api/views?entityType=applications" })).json();
});

afterAll(async () => {
  await testApp.close();
});

beforeEach(async () => {
  await withoutJournal(testApp.database.db, async (tx) => {
    await tx.delete(savedViews);
    await tx.delete(customFieldDefinitions);
  });
  await installBuiltInViews(testApp.database.db);
});

const inject = (method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE", url: string, payload?: object) => testApp.app.inject({ method, url, payload });

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

const filtered = {
  ...defaultListState(organizationType),
  filters: [
    { field: "kind", type: "options", ids: [uuid(1)] },
    { field: uuid(2), type: "number", op: "between", from: null, to: 5 },
    { field: uuid(3), type: "date", op: "between", from: "2024-01-01", to: null },
    { field: uuid(4), type: "date", op: "between", from: { days: -3 }, to: { days: 0 } },
  ],
  group: "location",
  columns: ["kind"],
};

async function create(name: string, entityType: string = organizationType.slug, state: object = defaultListState(organizationType)) {
  return inject("POST", "/api/views", { entityType, name, state });
}

const listAll = async (entityType: string = organizationType.slug) => (await inject("GET", `/api/views?entityType=${entityType}`)).json();

const list = async (entityType: string = organizationType.slug) => (await listAll(entityType)).filter((view: { key: string | null }) => view.key === null);

test("a view is created, listed, renamed, saved into and deleted, each as one change", async () => {
  const created = await create("Mine");
  expect(created.statusCode).toBe(200);
  const view = created.json().data;
  expect(view).toMatchObject({ entityType: "organizations", name: "Mine", state: defaultListState(organizationType) });
  expect(created.json().change.label).toBe(copy.changes.added(copy.terms.view, "Mine"));
  await create("Second");
  expect((await list()).map((one: { name: string }) => one.name)).toEqual(["Mine", "Second"]);
  expect(await list(contactType.slug)).toEqual([]);

  const renamed = await inject("PATCH", `/api/views/${view.id}`, { name: "Ours" });
  expect(renamed.json().data.name).toBe("Ours");
  expect(renamed.json().change.label).toBe(copy.changes.renamed("Mine", "Ours"));

  const saved = await inject("PATCH", `/api/views/${view.id}`, { state: filtered });
  expect(saved.json().data.state).toEqual(filtered);
  expect(saved.json().change.label).toBe(copy.changes.edited(copy.terms.view, "Ours"));

  const deleted = await inject("DELETE", `/api/views/${view.id}`);
  expect(deleted.json().data.name).toBe("Ours");
  expect(deleted.json().change.label).toBe(copy.changes.deleted(copy.terms.view, "Ours"));
  expect((await list()).map((one: { name: string }) => one.name)).toEqual(["Second"]);
});

test("a name is unique within its type whatever the case", async () => {
  await create("Mine");
  const again = await create("MINE");
  expect(again.statusCode).toBe(409);
  expect(again.json().errors).toEqual({ name: expect.any(String) });
  expect((await create("mine", contactType.slug, defaultListState(contactType))).statusCode).toBe(200);

  const other = (await create("Other")).json().data;
  const renamed = await inject("PATCH", `/api/views/${other.id}`, { name: "mINE" });
  expect(renamed.statusCode).toBe(409);
  expect(renamed.json().errors).toEqual({ name: expect.any(String) });
  expect((await inject("PATCH", `/api/views/${other.id}`, { name: "OTHER" })).json().data.name).toBe("OTHER");
});

test("a bad type, name or state answers 400", async () => {
  expect((await create("Mine", "nope")).statusCode).toBe(400);
  expect((await create(" ")).json().errors).toEqual({ name: expect.any(String) });
  const bad = await create("Mine", organizationType.slug, { page: 2 });
  expect(bad.statusCode).toBe(400);
  expect(bad.json().errors).toEqual({ state: expect.any(String) });
  expect((await create("Mine", organizationType.slug, { filters: [{ field: "kind", type: "options", ids: [] }] })).statusCode).toBe(400);

  const view = (await create("Mine")).json().data;
  expect((await inject("PATCH", `/api/views/${view.id}`, { state: { sort: { field: "name", direction: "up" } } })).statusCode).toBe(400);
  expect((await inject("PATCH", `/api/views/${view.id}`, { entityType: "contacts" })).statusCode).toBe(400);
  expect((await inject("GET", "/api/views")).statusCode).toBe(400);
  const unknown = await inject("GET", "/api/views?entityType=nope");
  expect(unknown.statusCode).toBe(400);
  expect(unknown.json().message).toBe(copy.server.unknownRecordTypeError("nope"));
  expect((await inject("PATCH", `/api/views/${uuid(9)}`, { name: "x" })).statusCode).toBe(404);
  expect((await inject("DELETE", "/api/views/nope")).statusCode).toBe(404);
});

test("a state with filters, one-ended ranges, days from today and fields that do not exist round-trips unchanged", async () => {
  const view = (await create("Mine", organizationType.slug, filtered)).json().data;
  expect(view.state).toEqual(filtered);
  expect((await list())[0].state).toEqual(filtered);
});

test("a view naming a field keeps it through the field's delete and its undo", async () => {
  const field = (await inject("POST", "/api/custom-fields", { entityType: "organizations", label: "Score", kind: "number" })).json().data;
  const state = {
    ...filtered,
    filters: [{ field: field.id, type: "number", op: "gt", value: 3 }],
    sort: { field: field.id, direction: "desc" },
    columns: [field.id],
  };
  await create("Scored", organizationType.slug, state);

  const deleted = await inject("DELETE", `/api/custom-fields/${field.id}`);
  expect((await list())[0].state).toEqual(state);
  expect((await inject("POST", `/api/changes/${deleted.json().change.id}/undo`)).statusCode).toBe(200);
  expect((await list())[0].state).toEqual(state);
});

test("a patch that changes nothing records no change", async () => {
  const view = (await create("Mine", organizationType.slug, filtered)).json().data;
  const reordered = { columns: filtered.columns, group: filtered.group, viewType: "table", sort: filtered.sort, filters: filtered.filters, search: "acme" };
  const response = await inject("PATCH", `/api/views/${view.id}`, { name: "Mine", state: reordered });
  expect(response.statusCode).toBe(200);
  expect(response.json().change).toBeNull();
  expect(response.json().data.updatedAt).toBe(view.updatedAt);
});

test("undo takes back a create, a rename, a save and a delete", async () => {
  const undo = async (response: { json: () => { change: { id: string } } }) => expect((await inject("POST", `/api/changes/${response.json().change.id}/undo`)).statusCode).toBe(200);

  const created = await create("Mine");
  const view = created.json().data;
  const renamed = await inject("PATCH", `/api/views/${view.id}`, { name: "Ours" });
  const saved = await inject("PATCH", `/api/views/${view.id}`, { state: filtered });
  const deleted = await inject("DELETE", `/api/views/${view.id}`);

  await undo(deleted);
  expect(await list()).toEqual([{ ...view, name: "Ours", state: filtered, updatedAt: expect.any(String) }]);
  await undo(saved);
  expect((await list())[0].state).toEqual(defaultListState(organizationType));
  await undo(renamed);
  expect((await list())[0].name).toBe("Mine");
  await undo(created);
  expect(await list()).toEqual([]);
});

test("undoing a delete after another view took the name, in any case, is refused with why", async () => {
  const view = (await create("Remote")).json().data;
  const deleted = await inject("DELETE", `/api/views/${view.id}`);
  await create("remote");

  const undo = await inject("POST", `/api/changes/${deleted.json().change.id}/undo`);
  expect(undo.statusCode).toBe(409);
  expect(undo.json().message).toContain(viewNameTaken);
  expect((await list()).map(({ name }: { name: string }) => name)).toEqual(["remote"]);
});

test("undoing a rename after another view took the old name is refused with why", async () => {
  const view = (await create("Remote")).json().data;
  const renamed = await inject("PATCH", `/api/views/${view.id}`, { name: "Away" });
  await create("REMOTE");

  const undo = await inject("POST", `/api/changes/${renamed.json().change.id}/undo`);
  expect(undo.statusCode).toBe(409);
  expect(undo.json().message).toContain(viewNameTaken);
  expect((await list()).map(({ name }: { name: string }) => name)).toEqual(["Away", "REMOTE"]);
});

test("creates of one name at once make one view; the rest are refused at the name", async () => {
  const answers = await Promise.all(Array.from({ length: 5 }, () => create("Same")));
  expect(answers.map(({ statusCode }) => statusCode).toSorted()).toEqual([200, 409, 409, 409, 409]);
  for (const answer of answers.filter(({ statusCode }) => statusCode === 409)) expect(answer.json().errors).toEqual({ name: viewNameTaken });
  expect(await list()).toHaveLength(1);
});

test("a name typed in either Unicode form is stored in one, and taken once", async () => {
  const created = await create("Cafe\u0301");
  expect(created.json().data.name).toBe("Caf\u00e9");
  expect((await create("CAF\u00c9")).statusCode).toBe(409);
  expect((await create("\u0421af\u00e9")).statusCode).toBe(200);
});

test("a view keeps no search", async () => {
  const view = (await create("Mine", organizationType.slug, { ...filtered, search: " acme corp  " })).json().data;
  expect(view.state.search).toBe("");
});

test("a patch that renames and saves a state is labeled as an edit of the view by its new name", async () => {
  const view = (await create("Mine")).json().data;
  const both = await inject("PATCH", `/api/views/${view.id}`, { name: "Ours", state: filtered });
  expect(both.json().change.label).toBe(copy.changes.edited(copy.terms.view, "Ours"));
  const nameOnly = await inject("PATCH", `/api/views/${view.id}`, { name: "Theirs", state: filtered });
  expect(nameOnly.json().change.label).toBe(copy.changes.renamed("Ours", "Theirs"));
});

test("a stored view from an older list state still reads, losing only what it cannot read", async () => {
  const stored = {
    ...filtered,
    archived: "hide",
    filters: [
      filtered.filters[0],
      { field: "founded", type: "date", op: "around", date: "2024-01-01" },
      { field: uuid(5), type: "date", op: "on", date: { days: 7, unit: "week" } },
      filtered.filters[3],
    ],
    viewType: "gallery",
  };
  await withoutJournal(testApp.database.db, (tx) => tx.insert(savedViews).values({ entityType: "organizations", name: "Old", state: stored }));

  const [view] = await list();
  expect(view.state).toEqual({ ...filtered, filters: [filtered.filters[0], filtered.filters[3]], viewType: "table" });
  const [row] = await testApp.database.db.select().from(savedViews).where(eq(savedViews.name, "Old"));
  expect(row?.state).toEqual(stored);
});

const pipeline = builtInViews.find((view) => view.key === "pipeline");

const pipelineView = async () => {
  const views = await listAll(applicationType.slug);
  return views.find((view: { key: string | null }) => view.key === "pipeline");
};

test("a fresh database has two Applications views, the Pipeline, a kanban by Stage, and All", () => {
  const stamps = { id: expect.any(String), createdAt: expect.any(String), updatedAt: expect.any(String) };
  expect(freshApplicationViews).toEqual([
    { ...stamps, entityType: "applications", key: "all", name: copy.lists.views.all, state: defaultListState(applicationType) },
    { ...stamps, entityType: "applications", key: "pipeline", name: copy.terms.pipeline.title, state: { ...defaultListState(applicationType), viewType: "kanban", group: "stage" } },
  ]);
  expect(pipeline?.state).toEqual((freshApplicationViews as { state: unknown }[])[1]?.state);
});

test("every record type with view tabs has its All view, and Notes has none", async () => {
  for (const type of [organizationType, contactType, applicationType, interactionType]) {
    expect((await listAll(type.slug)).filter((view: { key: string | null }) => view.key === "all")).toHaveLength(1);
  }
  expect(await listAll(noteType.slug)).toEqual([]);
});

test("a view the user makes has no key, and a draft naming one is refused", async () => {
  expect((await create("Mine")).json().data.key).toBeNull();
  const keyed = await inject("POST", "/api/views", { entityType: "applications", name: "Mine", state: {}, key: "mine" });
  expect(keyed.statusCode).toBe(400);
  expect(keyed.json().errors).toEqual({ key: expect.any(String) });
  expect((await inject("PATCH", `/api/views/${(await pipelineView()).id}`, { key: null })).statusCode).toBe(400);
});

test("starting again adds no second Pipeline and records no change", async () => {
  const before = await listAll(applicationType.slug);
  const mine = await create("Mine", applicationType.slug, defaultListState(applicationType));
  await testApp.database.migrate();
  await testApp.database.migrate();
  expect(await listAll(applicationType.slug)).toEqual([...before, mine.json().data]);

  const undone = await inject("POST", "/api/changes/undo-latest", {});
  expect(undone.json().undone.id).toBe(mine.json().change.id);
  expect(await listAll(applicationType.slug)).toEqual(before);
});

test("the Pipeline can't be deleted, and stays", async () => {
  const view = await pipelineView();
  const deleted = await inject("DELETE", `/api/views/${view.id}`);
  expect(deleted.statusCode).toBe(409);
  expect(deleted.json()).toEqual({ message: copy.lists.views.builtInKept("deleted") });
  expect(await pipelineView()).toEqual(view);
});

test("the Pipeline can't be renamed, in any case, and a patch keeping its name is no rename", async () => {
  const view = await pipelineView();
  for (const name of ["Board", "PIPELINE"]) {
    const renamed = await inject("PATCH", `/api/views/${view.id}`, { name, state: { ...view.state, search: "acme" } });
    expect(renamed.statusCode).toBe(409);
    expect(renamed.json()).toEqual({ message: copy.lists.views.builtInKept("renamed"), errors: { name: copy.lists.views.builtInKept("renamed") } });
  }
  expect(await pipelineView()).toEqual(view);
  const same = await inject("PATCH", `/api/views/${view.id}`, { name: view.name });
  expect(same.statusCode).toBe(200);
  expect(same.json().change).toBeNull();
});

test("saving into the Pipeline is one change, and its undo puts the state back", async () => {
  const view = await pipelineView();
  const state = { ...view.state, sort: { field: "role", direction: "asc" } };
  const saved = await inject("PATCH", `/api/views/${view.id}`, { state });
  expect(saved.statusCode).toBe(200);
  expect(saved.json().data).toMatchObject({ key: "pipeline", name: view.name, state });
  expect(saved.json().change.label).toBe(copy.changes.edited(copy.terms.view, view.name));

  expect((await inject("POST", `/api/changes/${saved.json().change.id}/undo`, {})).statusCode).toBe(200);
  expect((await pipelineView()).state).toEqual(view.state);
});

test("the Pipeline saves its hidden columns, Hide Empty and card fields, and refuses each when unreadable with its own words", async () => {
  const view = await pipelineView();
  const state = { ...view.state, hiddenColumns: [uuid(4), "~none"], hideEmpty: true, cardFields: ["role", uuid(5)] };
  const saved = await inject("PATCH", `/api/views/${view.id}`, { state });
  expect(saved.statusCode).toBe(200);
  expect((await pipelineView()).state).toEqual(state);

  const refusals = await Promise.all(
    [{ hiddenColumns: "x" }, { hideEmpty: "yes" }, { cardFields: [1] }].map(async (bad) => {
      const refused = await inject("PATCH", `/api/views/${view.id}`, { state: { ...state, ...bad } });
      expect(refused.statusCode).toBe(400);
      return refused.json().errors.state;
    }),
  );
  expect(new Set(refusals).size).toBe(3);
  expect((await pipelineView()).state).toEqual(state);
});

test("a user view may take the Pipeline's name, once, and the Pipeline still saves", async () => {
  const mine = await create("Pipeline", applicationType.slug, defaultListState(applicationType));
  expect(mine.statusCode).toBe(200);
  const again = await create("PIPELINE", applicationType.slug, defaultListState(applicationType));
  expect(again.statusCode).toBe(409);
  expect(again.json().errors).toEqual({ name: viewNameTaken });

  const other = (await create("Other", applicationType.slug, defaultListState(applicationType))).json().data;
  expect((await inject("PATCH", `/api/views/${other.id}`, { name: "pipeline" })).statusCode).toBe(409);

  const view = await pipelineView();
  const saved = await inject("PATCH", `/api/views/${view.id}`, { name: view.name, state: { ...view.state, search: "acme" } });
  expect(saved.statusCode).toBe(200);
  expect(saved.json().data.state.search).toBe("");
});

test("the Pipeline installs beside a user view of its name, and only once", async () => {
  await withoutJournal(testApp.database.db, (tx) => tx.delete(savedViews));
  const mine = (await create("Pipeline", applicationType.slug, defaultListState(applicationType))).json().data;

  await installBuiltInViews(testApp.database.db);
  await installBuiltInViews(testApp.database.db);

  const views = await listAll(applicationType.slug);
  expect(views).toHaveLength(builtInViews.filter((view) => view.entityType === applicationType.slug).length + 1);
  expect(views).toContainEqual(mine);
  expect(views.filter((view: { key: string | null }) => view.key === "pipeline")).toHaveLength(1);
});

test("undoing a delete of a user view named like the Pipeline puts it back", async () => {
  const mine = (await create("Pipeline", applicationType.slug, defaultListState(applicationType))).json().data;
  const deleted = await inject("DELETE", `/api/views/${mine.id}`);
  expect((await inject("POST", `/api/changes/${deleted.json().change.id}/undo`, {})).statusCode).toBe(200);
  expect(await list(applicationType.slug)).toContainEqual(mine);
});

const order = (ids: string[], entityType: string = applicationType.slug) => inject("PUT", "/api/views/order", { entityType, ids });

const named = (views: { name: string; key: string | null }[]) => views.filter((view) => view.key !== "pipeline").map((view) => view.name);

test("views take the order given, All included, in one Undo, and a new one goes last", async () => {
  await create("One");
  await create("Two");
  const before = await listAll();
  const [all, one, two] = before;
  expect(named(before)).toEqual([all.name, "One", "Two"]);
  expect(all.key).toBe("all");

  const moved = await order([two.id, all.id, one.id], organizationType.slug);
  expect(moved.statusCode, moved.body).toBe(200);
  expect(named(moved.json().data)).toEqual(["Two", all.name, "One"]);
  expect(moved.json().change.label).toBe("Organization views reordered");
  expect(await listAll()).toEqual(moved.json().data);
  expect((await order([two.id, all.id, one.id], organizationType.slug)).json().change).toBeNull();

  const three = (await create("Three")).json();
  expect(named(await listAll())).toEqual(["Two", all.name, "One", "Three"]);
  await inject("POST", `/api/changes/${three.change.id}/undo`, {});
  expect((await inject("POST", `/api/changes/${moved.json().change.id}/undo`, {})).statusCode).toBe(200);
  expect(await listAll()).toEqual(before);
});

test("an order must name every tab once and nothing else; the Pipeline is no tab", async () => {
  const mine = (await create("Mine", applicationType.slug, defaultListState(applicationType))).json().data;
  const all = (await listAll(applicationType.slug)).find((view: { key: string | null }) => view.key === "all");
  const pipeline = await pipelineView();
  expect((await order([mine.id, all.id])).statusCode).toBe(200);
  for (const ids of [[mine.id], [mine.id, mine.id], [mine.id, all.id, pipeline.id], [mine.id, uuid(9)]]) {
    const refused = await order(ids);
    expect(refused.statusCode).toBe(409);
    expect(refused.json().message).toBe(copy.lists.views.orderStale);
  }
  expect((await order(["nope"])).json().errors).toEqual({ ids: copy.lists.views.orderError });
  expect((await order([], "nope")).statusCode).toBe(400);
});
