import type { EntityRecord, Option } from "@nextrole/shared";
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import { contacts, customFieldDefinitions, mentions, organizations } from "../db/schema.js";
import { withoutJournal } from "../journal/journal.js";
import { createTestApp, type TestApp, whileHeld } from "../test-app.js";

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

const get = (id: string) => request("GET", `/api/entities/applications/${id}`);
const undo = (id: string) => request("POST", `/api/changes/${id}/undo`);

test("work modes start with the defaults", async () => {
  expect((await list("work-modes")).map((option) => option.name)).toEqual(["Onsite", "Hybrid", "Remote"]);
});

test("an Application is named by its Organization, and a create with no Stage starts in the first open one", async () => {
  const acme = await organization("Acme");

  const response = await request("POST", "/api/entities/applications", { organization: acme, role: "Backend engineer" });

  expect(response.statusCode, response.body).toBe(200);
  const { data, change } = response.json();
  expect(change.label).toContain("“Backend engineer, Acme”");
  expect(change.label).toMatch(/added/);
  expect(data.values).toMatchObject({ organization: acme, role: "Backend engineer", stage: stage("Wishlist"), salary: null });
  expect(data.related).toEqual({ [acme]: { id: acme, title: "Acme" } });
  expect((await get(data.id)).json()).toEqual(data);
});

test("the first open Stage is by position, not the seeded one", async () => {
  const acme = await organization("Acme");
  const reordered = stages.map((option) =>
    option.name === "Wishlist" ? { ...option, position: 9 } : option.name === "Declined" ? { ...option, position: 0, extras: { category: "open" } } : option,
  );
  const saved = await request("PUT", "/api/option-lists/stages", {
    options: reordered.toSorted((a, b) => a.position - b.position),
    deleted: [],
    replacements: {},
  });
  expect(saved.statusCode, saved.body).toBe(200);

  try {
    expect((await create({ organization: acme })).values.stage).toBe(stage("Declined"));
  } finally {
    await undo(saved.json().change.id);
  }
});

test("an Application needs an Organization that exists, and its Stage cannot be cleared", async () => {
  const acme = await organization("Acme");

  const none = await request("POST", "/api/entities/applications", { role: "Engineer" });
  expect(none.statusCode).toBe(400);
  expect(none.json().errors).toEqual({ organization: "Organization is required." });

  const gone = await request("POST", "/api/entities/applications", { organization: "0190a1b2-0000-7000-8000-000000000001" });
  expect(gone.statusCode).toBe(409);
  expect(gone.json().message).toMatch(/deleted since/);

  const record = await create({ organization: acme });
  const cleared = await request("PATCH", `/api/entities/applications/${record.id}`, { stage: null, organization: null });
  expect(cleared.statusCode).toBe(400);
  expect(Object.keys(cleared.json().errors)).toEqual(["organization", "stage"]);
});

test("the database refuses an Application with no Organization or Stage, or half a salary", async () => {
  const acme = await organization("Acme");
  const insert = (values: string) =>
    withoutJournal(testApp.database.db, (tx) =>
      tx.execute(sql.raw(`INSERT INTO applications (organization_id, stage_id, salary_amount, salary_period) VALUES (${values})`)),
    );

  await expect(insert(`NULL, '${stage("Applied")}', NULL, NULL`)).rejects.toMatchObject({ cause: { column: "organization_id" } });
  await expect(insert(`'${acme}', NULL, NULL, NULL`)).rejects.toMatchObject({ cause: { column: "stage_id" } });
  await expect(insert(`'${acme}', '${stage("Applied")}', 100, NULL`)).rejects.toMatchObject({ cause: { constraint: "applications_salary_pair" } });
  await expect(insert(`'${acme}', '${stage("Applied")}', 100, 'week'`)).rejects.toMatchObject({
    cause: { constraint: "applications_salary_period_known" },
  });
});

test("a salary reads back as written, and clearing it empties both columns", async () => {
  const acme = await organization("Acme");
  const record = await create({ organization: acme, salary: { amount: 9500.5, period: "month" } });

  expect(record.values.salary).toEqual({ amount: 9500.5, period: "month" });
  expect((await get(record.id)).json().values.salary).toEqual({ amount: 9500.5, period: "month" });

  const cleared = await request("PATCH", `/api/entities/applications/${record.id}`, { salary: null });
  expect(cleared.json().data.values.salary).toBeNull();
  const stored = await testApp.database.db.execute(sql`SELECT salary_amount, salary_period FROM applications WHERE id = ${record.id}`);
  expect(stored.rows).toEqual([{ salary_amount: null, salary_period: null }]);

  const half = await request("PATCH", `/api/entities/applications/${record.id}`, { salary: { amount: 10 } });
  expect(half.statusCode).toBe(400);
});

test("a delete's label names the Application by its role, so two at one Organization tell apart", async () => {
  const acme = await organization("Acme");
  const record = await create({ organization: acme, role: "Designer" });
  const response = await request("DELETE", `/api/entities/applications/${record.id}`);
  expect(response.json().change.label).toContain("“Designer, Acme”");
});

test("moving an Application to another Organization renames it in its label", async () => {
  const acme = await organization("Acme");
  const beta = await organization("Beta");
  const record = await create({ organization: acme });

  const response = await request("PATCH", `/api/entities/applications/${record.id}`, { organization: beta });

  expect(response.statusCode, response.body).toBe(200);
  expect(response.json().change.label).toMatch(/^“Acme” renamed .*“Beta”/);
  expect(response.json().data.related).toEqual({ [beta]: { id: beta, title: "Beta" } });
});

test("the list is ordered by Organization name, ignoring case", async () => {
  const [beta, acme, gamma] = [await organization("beta"), await organization("Acme"), await organization("Gamma")];
  await create({ organization: gamma, role: "C" });
  await create({ organization: beta, role: "B" });
  await create({ organization: acme, role: "A" });

  const response = await request("GET", "/api/entities/applications");

  expect(response.json().map((record: EntityRecord) => record.values.role)).toEqual(["A", "B", "C"]);
});

test("search finds an Application by its role and by its Organization's name", async () => {
  const acme = await organization("Acme");
  const record = await create({ organization: acme, role: "Platform engineer" });
  const search = async (term: string) =>
    (await request("GET", `/api/search?q=${encodeURIComponent(term)}&types=applications`)).json().map((hit: { record: EntityRecord }) => hit.record.id);

  expect(await search("platform")).toEqual([record.id]);
  expect(await search("acm")).toEqual([record.id]);
  expect(await search("nothing")).toEqual([]);
});

test("deleting an Organization deletes its Applications in one change that undo reverses", async () => {
  const acme = await organization("Acme");
  const beta = await organization("Beta");
  const first = await create({ organization: acme, role: "One" });
  const second = await create({ organization: acme, role: "Two" });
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
  const remote = (await list("work-modes")).find((option) => option.name === "Remote")?.id;
  const motto = (await request("POST", "/api/custom-fields", { entityType: "applications", label: "Referral", kind: "text" })).json().data.id;
  const record = await create({
    organization: acme,
    role: "Engineer",
    stage: stage("Interviewing"),
    workMode: remote,
    salary: { amount: 120000, period: "year" },
    posting: "https://acme.example.com/jobs/1",
    source: await channel("Referral"),
    referrer: await contact("Dana"),
    referringOrganization: await organization("Beta"),
    [motto]: "Via Dana",
  });
  expect(record.values).toMatchObject({ referrer: expect.any(String), referringOrganization: expect.any(String) });

  const response = await request("POST", `/api/entities/applications/${record.id}/duplicate`, {});

  expect(response.statusCode, response.body).toBe(200);
  const { data, change } = response.json();
  expect(change.label).toContain("“Engineer, Acme”");
  expect(change.label).toMatch(/duplicated/);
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

async function contact(name: string): Promise<string> {
  const response = await request("POST", "/api/entities/contacts", { name });
  expect(response.statusCode, response.body).toBe(200);
  return response.json().data.id;
}

async function channel(name: string): Promise<string> {
  const found = (await list("source-channels")).find((option) => option.name === name);
  if (!found) throw new Error(`no channel ${name}`);
  return found.id;
}

test("source channels start with the defaults", async () => {
  expect((await list("source-channels")).map((option) => option.name)).toEqual(["Referral", "LinkedIn", "Academy", "Agency", "Direct", "Meetup"]);
});

test("Source, Referred by and Referring organization read back as written, and clear", async () => {
  const [acme, beta] = [await organization("Acme"), await organization("Beta")];
  const dana = await contact("Dana");
  const referral = await channel("Referral");

  const record = await create({ organization: acme, source: referral, referrer: dana, referringOrganization: beta });

  expect(record.values).toMatchObject({ source: referral, referrer: dana, referringOrganization: beta });
  expect(record.related?.[dana]).toEqual({ id: dana, title: "Dana" });
  expect(record.related?.[beta]).toEqual({ id: beta, title: "Beta" });
  expect((await get(record.id)).json()).toEqual(record);

  const cleared = await request("PATCH", `/api/entities/applications/${record.id}`, { source: null, referrer: null, referringOrganization: null });
  expect(cleared.statusCode, cleared.body).toBe(200);
  expect(cleared.json().data.values).toMatchObject({ source: null, referrer: null, referringOrganization: null });
});

test("a referrer that is gone is refused", async () => {
  const acme = await organization("Acme");

  const response = await request("POST", "/api/entities/applications", { organization: acme, referrer: "0190a1b2-0000-7000-8000-000000000001" });

  expect(response.statusCode).toBe(409);
});

test("deleting a referring Contact clears Referred by and keeps the Application, and undo restores it", async () => {
  const acme = await organization("Acme");
  const dana = await contact("Dana");
  const record = await create({ organization: acme, referrer: dana });

  const references = await request("GET", `/api/entities/contacts/${dana}/references`);
  expect(references.json()).toEqual({ removedFrom: 1, deleted: [] });

  const deleted = await request("DELETE", `/api/entities/contacts/${dana}`);
  expect(deleted.statusCode, deleted.body).toBe(200);
  const after = (await get(record.id)).json();
  expect(after.values.referrer).toBeNull();
  expect(after.values.organization).toBe(acme);

  expect((await undo(deleted.json().change.id)).statusCode).toBe(200);
  expect((await get(record.id)).json()).toEqual(record);
});

test("deleting a referring Organization clears Referring organization and keeps the Application, and undo restores it", async () => {
  const [acme, beta] = [await organization("Acme"), await organization("Beta")];
  const record = await create({ organization: acme, referringOrganization: beta });

  const references = await request("GET", `/api/entities/organizations/${beta}/references`);
  expect(references.json()).toEqual({ removedFrom: 1, deleted: [] });

  const deleted = await request("DELETE", `/api/entities/organizations/${beta}`);
  expect(deleted.statusCode, deleted.body).toBe(200);
  expect((await get(record.id)).json().values).toMatchObject({ organization: acme, referringOrganization: null });

  expect((await undo(deleted.json().change.id)).statusCode).toBe(200);
  expect((await get(record.id)).json()).toEqual(record);
});

test("an Application that also names its own Organization as referrer goes with it, and undo restores both", async () => {
  const [acme, beta] = [await organization("Acme"), await organization("Beta")];
  const own = await create({ organization: acme, referringOrganization: acme });
  const other = await create({ organization: beta, referringOrganization: acme });

  const references = await request("GET", `/api/entities/organizations/${acme}/references`);
  expect(references.json()).toEqual({ removedFrom: 1, deleted: [{ type: "applications", count: 1 }] });

  const deleted = await request("DELETE", `/api/entities/organizations/${acme}`);
  expect(deleted.statusCode, deleted.body).toBe(200);
  expect((await get(own.id)).statusCode).toBe(404);
  expect((await get(other.id)).json().values).toMatchObject({ organization: beta, referringOrganization: null });

  expect((await undo(deleted.json().change.id)).statusCode, "undo").toBe(200);
  expect((await get(own.id)).json()).toEqual(own);
  expect((await get(other.id)).json()).toEqual(other);
});

test("deleting a source channel in use needs a replacement, which takes its Applications", async () => {
  const acme = await organization("Acme");
  const [referral, direct] = [await channel("Referral"), await channel("Direct")];
  const record = await create({ organization: acme, source: referral });
  const options = await list("source-channels");
  const kept = options.filter((option) => option.id !== referral);
  const save = (replacements: Record<string, string>) =>
    request("PUT", "/api/option-lists/source-channels", { options: kept, deleted: [referral], replacements });

  const refused = await save({});
  expect(refused.statusCode).toBe(409);
  expect((await get(record.id)).json().values.source).toBe(referral);

  const moved = await save({ [referral]: direct });
  expect(moved.statusCode, moved.body).toBe(200);
  expect((await get(record.id)).json().values.source).toBe(direct);

  expect((await undo(moved.json().change.id)).statusCode).toBe(200);
  expect((await get(record.id)).json().values.source).toBe(referral);
});
