import { copy, deleteRecordsPath, type EntityRecord, exportPath, importPath, type MentionedBy } from "@nextrole/shared";
import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import { applications, blocks, contacts, mentions, notes, organizations, recordLinks, tasks } from "../db/schema.js";
import { withoutJournal } from "../journal/journal.js";
import { countStatements, createTestApp, type TestApp } from "../test-app.js";

let testApp: TestApp;

beforeAll(async () => {
  testApp = await createTestApp();
});

afterAll(async () => {
  await testApp.close();
});

beforeEach(async () => {
  await withoutJournal(testApp.database.db, async (tx) => {
    for (const table of [recordLinks, mentions, tasks, blocks, notes, applications, contacts, organizations]) await tx.delete(table);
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

const get = async (slug: string, id: string) => (await request("GET", `/api/entities/${slug}/${id}`)).json() as EntityRecord;

const undo = async (response: { json: () => { change: { id: string } } }) => {
  const undone = await request("POST", `/api/changes/${response.json().change.id}/undo`, {});
  expect(undone.statusCode, undone.body).toBe(200);
};

async function world() {
  const acme = await create("organizations", { name: "Acme" });
  const backend = await create("applications", { organization: acme.id });
  const dana = await create("contacts", { name: "Dana Levi" });
  const plan = await create("notes", { title: "Plan" });
  return { acme, backend, dana, plan };
}

test("Links keep their order through a reorder, an add and a remove, each one change with one undo", async () => {
  const { acme, backend, dana, plan } = await world();
  const [a, b, c, d] = [
    { type: "organizations", id: acme.id },
    { type: "applications", id: backend.id },
    { type: "contacts", id: dana.id },
    { type: "notes", id: plan.id },
  ];
  const task = await create("tasks", { title: "Prep", links: [a, b] });

  const moved = await request("PATCH", `/api/entities/tasks/${task.id}`, { links: [b, c, a] });
  expect(moved.statusCode, moved.body).toBe(200);
  expect((await get("tasks", task.id)).values.links).toEqual([b, c, a]);

  const swapped = await request("PATCH", `/api/entities/tasks/${task.id}`, { links: [c, d] });
  expect((await get("tasks", task.id)).values.links).toEqual([c, d]);
  expect((await get("tasks", task.id)).related?.[plan.id]?.title).toBe("Plan");

  const unchanged = await request("PATCH", `/api/entities/tasks/${task.id}`, { links: [c, d] });
  expect(unchanged.json().change).toBeNull();

  await undo(swapped);
  expect((await get("tasks", task.id)).values.links).toEqual([b, c, a]);
  await undo(moved);
  expect((await get("tasks", task.id)).values.links).toEqual([a, b]);
});

test("Links refuse a type that is not linkable, a record twice, a record that is gone, and the record itself", async () => {
  const { backend } = await world();
  const block = await create("blocks", { name: "Focus", start: { at: "2026-12-10T09:00:00.000Z", timed: true }, end: "2026-12-10T10:00:00.000Z" });
  const refused = async (links: object) => (await request("POST", "/api/entities/tasks", { title: "Bad", links })).statusCode;

  expect(await refused([{ type: "blocks", id: block.id }])).toBe(400);
  expect(await refused([{ type: "interactions", id: backend.id }])).toBe(400);
  expect(await refused([{ id: backend.id }])).toBe(400);
  expect(await refused([backend.id])).toBe(400);
  const twice = { type: "applications", id: backend.id };
  expect(await refused([twice, twice])).toBe(400);
  expect(await refused([{ type: "contacts", id: "019b0000-0000-7000-8000-000000000000" }])).toBe(409);
  expect(await refused([{ type: "contacts", id: backend.id }])).toBe(409);
  const task = await create("tasks", { title: "Prep" });
  const itself = await request("PATCH", `/api/entities/tasks/${task.id}`, { links: [{ type: "tasks", id: task.id }] });
  expect(itself.statusCode).toBe(400);
  expect(itself.json().message).toBe(copy.server.links.selfLinkError(copy.terms.task));
});

test("deleting a linked record takes it out of every Links, and its undo puts each back in its place", async () => {
  const { acme, backend, dana } = await world();
  const links = [
    { type: "contacts", id: dana.id },
    { type: "applications", id: backend.id },
    { type: "organizations", id: acme.id },
  ];
  const task = await create("tasks", { title: "Prep", links });
  const block = await create("blocks", { name: "Call", links: [links[1]], start: { at: "2026-12-10T09:00:00.000Z", timed: true }, end: "2026-12-10T10:00:00.000Z" });

  const references = (await request("GET", `/api/entities/applications/${backend.id}/references`)).json();
  expect(references.removedFrom).toBe(2);

  const deleted = await request("DELETE", `/api/entities/applications/${backend.id}`);
  expect(deleted.statusCode, deleted.body).toBe(200);
  expect((await get("tasks", task.id)).values.links).toEqual([links[0], links[2]]);
  expect((await get("blocks", block.id)).values.links).toEqual([]);

  await undo(deleted);
  expect((await get("tasks", task.id)).values.links).toEqual(links);
  expect((await get("blocks", block.id)).values.links).toEqual([links[1]]);
});

test("deleting an Organization counts and takes its cascaded Applications out of Links too, and undo brings them back", async () => {
  const { acme, backend } = await world();
  const task = await create("tasks", { title: "Prep", links: [{ type: "applications", id: backend.id }] });
  await create("tasks", {
    title: "Call",
    links: [
      { type: "organizations", id: acme.id },
      { type: "applications", id: backend.id },
    ],
  });
  expect((await request("GET", `/api/entities/organizations/${acme.id}/references`)).json().removedFrom).toBe(2);

  const deleted = await request("DELETE", `/api/entities/organizations/${acme.id}`);
  expect(deleted.statusCode, deleted.body).toBe(200);
  expect((await get("tasks", task.id)).values.links).toEqual([]);

  await undo(deleted);
  expect((await get("tasks", task.id)).values.links).toEqual([{ type: "applications", id: backend.id }]);
});

test("deleting a Task drops its Links rows, and undo brings them back", async () => {
  const { dana } = await world();
  const task = await create("tasks", { title: "Prep", links: [{ type: "contacts", id: dana.id }] });

  const deleted = await request("DELETE", `/api/entities/tasks/${task.id}`);
  expect(deleted.statusCode, deleted.body).toBe(200);
  expect(await testApp.database.db.select().from(recordLinks)).toEqual([]);

  await undo(deleted);
  expect((await get("tasks", task.id)).values.links).toEqual([{ type: "contacts", id: dana.id }]);
});

test("undo of a link fails cleanly once the linked record is gone", async () => {
  const { dana } = await world();
  const task = await create("tasks", { title: "Prep" });
  const linked = await request("PATCH", `/api/entities/tasks/${task.id}`, { links: [{ type: "contacts", id: dana.id }] });
  await request("PATCH", `/api/entities/tasks/${task.id}`, { links: [] });
  await request("DELETE", `/api/entities/contacts/${dana.id}`);

  const relinked = await request("POST", `/api/changes/${linked.json().change.id}/undo`, {});
  expect(relinked.statusCode).toBe(409);
});

test("a linked record lists its holders in Mentioned In, by the Links label", async () => {
  const { dana } = await world();
  const task = await create("tasks", { title: "Thank Dana", links: [{ type: "contacts", id: dana.id }] });

  const mentioned = (await request("GET", `/api/mentions?to=${dana.id}`)).json<MentionedBy[]>();
  expect(mentioned).toEqual([expect.objectContaining({ type: "tasks", id: task.id, via: [copy.records.fields.links] })]);
});

test("a list of Tasks reads their Links in the same statements for 2 as for 20", async () => {
  const { acme, backend, dana } = await world();
  const links = [
    { type: "applications", id: backend.id },
    { type: "contacts", id: dana.id },
    { type: "organizations", id: acme.id },
  ];
  for (const _ of [1, 2]) await create("tasks", { title: "One", links });
  const few = await countStatements(() => request("GET", "/api/entities/tasks"));
  for (const _ of Array.from({ length: 18 })) await create("tasks", { title: "More", links });

  expect(await countStatements(() => request("GET", "/api/entities/tasks"))).toBe(few);
});

test("an export carries Links, an import brings them back, and Delete All Records clears them", async () => {
  const { backend } = await world();
  const task = await create("tasks", { title: "Prep", links: [{ type: "applications", id: backend.id }] });

  const file = (await request("GET", exportPath)).json();
  expect(file.tables.record_links).toEqual([expect.objectContaining({ holder_type: "tasks", holder_id: task.id, field: "links", target_type: "applications", target_id: backend.id, position: 0 })]);
  expect(file.records.tasks).toEqual([expect.objectContaining({ [copy.records.fields.links]: expect.stringContaining("Acme") })]);

  expect((await request("POST", deleteRecordsPath, {})).statusCode).toBe(200);
  expect(await testApp.database.db.select().from(recordLinks)).toEqual([]);

  const imported = await request("POST", importPath, file);
  expect(imported.statusCode, imported.body).toBe(200);
  expect((await get("tasks", task.id)).values.links).toEqual([{ type: "applications", id: backend.id }]);
});
