import { randomUUID } from "node:crypto";
import { copy, type CustomFieldDefinition, type EntityRecord, goalWeekQuery, type GoalWeek, type Option, type UserOptionList } from "@nextrole/shared";
import { and, eq, notInArray } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import { customFieldDefinitions, tasks, taskTicks } from "../db/schema.js";
import { withoutJournal } from "../journal/journal.js";
import { countStatements, createTestApp, type TestApp } from "../test-app.js";

type ListField = CustomFieldDefinition & { kind: "list" };

const words = copy.starter;
const [toDo, inProgress, waiting, doneName] = words.lists.taskStatuses.options;

let testApp: TestApp;
let status: ListField;
let priority: ListField;
let statusOptions: Option[];

const request = (method: "GET" | "POST" | "PATCH" | "PUT" | "DELETE", url: string, payload?: object) => testApp.app.inject({ method, url, payload });

async function answer<T>(method: "GET" | "POST" | "PATCH" | "PUT" | "DELETE", url: string, payload?: object): Promise<T> {
  const response = await request(method, url, payload);
  expect(response.statusCode, response.body).toBe(200);
  return response.json();
}

const fieldsOfTasks = () => answer<CustomFieldDefinition[]>("GET", "/api/custom-fields?entityType=tasks");

async function listField(label: string): Promise<ListField> {
  const found = (await fieldsOfTasks()).find((field) => field.label === label);
  if (found?.kind !== "list") throw new Error(`no Tasks list field ${label}`);
  return found;
}

function option(name: string | undefined): string {
  const found = statusOptions.find((candidate) => candidate.name === name);
  if (!found) throw new Error(`no status ${name}`);
  return found.id;
}

const done = () => option(doneName);

beforeAll(async () => {
  testApp = await createTestApp();
  status = await listField(words.fields.progress);
  priority = await listField(words.fields.priority);
  statusOptions = await answer<Option[]>("GET", `/api/option-lists/${status.list}`);
});

afterAll(async () => {
  await testApp.close();
});

beforeEach(async () => {
  await withoutJournal(testApp.database.db, async (tx) => {
    await tx.delete(tasks);
    await tx.delete(taskTicks);
    await tx.delete(customFieldDefinitions).where(and(eq(customFieldDefinitions.entityType, "tasks"), notInArray(customFieldDefinitions.id, [status.id, priority.id])));
    await tx
      .update(customFieldDefinitions)
      .set({ label: status.label, settings: { list: status.list, several: false, done: done() } })
      .where(eq(customFieldDefinitions.id, status.id));
    await tx
      .update(customFieldDefinitions)
      .set({ settings: { list: priority.list, several: false } })
      .where(eq(customFieldDefinitions.id, priority.id));
  });
});

const create = async (values: object) => (await answer<{ data: EntityRecord }>("POST", "/api/entities/tasks", values)).data;
const patch = (id: string, values: object) => answer<{ data: EntityRecord; change: { id: string } }>("PATCH", `/api/entities/tasks/${id}`, values);
const get = async (id: string) => (await answer<EntityRecord>("GET", `/api/entities/tasks/${id}`)).values;
const undo = (change: { id: string }) => answer("POST", `/api/changes/${change.id}/undo`, {});
const shown = (values: EntityRecord["values"]) => ({ state: values.state, status: values[status.id] ?? null });

test("a fresh install has a Progress field on Tasks, out of the table, whose Done marks a Task done", async () => {
  expect(statusOptions.map((found) => found.name)).toEqual(words.lists.taskStatuses.options);
  expect(status).toMatchObject({ entityType: "tasks", several: false, showInTable: false, done: done() });
  const lists = await answer<UserOptionList[]>("GET", "/api/option-lists");
  expect(lists.find((list) => list.id === status.list)?.title).toBe(words.lists.taskStatuses.title);
});

test("choosing Done in Progress ticks the Task, another status or none unticks it, and undo takes each back whole", async () => {
  const task = await create({ title: "Send the CV" });

  const picked = await patch(task.id, { [status.id]: done() });
  expect(shown(picked.data.values)).toEqual({ state: "done", status: done() });
  await undo(picked.change);
  expect(shown(await get(task.id))).toEqual({ state: "open", status: null });

  await patch(task.id, { [status.id]: done() });
  expect(shown((await patch(task.id, { [status.id]: option(inProgress) })).data.values)).toEqual({ state: "open", status: option(inProgress) });
  await patch(task.id, { [status.id]: done() });
  expect(shown((await patch(task.id, { [status.id]: null })).data.values)).toEqual({ state: "open", status: null });
});

test("a tick sets Progress to Done, and an untick empties it only on a Task at Done", async () => {
  const atDone = await create({ title: "Thank Dana" });
  const ticked = await patch(atDone.id, { state: "done" });
  expect(shown(ticked.data.values)).toEqual({ state: "done", status: done() });
  await undo(ticked.change);
  expect(shown(await get(atDone.id))).toEqual({ state: "open", status: null });

  await patch(atDone.id, { state: "done" });
  expect(shown((await patch(atDone.id, { state: "open" })).data.values)).toEqual({ state: "open", status: null });

  const started = await create({ title: "Draft the cover letter", [status.id]: option(inProgress) });
  expect(shown((await patch(started.id, { state: "open" })).data.values)).toEqual({ state: "open", status: option(inProgress) });
});

test("a write that sends both the tick and Progress keeps each as sent", async () => {
  const task = await create({ title: "Book the train" });

  expect(shown((await patch(task.id, { state: "done", [status.id]: option(waiting) })).data.values)).toEqual({ state: "done", status: option(waiting) });
  expect(shown((await patch(task.id, { state: "open", [status.id]: done() })).data.values)).toEqual({ state: "open", status: done() });
});

test("a new Task at Done starts done, a new done Task starts at Done, and a new Task at To Do starts open", async () => {
  expect(shown((await create({ title: "One", [status.id]: done() })).values)).toEqual({ state: "done", status: done() });
  expect(shown((await create({ title: "Two", state: "done" })).values)).toEqual({ state: "done", status: done() });
  expect(shown((await create({ title: "Three", [status.id]: option(toDo) })).values)).toEqual({ state: "open", status: option(toDo) });
});

const bulk = (ids: readonly string[], values: object) => request("PATCH", "/api/entities/tasks", { ids, values });

async function tasksNamed(n: number, values: object = {}) {
  const made: string[] = [];
  for (const index of Array.from({ length: n }, (_, at) => at)) made.push((await create({ title: `Task ${index}`, ...values })).id);
  return made;
}

test("Tasks ticked together all show Done, Done chosen for several ticks them all, and an untick empties only those at Done", async () => {
  const [first, second] = await tasksNamed(2);
  const started = (await create({ title: "Started", [status.id]: option(inProgress) })).id;
  const picked = [first, second, started] as string[];

  expect((await bulk(picked, { state: "done" })).statusCode).toBe(200);
  expect(await Promise.all(picked.map(async (id) => shown(await get(id))))).toEqual(picked.map(() => ({ state: "done", status: done() })));

  await patch(started, { state: "open", [status.id]: option(inProgress) });
  expect((await bulk(picked, { state: "open" })).statusCode).toBe(200);
  expect(await Promise.all(picked.map(async (id) => (await get(id))[status.id] ?? null))).toEqual([null, null, option(inProgress)]);

  expect((await bulk(picked, { [status.id]: done() })).statusCode).toBe(200);
  expect(await Promise.all(picked.map(async (id) => (await get(id)).state))).toEqual(["done", "done", "done"]);
});

test("ticking, unticking and choosing Done for many Tasks take the same statements for 2 as for 20", async () => {
  const few = await tasksNamed(2, { [status.id]: option(inProgress) });
  const many = await tasksNamed(20, { [status.id]: option(inProgress) });
  for (const values of [{ state: "done" }, { state: "open" }, { [status.id]: done() }, { [status.id]: option(waiting) }]) {
    const forFew = await countStatements(() => bulk(few, values));
    expect(await countStatements(() => bulk(many, values)), JSON.stringify(values)).toBe(forFew);
  }
});

test("a Task ticked through Progress counts toward the week's Tasks done, and unticked through Progress no longer does", async () => {
  const day = new Date().toISOString().slice(0, 10);
  const tasksDone = async () => (await answer<GoalWeek>("GET", goalWeekQuery({ day, timeZone: "UTC", weekStart: "monday" }))).counts.tasksDone;
  const task = await create({ title: "Apply to Acme" });

  await patch(task.id, { [status.id]: done() });
  expect(await tasksDone()).toBe(1);
  await patch(task.id, { [status.id]: option(toDo) });
  expect(await tasksDone()).toBe(0);
});

test("with the Done option deleted, Progress and the tick no longer move each other, and nothing is refused", async () => {
  const kept = statusOptions.filter((found) => found.id !== done()).map(({ id, name, color }) => ({ id, name, color }));
  const deleted = await answer<{ change: { id: string } }>("PUT", `/api/option-lists/${status.list}`, { options: kept, deleted: [done()], replacements: {} });

  const ticked = await create({ title: "Ticked", state: "done" });
  expect(shown(ticked.values)).toEqual({ state: "done", status: null });
  expect(shown((await patch(ticked.id, { [status.id]: option(waiting) })).data.values)).toEqual({ state: "done", status: option(waiting) });
  expect(shown((await patch(ticked.id, { state: "open" })).data.values)).toEqual({ state: "open", status: option(waiting) });

  await undo(deleted.change);
});

const patchField = (id: string, body: object) => request("PATCH", `/api/custom-fields/${id}`, body);

async function patchAsPreviewed(id: string, body: object) {
  const { lost } = await answer<{ lost: unknown[] }>("POST", `/api/custom-fields/${id}/preview`, body);
  return answer<{ data: CustomFieldDefinition; change: { id: string; label: string } }>("PATCH", `/api/custom-fields/${id}`, { ...body, lost });
}

const listOf = async (field: ListField) => (await listField(field.label)) as ListField;

test("Marks Done takes one option of the field's own list, only on a Tasks field with Allow Multiple off", async () => {
  const errors = copy.fields.errors;
  const refused = async (response: Awaited<ReturnType<typeof request>>, message: string) => {
    expect(response.statusCode, response.body).toBe(400);
    expect(response.json().errors).toEqual({ done: message });
  };
  const high = (await answer<Option[]>("GET", `/api/option-lists/${priority.list}`))[0]?.id;

  await refused(await patchField(status.id, { done: randomUUID() }), errors.doneOption);
  await refused(await patchField(status.id, { done: doneName }), errors.doneOption);
  await refused(await patchField(priority.id, { done: done() }), errors.doneOption);
  await refused(await patchField(status.id, { several: true, done: done() }), errors.doneSeveral);
  await refused(await request("POST", "/api/custom-fields", { entityType: "applications", label: "Ranked", kind: "list", list: priority.list, several: false, done: high }), errors.doneTasksOnly);
  await refused(await request("POST", "/api/custom-fields", { entityType: "tasks", label: "Phase", kind: "list", list: { new: "Phases" }, several: false, done: high }), errors.doneOption);
  expect((await listOf(status)).done).toBe(done());

  const made = await answer<{ data: CustomFieldDefinition }>("POST", "/api/custom-fields", { entityType: "tasks", label: "Ranked", kind: "list", list: priority.list, several: false, done: high });
  expect(made.data).toMatchObject({ done: high });
  expect((await listOf(status)).done).toBeUndefined();
});

test("only one Tasks field marks done: choosing it on another clears it on the first, in one change that undo takes back", async () => {
  const high = (await answer<Option[]>("GET", `/api/option-lists/${priority.list}`))[0]?.id as string;

  const chosen = await patchAsPreviewed(priority.id, { done: high });
  expect(chosen.data).toMatchObject({ done: high });
  expect(chosen.change.label).toBe(copy.changes.changed(copy.fields.settings.done, priority.label));
  expect((await listOf(status)).done).toBeUndefined();
  const task = await create({ title: "Call back", state: "done" });
  expect(task.values[priority.id]).toBe(high);
  expect(task.values[status.id] ?? null).toBeNull();

  await answer("DELETE", `/api/entities/tasks/${task.id}`);
  await undo(chosen.change);
  expect((await listOf(status)).done).toBe(done());
  expect((await listOf(priority)).done).toBeUndefined();

  const cleared = await patchAsPreviewed(status.id, { done: null });
  expect((await listOf(status)).done).toBeUndefined();
  expect(cleared.change.label).toBe(copy.changes.set(copy.fields.settings.done, status.label, copy.changes.settingValue.none));
});

test("a rename keeps Marks Done; turning on Allow Multiple or changing the list ends it, and ticked Tasks stay ticked", async () => {
  const task = await create({ title: "Send the portfolio", [status.id]: done() });

  await patchAsPreviewed(status.id, { label: "Progress" });
  expect((await listField("Progress")).done).toBe(done());

  await patchAsPreviewed(status.id, { several: true });
  expect((await listField("Progress")).done).toBeUndefined();
  expect((await get(task.id)).state).toBe("done");

  await patchAsPreviewed(status.id, { several: false, done: done() });
  await patchAsPreviewed(status.id, { list: priority.list });
  expect((await listField("Progress")).done).toBeUndefined();
  expect((await get(task.id)).state).toBe("done");
});
