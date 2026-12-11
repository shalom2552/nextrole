import { changeLabel, copy, type CustomFieldDefinition, type EntityRecord, type SavedView, taskType, type UndatedCut, undatedMax, undatedPath } from "@nextrole/shared";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import { applications, contacts, mentions, organizations, tasks } from "../db/schema.js";
import { withoutJournal } from "../journal/journal.js";
import { countStatements, createTestApp, type TestApp } from "../test-app.js";
import { installBuiltInViews } from "../views/built-in.js";
import { savedViews } from "../views/table.js";

let testApp: TestApp;

beforeAll(async () => {
  testApp = await createTestApp();
});

afterAll(async () => {
  await testApp.close();
});

beforeEach(async () => {
  await withoutJournal(testApp.database.db, async (tx) => {
    await tx.delete(tasks);
    await tx.delete(mentions);
    await tx.delete(applications);
    await tx.delete(contacts);
    await tx.delete(organizations);
  });
});

function request(method: "GET" | "POST" | "PATCH" | "DELETE", url: string, payload?: object) {
  return testApp.app.inject({ method, url, payload });
}

async function create(slug: string, values: object): Promise<EntityRecord> {
  const response = await request("POST", `/api/entities/${slug}`, values);
  expect(response.statusCode, response.body).toBe(200);
  return response.json().data;
}

const get = async (id: string) => (await request("GET", `/api/entities/tasks/${id}`)).json() as EntityRecord;

const day = (at: string, timed = false) => ({ at, timed, repeat: "never", days: [], anchor: null });

test("a Task starts open with no day, takes a day with or without a time, and repeats until an end day", async () => {
  const task = await create("tasks", { title: "Send the portfolio" });
  expect(task.values).toMatchObject({ title: "Send the portfolio", day: null, state: "open", notes: null });

  const dated = await request("PATCH", `/api/entities/tasks/${task.id}`, { day: day("2026-12-10T00:00:00.000Z") });
  expect(dated.statusCode, dated.body).toBe(200);
  const timed = await request("PATCH", `/api/entities/tasks/${task.id}`, { day: day("2026-12-10T15:00:00.000Z", true) });
  expect(timed.statusCode, timed.body).toBe(200);
  expect((await get(task.id)).values.day).toEqual(day("2026-12-10T15:00:00.000Z", true));

  const weekly = { ...day("2026-12-10T00:00:00.000Z"), repeat: "weekly", days: [4], until: "2027-01-28" };
  const repeating = await request("PATCH", `/api/entities/tasks/${task.id}`, { day: weekly });
  expect(repeating.statusCode, repeating.body).toBe(200);
  expect((await get(task.id)).values.day).toEqual(weekly);
  const endless = await request("PATCH", `/api/entities/tasks/${task.id}`, { day: { ...weekly, until: null } });
  expect(endless.statusCode, endless.body).toBe(200);
  expect((await get(task.id)).values.day).toEqual({ ...weekly, until: undefined });
});

test("a tick and an untick are one change each, named for the Task, and undo takes each back", async () => {
  const task = await create("tasks", { title: "Thank Dana" });

  const ticked = await request("PATCH", `/api/entities/tasks/${task.id}`, { state: "done" });
  expect(ticked.json().change.label).toBe(copy.records.tasks.markDone("Thank Dana"));
  expect((await request("POST", `/api/changes/${ticked.json().change.id}/undo`, {})).statusCode).toBe(200);
  expect((await get(task.id)).values.state).toBe("open");

  await request("PATCH", `/api/entities/tasks/${task.id}`, { state: "done" });
  const unticked = await request("PATCH", `/api/entities/tasks/${task.id}`, { state: "open" });
  expect(unticked.json().change.label).toBe(copy.records.tasks.markOpen("Thank Dana"));
});

test("marking 3 Tasks done at once is one change, worded as a tick is, and one undo takes all 3 back; one picked Task is worded as its own tick", async () => {
  const picked = [await create("tasks", { title: "One" }), await create("tasks", { title: "Two" }), await create("tasks", { title: "Three" })];

  const marked = await request("PATCH", "/api/entities/tasks", { ids: picked.map((task) => task.id), values: { state: "done" } });
  expect(marked.statusCode).toBe(200);
  expect(marked.json().change.label).toBe("3 Tasks marked done");
  expect((await Promise.all(picked.map((task) => get(task.id)))).map((task) => task.values.state)).toEqual(["done", "done", "done"]);

  expect((await request("POST", `/api/changes/${marked.json().change.id}/undo`, {})).statusCode).toBe(200);
  expect((await Promise.all(picked.map((task) => get(task.id)))).map((task) => task.values.state)).toEqual(["open", "open", "open"]);

  const done = await request("PATCH", "/api/entities/tasks", { ids: picked.map((task) => task.id), values: { state: "done" } });
  const reopened = await request("PATCH", "/api/entities/tasks", { ids: picked.map((task) => task.id), values: { state: "open" } });
  expect([done.statusCode, reopened.json().change.label]).toEqual([200, "3 Tasks marked open"]);
  const one = await request("PATCH", "/api/entities/tasks", { ids: [picked[0]?.id], values: { state: "done" } });
  expect(one.json().change.label).toBe("Task “One” marked done");
  const named = await request("PATCH", "/api/entities/tasks", { ids: picked.map((task) => task.id), values: { title: "Same" } });
  expect(named.json().change.label).toBe(changeLabel.editedCount(3, taskType.labels));
});

test("a Task links to one Application and one Contact through fields of its own, adds no custom fields, and its notes take mentions", async () => {
  expect((await request("GET", "/api/custom-fields?entityType=tasks")).json<CustomFieldDefinition[]>()).toEqual([]);
  const acme = await create("organizations", { name: "Acme" });
  const application = await create("applications", { organization: acme.id });
  const dana = await create("contacts", { name: "Dana Levi" });
  const notes = { type: "doc", content: [{ type: "paragraph", content: [{ type: "mention", attrs: { type: "contacts", id: dana.id, label: "Dana Levi" } }] }] };
  const task = await create("tasks", { title: "Follow up", application: application.id, contact: dana.id, notes });

  expect(task.values).toMatchObject({ application: application.id, contact: dana.id });
  expect((await create("tasks", { title: "Alone" })).values).toMatchObject({ application: null, contact: null });
  const mentioned = (await request("GET", `/api/mentions?to=${dana.id}`)).json<{ type: string; id: string }[]>();
  expect(JSON.stringify(mentioned)).toContain(task.id);
});

test("deleting a Task's Application leaves the Task without it, and undo links it again", async () => {
  const acme = await create("organizations", { name: "Acme" });
  const application = await create("applications", { organization: acme.id });
  const task = await create("tasks", { title: "Send the take-home", application: application.id });

  const deleted = await request("DELETE", `/api/entities/applications/${application.id}`);
  expect(deleted.statusCode, deleted.body).toBe(200);
  expect((await get(task.id)).values.application).toBeNull();

  expect((await request("POST", `/api/changes/${deleted.json().change.id}/undo`, {})).statusCode).toBe(200);
  expect((await get(task.id)).values.application).toBe(application.id);
});

test("archived Tasks leave the list and come back on restore; Search finds a Task by its notes", async () => {
  const task = await create("tasks", { title: "Renew the domain", notes: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "portfolio site" }] }] } });

  const found = (await request("GET", "/api/search?q=portfolio")).json<{ type: string; record: { id: string } }[]>();
  expect(JSON.stringify(found)).toContain(task.id);

  expect((await request("POST", `/api/entities/tasks/${task.id}/archive`, {})).statusCode).toBe(200);
  expect((await request("GET", "/api/entities/tasks")).json<EntityRecord[]>()).toEqual([]);
  expect((await request("GET", "/api/entities/tasks?archived=true")).json<EntityRecord[]>().map((record) => record.id)).toEqual([task.id]);
  expect((await request("POST", `/api/entities/tasks/${task.id}/restore`, {})).statusCode).toBe(200);
  expect((await request("GET", "/api/entities/tasks")).json<EntityRecord[]>().map((record) => record.id)).toEqual([task.id]);
});

test("Tasks open on All, and To Do is a saved view installed once: deleted, a restart does not bring it back", async () => {
  await withoutJournal(testApp.database.db, (tx) => tx.delete(savedViews).where(eq(savedViews.entityType, "tasks")));
  await installBuiltInViews(testApp.database.db);
  await installBuiltInViews(testApp.database.db);
  const views = (await request("GET", "/api/views?entityType=tasks")).json<SavedView[]>();
  expect(views.map(({ key, name }) => ({ key, name }))).toEqual([
    { key: "all", name: copy.lists.views.all },
    { key: null, name: copy.lists.views.todo },
  ]);
  const todo = views[1];
  expect(todo?.state.filters).toEqual([{ field: "state", type: "fixed", values: ["open"] }]);

  expect((await request("DELETE", `/api/views/${todo?.id}`)).statusCode).toBe(200);
  await installBuiltInViews(testApp.database.db);
  expect((await request("GET", "/api/views?entityType=tasks")).json<SavedView[]>().map(({ key }) => key)).toEqual(["all"]);
});

const tasksOf = (slug: string, id: string) => request("GET", `/api/entities/${slug}/${id}/tasks`);

const ids = (response: { json: () => unknown }) => (response.json() as EntityRecord[]).map((record) => record.id).toSorted();

test("an Application's and a Contact's Tasks are the ones whose Application or Contact it is, archived left out", async () => {
  const acme = await create("organizations", { name: "Acme" });
  const [backend, frontend] = [await create("applications", { organization: acme.id }), await create("applications", { organization: acme.id })];
  const dana = await create("contacts", { name: "Dana Levi" });

  const forBackend = await create("tasks", { title: "Send the take-home", application: backend.id, contact: dana.id });
  const forDana = await create("tasks", { title: "Thank Dana", contact: dana.id, state: "done" });
  await create("tasks", { title: "Other one", application: frontend.id });
  const archived = await create("tasks", { title: "Old one", application: backend.id });
  await request("POST", `/api/entities/tasks/${archived.id}/archive`, {});

  const backendTasks = await tasksOf("applications", backend.id);
  expect(backendTasks.statusCode).toBe(200);
  expect(ids(backendTasks)).toEqual([forBackend.id]);
  expect(ids(await tasksOf("contacts", dana.id))).toEqual([forBackend.id, forDana.id].toSorted());
  expect((await tasksOf("applications", backend.id)).json()).toEqual([await get(forBackend.id)]);
  expect((await tasksOf("applications", "00000000-0000-4000-8000-000000000000")).statusCode).toBe(404);
});

test("an Application's Tasks take the same statements for 2 as for 20", async () => {
  const acme = await create("organizations", { name: "Acme" });
  const backend = await create("applications", { organization: acme.id });
  for (const _ of [1, 2]) await create("tasks", { title: "One", application: backend.id });
  const few = await countStatements(() => tasksOf("applications", backend.id));

  for (const _ of Array.from({ length: 18 })) await create("tasks", { title: "More", application: backend.id });
  expect((await tasksOf("applications", backend.id)).json()).toHaveLength(20);

  expect(await countStatements(() => tasksOf("applications", backend.id))).toBe(few);
});

const undated = () => request("GET", undatedPath);

test("Tasks with no day are the open ones, oldest first, archived left out, cut to the newest with the older rest counted, so a Task just added shows", async () => {
  const first = await create("tasks", { title: "Zebra first" });
  const second = await create("tasks", { title: "Apple second" });
  await create("tasks", { title: "Done one", state: "done" });
  await create("tasks", { title: "Dated", day: day("2026-12-10T00:00:00.000Z") });
  const archived = await create("tasks", { title: "Archived" });
  await request("POST", `/api/entities/tasks/${archived.id}/archive`, {});

  const answer = await undated();
  expect(answer.statusCode, answer.body).toBe(200);
  expect(answer.json()).toEqual({
    items: [
      { type: "tasks", id: first.id, title: "Zebra first" },
      { type: "tasks", id: second.id, title: "Apple second" },
    ],
    total: 2,
  });

  const few = await countStatements(undated);
  for (const at of Array.from({ length: undatedMax }, (_, index) => index)) await create("tasks", { title: `More ${at}` });
  const added = await create("tasks", { title: "Just added" });
  const cut = (await undated()).json() as UndatedCut;
  expect(cut.items).toHaveLength(undatedMax);
  expect(cut.items.map((item) => item.title)).toEqual([...Array.from({ length: undatedMax - 1 }, (_, at) => `More ${at + 1}`), "Just added"]);
  expect(cut.items.at(-1)?.id).toBe(added.id);
  expect(cut.items.some((item) => item.id === first.id)).toBe(false);
  expect(cut.total).toBe(undatedMax + 3);
  expect(await countStatements(undated)).toBe(few);
});

test("no Task with no day answers an empty cut", async () => {
  expect((await undated()).json()).toEqual({ items: [], total: 0 });
});
