import { type CustomFieldDefinition, copy, type EntityRecord, type MentionedBy } from "@nextrole/shared";
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import { contacts, mentions, organizations } from "../db/schema.js";
import { withoutJournal } from "../journal/journal.js";
import { createTestApp, optionNamed, type TestApp } from "../test-app.js";

let testApp: TestApp;

beforeAll(async () => {
  testApp = await createTestApp();
});

afterAll(async () => {
  await testApp.close();
});

beforeEach(async () => {
  await withoutJournal(testApp.database.db, async (tx) => {
    await tx.delete(mentions);
    await tx.delete(contacts);
    await tx.delete(organizations);
  });
});

function request(method: "GET" | "POST" | "PATCH" | "DELETE", path: string, payload?: object) {
  return testApp.app.inject({ method, url: path, payload });
}

async function create(slug: string, values: object): Promise<EntityRecord> {
  const response = await request("POST", `/api/entities/${slug}`, values);
  expect(response.statusCode, response.body).toBe(200);
  return response.json().data;
}

function notes(...targets: EntityRecord[]) {
  const nodes = targets.map((target) => ({
    type: "mention",
    attrs: { type: target.values.kinds === undefined ? "organizations" : "contacts", id: target.id, label: "x" },
  }));
  return { type: "doc", content: [{ type: "paragraph", content: nodes }] };
}

async function mentionedBy(id: string): Promise<MentionedBy[]> {
  const response = await request("GET", `/api/mentions?to=${id}`);
  expect(response.statusCode, response.body).toBe(200);
  return response.json();
}

const titles = async (id: string) => (await mentionedBy(id)).map((row) => row.title);

test("a Block mentioning a record gives its start as its subtitle, so two parts of a split series tell apart", async () => {
  const dana = await create("contacts", { name: "Dana" });
  const at = (day: string) => ({ at: `${day}T09:00:00.000Z`, timed: true, repeat: "daily", days: [], anchor: null });
  await create("blocks", { name: "Calls", start: at("2026-12-01"), end: "2026-12-01T10:00:00.000Z", notes: notes(dana) });
  await create("blocks", { name: "Calls", start: at("2026-12-14"), end: "2026-12-14T10:00:00.000Z", notes: notes(dana) });

  const rows = await mentionedBy(dana.id);
  expect(rows.map((row) => row.subtitle).toSorted()).toEqual(["2026-12-01T09:00:00.000Z", "2026-12-14T09:00:00.000Z"]);
});

test("create records the mentions, sorted by title ignoring case", async () => {
  const acme = await create("organizations", { name: "Acme" });
  await create("contacts", { name: "dana", notes: notes(acme) });
  await create("organizations", { name: "Beta", notes: notes(acme) });
  await create("contacts", { name: "Zed", notes: notes(acme) });

  expect(await mentionedBy(acme.id)).toEqual([
    { type: "organizations", id: expect.any(String), title: "Beta", subtitle: null, via: [], archived: false },
    { type: "contacts", id: expect.any(String), title: "dana", subtitle: null, via: [], archived: false },
    { type: "contacts", id: expect.any(String), title: "Zed", subtitle: null, via: [], archived: false },
  ]);
});

test("a mention names an Application by its Organization with its role under it, as its link rows do", async () => {
  const acme = await create("organizations", { name: "Acme" });
  await create("applications", { organization: acme.id, role: await optionNamed(testApp, "roles", "Engineer"), notes: notes(acme) });
  expect(await mentionedBy(acme.id)).toEqual([{ type: "applications", id: expect.any(String), title: "Acme", subtitle: "Engineer", via: [], archived: false }]);
});

test("a record a relation field names lists the record holding it with the field's label, once even when also mentioned, until the value goes", async () => {
  await request("POST", "/api/custom-fields", { entityType: "applications", label: "Agency", kind: "relation", target: "organizations", several: false });
  const fields: CustomFieldDefinition[] = (await request("GET", "/api/custom-fields?entityType=applications")).json();
  const field = (label: string) => fields.find((definition) => definition.label === label)?.id as string;
  const acme = await create("organizations", { name: "Acme" });
  const harbor = await create("organizations", { name: "Harbor" });
  const dana = await create("contacts", { name: "Dana" });
  const application = await create("applications", {
    organization: acme.id,
    role: await optionNamed(testApp, "roles", "Engineer"),
    [field(copy.starter.fields.referrer)]: dana.id,
    [field("Agency")]: harbor.id,
    notes: notes(harbor),
  });
  const row = { type: "applications", id: application.id, title: "Acme", subtitle: "Engineer", archived: false };

  expect(await mentionedBy(dana.id)).toEqual([{ ...row, via: [copy.starter.fields.referrer] }]);
  expect(await mentionedBy(harbor.id)).toEqual([{ ...row, via: ["Agency"] }]);

  await request("PATCH", `/api/entities/applications/${application.id}`, { [field(copy.starter.fields.referrer)]: null });
  expect(await mentionedBy(dana.id)).toEqual([]);
});

test("update adds and removes mentions by diff", async () => {
  const acme = await create("organizations", { name: "Acme" });
  const globex = await create("organizations", { name: "Globex" });
  const dana = await create("contacts", { name: "Dana", notes: notes(acme) });

  await request("PATCH", `/api/entities/contacts/${dana.id}`, { notes: notes(acme, globex) });
  expect(await titles(acme.id)).toEqual(["Dana"]);
  expect(await titles(globex.id)).toEqual(["Dana"]);

  await request("PATCH", `/api/entities/contacts/${dana.id}`, { notes: notes(globex) });
  expect(await titles(acme.id)).toEqual([]);
  expect(await titles(globex.id)).toEqual(["Dana"]);

  await request("PATCH", `/api/entities/contacts/${dana.id}`, { name: "Dana L" });
  expect(await titles(globex.id)).toEqual(["Dana L"]);

  await request("PATCH", `/api/entities/contacts/${dana.id}`, { notes: null });
  expect(await titles(globex.id)).toEqual([]);
});

test("setting notes on several records diffs each record's mentions, and one undo puts them back", async () => {
  const acme = await create("organizations", { name: "Acme" });
  const globex = await create("organizations", { name: "Globex" });
  const dana = await create("contacts", { name: "Dana", notes: notes(acme) });
  const eli = await create("contacts", { name: "Eli", notes: notes(globex) });

  const response = await request("PATCH", "/api/entities/contacts", { ids: [dana.id, eli.id], values: { notes: notes(acme) } });

  expect(response.statusCode, response.body).toBe(200);
  expect(await titles(acme.id)).toEqual(["Dana", "Eli"]);
  expect(await titles(globex.id)).toEqual([]);
  expect((await request("POST", "/api/changes/undo-latest", {})).statusCode).toBe(200);
  expect(await titles(acme.id)).toEqual(["Dana"]);
  expect(await titles(globex.id)).toEqual(["Eli"]);
});

test("a record mentioning itself is skipped", async () => {
  const acme = await create("organizations", { name: "Acme" });
  await request("PATCH", `/api/entities/organizations/${acme.id}`, { notes: notes(acme) });

  expect(await mentionedBy(acme.id)).toEqual([]);
});

test("a record whose relation field names itself is skipped", async () => {
  const field = (await request("POST", "/api/custom-fields", { entityType: "contacts", label: "Mentor", kind: "relation", target: "contacts", several: false })).json().data;
  const dana = await create("contacts", { name: "Dana" });
  await request("PATCH", `/api/entities/contacts/${dana.id}`, { [field.id]: dana.id });

  expect(await mentionedBy(dana.id)).toEqual([]);
});

test("deleting the source removes its mentions, and undo restores them", async () => {
  const acme = await create("organizations", { name: "Acme" });
  const dana = await create("contacts", { name: "Dana", notes: notes(acme) });

  const deleted = await request("DELETE", `/api/entities/contacts/${dana.id}`);
  expect(deleted.statusCode, deleted.body).toBe(200);
  expect(await testApp.database.db.select().from(mentions)).toEqual([]);
  expect(await mentionedBy(acme.id)).toEqual([]);

  const undone = await request("POST", "/api/changes/undo-latest");
  expect(undone.statusCode, undone.body).toBe(200);
  expect(await titles(acme.id)).toEqual(["Dana"]);
});

test("deleting the target keeps the rows pointing at it", async () => {
  const acme = await create("organizations", { name: "Acme" });
  await create("contacts", { name: "Dana", notes: notes(acme) });

  await request("DELETE", `/api/entities/organizations/${acme.id}`);

  expect(await testApp.database.db.select().from(mentions)).toHaveLength(1);
});

test("a record mentioned by more records than one statement can name still lists them all", async () => {
  const acme = await create("organizations", { name: "Acme" });
  await create("contacts", { name: "Dana", notes: notes(acme) });
  await withoutJournal(testApp.database.db, (tx) =>
    tx.execute(sql`INSERT INTO mentions (from_type, from_id, to_type, to_id) SELECT 'contacts', gen_random_uuid(), 'organizations', ${acme.id} FROM generate_series(1, 70000)`),
  );

  expect(await titles(acme.id)).toEqual(["Dana"]);
});

const someId = "33333333-3333-4333-8333-333333333333";

test.each(["", "?to=nope", "?to=", `?to=${someId}&to=${someId}`])("GET /api/mentions%s is a 400", async (query) => {
  expect((await request("GET", `/api/mentions${query}`)).statusCode).toBe(400);
});

test("a mention whose id is not a record id stores no row", async () => {
  const acme = await create("organizations", { name: "Acme" });
  const doc = notes(acme);
  doc.content[0]?.content.push({ type: "mention", attrs: { type: "organizations", id: "not-an-id", label: "x" } });

  await create("contacts", { name: "Dana", notes: doc });

  expect(await titles(acme.id)).toEqual(["Dana"]);
  expect(await testApp.database.db.select().from(mentions)).toHaveLength(1);
});
