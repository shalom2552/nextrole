import { copy, type CustomFieldDefinition, type EntityRecord, type SavedView, starterFields } from "@nextrole/shared";
import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import { applications, contacts, mentions, organizations, tasks } from "../db/schema.js";
import { withoutJournal } from "../journal/journal.js";
import { createTestApp, type TestApp } from "../test-app.js";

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

test("Tasks have the To Do view built in, and no All view", async () => {
  const views = (await request("GET", "/api/views?entityType=tasks")).json<SavedView[]>();
  expect(views.map(({ key, name }) => ({ key, name }))).toEqual([{ key: "todo", name: copy.lists.views.todo }]);
  expect(views[0]?.state.filters).toEqual([{ field: "state", type: "fixed", values: ["open"] }]);
});
