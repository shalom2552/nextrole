import { copy, type EntityRecord, type Option } from "@nextrole/shared";
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import { contacts, customFieldDefinitions, mentions, organizations } from "../db/schema.js";
import { withoutJournal } from "../journal/journal.js";
import { createTestApp, optionNamed, type TestApp, whileHeld } from "../test-app.js";

let testApp: TestApp;
let stages: Option[];

beforeAll(async () => {
  testApp = await createTestApp();
  stages = await list("stages");
});

afterAll(async () => {
  await testApp.close();
});

beforeEach(async () => {
  await withoutJournal(testApp.database.db, async (tx) => {
    await tx.delete(organizations);
    await tx.delete(contacts);
    await tx.delete(mentions);
    await tx.delete(customFieldDefinitions);
  });
});

function request(method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE", url: string, payload?: object) {
  return testApp.app.inject({ method, url, payload });
}

async function list(slug: string): Promise<Option[]> {
  return (await request("GET", `/api/option-lists/${slug}`)).json();
}

function stage(name: string): string {
  const found = stages.find((option) => option.name === name);
  if (!found) throw new Error(`no stage ${name}`);
  return found.id;
}

async function organization(name: string): Promise<string> {
  const response = await request("POST", "/api/entities/organizations", { name });
  expect(response.statusCode, response.body).toBe(200);
  return response.json().data.id;
}

async function create(values: object): Promise<EntityRecord> {
  const response = await request("POST", "/api/entities/applications", values);
  expect(response.statusCode, response.body).toBe(200);
  return response.json().data;
}

const role = (name: string) => optionNamed(testApp, "roles", name);

const get = (id: string) => request("GET", `/api/entities/applications/${id}`);
const undo = (id: string) => request("POST", `/api/changes/${id}/undo`);

test("an Application is named by its Organization, and a create with no Stage starts in the first open one", async () => {
  const acme = await organization("Acme");
  const backend = await role("Backend engineer");

  const response = await request("POST", "/api/entities/applications", { organization: acme, role: backend });

  expect(response.statusCode, response.body).toBe(200);
  const { data, change } = response.json();
  expect(change.label).toBe(copy.changes.added(copy.terms.application, "Acme · Backend engineer"));
  expect(data.values).toMatchObject({ organization: acme, role: backend, stage: stage("Wishlist") });
  expect(data.related).toEqual({ [acme]: { id: acme, title: "Acme", oneLine: "Acme" } });
  expect((await get(data.id)).json()).toEqual(data);
});

test("the first open Stage is by position, not the seeded one", async () => {
  const acme = await organization("Acme");
  const reordered = stages.map((option) =>
    option.name === "Wishlist" ? { ...option, position: 9 } : option.name === "Rejected" ? { ...option, position: 0, extras: { category: "open" } } : option,
  );
  const saved = await request("PUT", "/api/option-lists/stages", {
    options: reordered.toSorted((a, b) => a.position - b.position),
    deleted: [],
    replacements: {},
  });
  expect(saved.statusCode, saved.body).toBe(200);

  try {
    expect((await create({ organization: acme })).values.stage).toBe(stage("Rejected"));
  } finally {
    await undo(saved.json().change.id);
  }
});

test("an Application needs an Organization that exists, and its Stage cannot be cleared", async () => {
  const acme = await organization("Acme");

  const none = await request("POST", "/api/entities/applications", { role: await role("Engineer") });
  expect(none.statusCode).toBe(400);
  expect(none.json().errors).toEqual({ organization: copy.common.requiredError(copy.terms.organization.title.one) });

  const gone = await request("POST", "/api/entities/applications", { organization: "0190a1b2-0000-7000-8000-000000000001" });
  expect(gone.statusCode).toBe(409);
  expect(gone.json().message).toBe(copy.server.records.relationGoneError);

  const record = await create({ organization: acme });
  const cleared = await request("PATCH", `/api/entities/applications/${record.id}`, { stage: null, organization: null });
  expect(cleared.statusCode).toBe(400);
  expect(Object.keys(cleared.json().errors)).toEqual(["organization", "stage"]);
});

test("the database refuses an Application with no Organization or Stage", async () => {
  const acme = await organization("Acme");
  const insert = (values: string) =>
    withoutJournal(testApp.database.db, (tx) => tx.execute(sql.raw(`INSERT INTO applications (organization_id, stage_id) VALUES (${values})`)));

  await expect(insert(`NULL, '${stage("Applied")}'`)).rejects.toMatchObject({ cause: { column: "organization_id" } });
  await expect(insert(`'${acme}', NULL`)).rejects.toMatchObject({ cause: { column: "stage_id" } });
});

test("a delete's label names the Application by its role, so two at one Organization tell apart", async () => {
  const acme = await organization("Acme");
  const record = await create({ organization: acme, role: await role("Designer") });
  const response = await request("DELETE", `/api/entities/applications/${record.id}`);
  expect(response.json().change.label).toContain("“Acme · Designer”");
});

test("a Role is an option of the Roles list: text is refused, and renaming the option renames the Application", async () => {
  const acme = await organization("Acme");
  expect((await request("POST", "/api/entities/applications", { organization: acme, role: "Engineer" })).statusCode).toBe(400);
  const writer = await role("Writer");
  const record = await create({ organization: acme, role: writer });
  const roles = await list("roles");
  const renamed = roles.map((option) => (option.id === writer ? { ...option, name: "Technical writer" } : option));
  expect((await request("PUT", "/api/option-lists/roles", { options: renamed, deleted: [], replacements: {} })).statusCode).toBe(200);

  const response = await request("DELETE", `/api/entities/applications/${record.id}`);

  expect(response.json().change.label).toContain("“Acme · Technical writer”");
});

test("moving an Application to another Organization renames it in its label", async () => {
  const acme = await organization("Acme");
  const beta = await organization("Beta");
  const record = await create({ organization: acme });

  const response = await request("PATCH", `/api/entities/applications/${record.id}`, { organization: beta });

  expect(response.statusCode, response.body).toBe(200);
  expect(response.json().change.label).toBe(copy.changes.renamed("Acme", "Beta"));
  expect(response.json().data.related).toEqual({ [beta]: { id: beta, title: "Beta", oneLine: "Beta" } });
});

test("the list is ordered by Organization name, ignoring case", async () => {
  const [beta, acme, gamma] = [await organization("beta"), await organization("Acme"), await organization("Gamma")];
  const [a, b, c] = [await role("A"), await role("B"), await role("C")];
  await create({ organization: gamma, role: c });
  await create({ organization: beta, role: b });
  await create({ organization: acme, role: a });

  const response = await request("GET", "/api/entities/applications");

  expect(response.json().map((record: EntityRecord) => record.values.role)).toEqual([a, b, c]);
});

test("search finds an Application by its role and by its Organization's name", async () => {
  const acme = await organization("Acme");
  const record = await create({ organization: acme, role: await role("Platform engineer") });
  const search = async (term: string) =>
    (await request("GET", `/api/search?q=${encodeURIComponent(term)}&types=applications`)).json().map((hit: { record: EntityRecord }) => hit.record.id);

  expect(await search("platform")).toEqual([record.id]);
  expect(await search("acm")).toEqual([record.id]);
  expect(await search("nothing")).toEqual([]);
});

test("deleting an Organization deletes its Applications in one change that undo reverses", async () => {
  const acme = await organization("Acme");
  const beta = await organization("Beta");
  const first = await create({ organization: acme, role: await role("One") });
  const second = await create({ organization: acme, role: await role("Two") });
  const other = await create({ organization: beta });

  const references = await request("GET", `/api/entities/organizations/${acme}/references`);
  expect(references.json()).toEqual({ removedFrom: 0, deleted: [{ type: "applications", count: 2 }] });

  const deleted = await request("DELETE", `/api/entities/organizations/${acme}`);
  expect(deleted.statusCode, deleted.body).toBe(200);
  expect((await get(first.id)).statusCode).toBe(404);
  expect((await get(second.id)).statusCode).toBe(404);
  expect((await get(other.id)).statusCode).toBe(200);

  expect((await undo(deleted.json().change.id)).statusCode).toBe(200);
  expect((await get(first.id)).json()).toEqual(first);
  expect((await get(second.id)).json()).toEqual(second);
});

test("an Organization delete also drops its Applications' mentions and strips relation values naming them, and undo restores both", async () => {
  const acme = await organization("Acme");
  const dana = (await request("POST", "/api/entities/contacts", { name: "Dana" })).json().data.id as string;
  const mention = { type: "doc", content: [{ type: "paragraph", content: [{ type: "mention", attrs: { type: "contacts", id: dana, label: "Dana" } }] }] };
  const record = await create({ organization: acme, notes: mention });
  const field = (await request("POST", "/api/custom-fields", { entityType: "contacts", label: "Applied via", kind: "relation", target: "applications", several: false }))
    .json().data.id as string;
  await request("PATCH", `/api/entities/contacts/${dana}`, { [field]: record.id });
  const mentioning = async () => (await request("GET", `/api/mentions?to=${dana}`)).json().map((found: { id: string }) => found.id);
  const appliedVia = async () => {
    const result = await testApp.database.db.execute(sql`SELECT custom FROM contacts WHERE id = ${dana}`);
    return (result.rows[0] as { custom: Record<string, unknown> }).custom[field];
  };
  expect(await mentioning()).toEqual([record.id]);

  const deleted = await request("DELETE", `/api/entities/organizations/${acme}`);
  expect(deleted.statusCode, deleted.body).toBe(200);
  expect(await mentioning()).toEqual([]);
  expect((await testApp.database.db.execute(sql`SELECT 1 FROM mentions WHERE from_id = ${record.id}`)).rows).toEqual([]);
  expect(await appliedVia()).toBeUndefined();

  expect((await undo(deleted.json().change.id)).statusCode).toBe(200);
  expect(await mentioning()).toEqual([record.id]);
  expect(await appliedVia()).toBe(record.id);
});

test("an Organization's references leave out its own Applications that a custom relation also points at it from", async () => {
  const [acme, beta] = [await organization("Acme"), await organization("Beta")];
  const field = (await request("POST", "/api/custom-fields", { entityType: "applications", label: "Partner", kind: "relation", target: "organizations", several: false }))
    .json().data.id as string;
  await create({ organization: acme, [field]: acme });
  await create({ organization: beta, [field]: acme });

  const references = await request("GET", `/api/entities/organizations/${acme}/references`);

  expect(references.json()).toEqual({ removedFrom: 1, deleted: [{ type: "applications", count: 1 }] });
});

test("an Application's references count what points at it, and nothing is deleted with it", async () => {
  const acme = await organization("Acme");
  const record = await create({ organization: acme });

  expect((await request("GET", `/api/entities/applications/${record.id}/references`)).json()).toEqual({ removedFrom: 0, deleted: [] });
});

test("a duplicate copies the fields and custom values into a new Application in the first open Stage", async () => {
  const acme = await organization("Acme");
  const motto = (await request("POST", "/api/custom-fields", { entityType: "applications", label: "Referral", kind: "text" })).json().data.id;
  const pay = (await request("POST", "/api/custom-fields", { entityType: "applications", label: "Pay", kind: "salary" })).json().data.id;
  const record = await create({
    organization: acme,
    role: await role("Engineer"),
    stage: stage("Interviewing"),
    [motto]: "Via Dana",
    [pay]: { amount: 120000, period: "year" },
  });

  const response = await request("POST", `/api/entities/applications/${record.id}/duplicate`, {});

  expect(response.statusCode, response.body).toBe(200);
  const { data, change } = response.json();
  expect(change.label).toBe(copy.changes.duplicated(copy.terms.application, "Acme · Engineer"));
  expect(data.id).not.toBe(record.id);
  expect(data.values).toEqual({ ...record.values, stage: stage("Wishlist") });
  expect((await get(record.id)).json()).toEqual(record);

  expect((await undo(change.id)).statusCode).toBe(200);
  expect((await get(data.id)).statusCode).toBe(404);
});

test("a type that does not declare duplicate cannot be duplicated", async () => {
  const acme = await organization("Acme");

  const response = await request("POST", `/api/entities/organizations/${acme}/duplicate`, {});

  expect(response.statusCode).toBe(404);
});

// An Organization delete locks its row, then the Applications it cascades to. A write that locked an Application's row
// before holding the Organization it points at would deadlock with it.
test("an Application write racing a delete of its Organization is refused, not a server error", async () => {
  const acme = await organization("Acme");
  const beta = await organization("Beta");
  const record = await create({ organization: acme });
  const moved = await create({ organization: beta });

  const response = await whileHeld(
    testApp.database.db,
    async (tx) => {
      await tx.execute(sql`SET LOCAL deadlock_timeout = '10s'`);
      await tx.execute(sql`SELECT id FROM organizations WHERE id = ${acme} FOR UPDATE`);
    },
    () => request("PATCH", `/api/entities/applications/${moved.id}`, { organization: acme }),
    async (tx) => {
      await tx.execute(sql`DELETE FROM applications WHERE id = ${moved.id}`);
      await tx.execute(sql`DELETE FROM organizations WHERE id = ${acme}`);
    },
  );

  expect(response.statusCode, response.body).toBe(409);
  expect((await get(record.id)).statusCode).toBe(404);
});

