import { changeLabel, copy, type CustomFieldDefinition, type EntityRecord, type SavedView, starterFields, taskType } from "@nextrole/shared";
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

test("a Task starts open with no day, takes a day with or without a time, and refuses a repeat", async () => {
  const task = await create("tasks", { title: "Send the portfolio" });
  expect(task.values).toMatchObject({ title: "Send the portfolio", day: null, state: "open", notes: null });

  const dated = await request("PATCH", `/api/entities/tasks/${task.id}`, { day: day("2026-12-10T00:00:00.000Z") });
  expect(dated.statusCode, dated.body).toBe(200);
  const timed = await request("PATCH", `/api/entities/tasks/${task.id}`, { day: day("2026-12-10T15:00:00.000Z", true) });
  expect(timed.statusCode, timed.body).toBe(200);
  expect((await get(task.id)).values.day).toEqual(day("2026-12-10T15:00:00.000Z", true));

  const repeating = await request("PATCH", `/api/entities/tasks/${task.id}`, { day: { ...day("2026-12-10T00:00:00.000Z"), repeat: "weekly", days: [4] } });
  expect(repeating.statusCode).toBe(400);
  expect(repeating.json().errors).toEqual({ day: copy.fields.reminder.noRepeat(copy.records.tasks.day) });
});

test("a tick and an untick are one change each, named for the Task, and undo takes each back", async () => {
  const task = await create("tasks", { title: "Thank Dana" });

  const ticked = await request("PATCH", `/api/entities/tasks/${task.id}`, { state: "done" });
  expect(ticked.json().change.label).toBe(copy.records.tasks.markDone("Thank Dana"));
  expect((await request("POST", `/api/changes/${ticked.json().change.id}/undo`, {})).statusCode).toBe(200);
  expect((await get(task.id)).values.state).toBe("open");

  await request("PATCH", `/api/entities/tasks/${task.id}`, { state: "done" });
  const unticked = await request("PATCH", `/api/entities/tasks/${task.id}`, { state: "open" });
  expect(unticked.json().change.label).toBe(copy.records.tasks.markNotDone("Thank Dana"));
});

test("marking 3 Tasks done at once is one change, saying what Status is now, and one undo takes all 3 back", async () => {
  const picked = [await create("tasks", { title: "One" }), await create("tasks", { title: "Two" }), await create("tasks", { title: "Three" })];

  const marked = await request("PATCH", "/api/entities/tasks", { ids: picked.map((task) => task.id), values: { state: "done" } });
  expect(marked.statusCode).toBe(200);
  expect(marked.json().change.label).toBe(changeLabel.changedCount({ text: copy.records.tasks.state, user: false }, 3, taskType.labels, copy.optionLists.fixed.reminderStates.done));
  expect((await Promise.all(picked.map((task) => get(task.id)))).map((task) => task.values.state)).toEqual(["done", "done", "done"]);

  expect((await request("POST", `/api/changes/${marked.json().change.id}/undo`, {})).statusCode).toBe(200);
  expect((await Promise.all(picked.map((task) => get(task.id)))).map((task) => task.values.state)).toEqual(["open", "open", "open"]);
});

test("a Task links to one Application and one Contact through its starter fields, and its notes take mentions", async () => {
  const fields = (await request("GET", "/api/custom-fields?entityType=tasks")).json<CustomFieldDefinition[]>();
  expect(fields.map(({ label, kind }) => ({ label, kind }))).toEqual(starterFields.tasks.map(({ label, kind }) => ({ label, kind })));
  const [applicationField, contactField] = fields;
  if (!applicationField || !contactField) throw new Error("No starter fields.");

  const acme = await create("organizations", { name: "Acme" });
  const application = await create("applications", { organization: acme.id });
  const dana = await create("contacts", { name: "Dana Levi" });
  const notes = { type: "doc", content: [{ type: "paragraph", content: [{ type: "mention", attrs: { type: "contacts", id: dana.id, label: "Dana Levi" } }] }] };
  const task = await create("tasks", { title: "Follow up", [applicationField.id]: application.id, [contactField.id]: dana.id, notes });

  expect(task.values).toMatchObject({ [applicationField.id]: application.id, [contactField.id]: dana.id });
  const mentioned = (await request("GET", `/api/mentions?to=${dana.id}`)).json<{ type: string; id: string }[]>();
  expect(JSON.stringify(mentioned)).toContain(task.id);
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

test("an Application's and a Contact's Tasks come through every Task field that points at them, archived left out", async () => {
  const [applicationField, contactField] = (await request("GET", "/api/custom-fields?entityType=tasks")).json<CustomFieldDefinition[]>();
  if (!applicationField || !contactField) throw new Error("No starter fields.");
  const extra = (await request("POST", "/api/custom-fields", { entityType: "tasks", label: "Also for", kind: "relation", target: "applications", several: true })).json().data.id as string;
  const acme = await create("organizations", { name: "Acme" });
  const [backend, frontend] = [await create("applications", { organization: acme.id }), await create("applications", { organization: acme.id })];
  const dana = await create("contacts", { name: "Dana Levi" });

  const starter = await create("tasks", { title: "Send the take-home", [applicationField.id]: backend.id });
  const throughExtra = await create("tasks", { title: "Ask about the team", [extra]: [frontend.id, backend.id] });
  const forDana = await create("tasks", { title: "Thank Dana", [contactField.id]: dana.id, state: "done" });
  await create("tasks", { title: "Other one", [applicationField.id]: frontend.id });
  const archived = await create("tasks", { title: "Old one", [applicationField.id]: backend.id });
  await request("POST", `/api/entities/tasks/${archived.id}/archive`, {});

  const backendTasks = await tasksOf("applications", backend.id);
  expect(backendTasks.statusCode).toBe(200);
  expect(ids(backendTasks)).toEqual([starter.id, throughExtra.id].toSorted());
  expect(ids(await tasksOf("contacts", dana.id))).toEqual([forDana.id]);
  expect((await tasksOf("contacts", dana.id)).json()).toEqual([await get(forDana.id)]);
  expect((await tasksOf("applications", "00000000-0000-4000-8000-000000000000")).statusCode).toBe(404);

  await request("DELETE", `/api/custom-fields/${extra}`);
});

test("an Application's Tasks take the same statements for 2 as for 20", async () => {
  const [applicationField] = (await request("GET", "/api/custom-fields?entityType=tasks")).json<CustomFieldDefinition[]>();
  if (!applicationField) throw new Error("No starter fields.");
  const acme = await create("organizations", { name: "Acme" });
  const backend = await create("applications", { organization: acme.id });
  for (const _ of [1, 2]) await create("tasks", { title: "One", [applicationField.id]: backend.id });
  const few = await countStatements(() => tasksOf("applications", backend.id));

  for (const _ of Array.from({ length: 18 })) await create("tasks", { title: "More", [applicationField.id]: backend.id });
  expect((await tasksOf("applications", backend.id)).json()).toHaveLength(20);

  expect(await countStatements(() => tasksOf("applications", backend.id))).toBe(few);
});
