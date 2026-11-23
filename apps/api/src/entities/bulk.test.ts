import { randomUUID } from "node:crypto";
import { bulkLimit, copy, type EntityRecord, type Option, type StageHistoryEntry } from "@nextrole/shared";
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import { contacts, customFieldDefinitions, mentions, organizations, settings } from "../db/schema.js";
import { withoutJournal } from "../journal/journal.js";
import { createTestApp, type TestApp, whileHeld } from "../test-app.js";

let testApp: TestApp;
let kinds: Option[];
let stages: Option[];
let clock: Date;

const start = new Date("2026-11-18T09:00:00.000Z");

beforeAll(async () => {
  testApp = await createTestApp({ now: () => clock });
  kinds = (await request("GET", "/api/option-lists/organization-kinds")).json();
  stages = (await request("GET", "/api/option-lists/stages")).json();
});

afterAll(async () => {
  await testApp.close();
});

beforeEach(async () => {
  clock = start;
  await withoutJournal(testApp.database.db, async (tx) => {
    await tx.delete(organizations);
    await tx.delete(contacts);
    await tx.delete(customFieldDefinitions);
    await tx.delete(settings);
  });
});

function request(method: "GET" | "POST" | "PATCH" | "DELETE", url: string, payload?: object) {
  return testApp.app.inject({ method, url, payload });
}

const named = (options: Option[], name: string) => {
  const found = options.find((option) => option.name === name);
  if (!found) throw new Error(`no option ${name}`);
  return found.id;
};

async function create(slug: string, values: object): Promise<EntityRecord> {
  const response = await request("POST", `/api/entities/${slug}`, values);
  expect(response.statusCode, response.body).toBe(200);
  return response.json().data;
}

const organization = (name: string, values: object = {}) => create("organizations", { name, ...values });
const get = async (slug: string, id: string) => request("GET", `/api/entities/${slug}/${id}`);
const undoLatest = () => request("POST", "/api/changes/undo-latest", {});
const historyOf = async (id: string) =>
  ((await request("GET", `/api/entities/applications/${id}/stage-history`)).json() as StageHistoryEntry[]).map((entry) => entry.stageId);

async function relationField(entityType: string, target: string, label: string) {
  const response = await request("POST", "/api/custom-fields", { entityType, label, kind: "relation", target, several: false });
  expect(response.statusCode, response.body).toBe(200);
  return response.json().data.id as string;
}

test("setting a value on several records writes each one in one change, and one undo restores them all", async () => {
  const acme = await organization("Acme", { kind: named(kinds, "Employer") });
  const beta = await organization("Beta", { kind: named(kinds, "Course") });

  const response = await request("PATCH", "/api/entities/organizations", { ids: [acme.id, beta.id], values: { kind: named(kinds, "Association") } });

  expect(response.statusCode, response.body).toBe(200);
  const { data, change } = response.json();
  expect(change.label).toBe(copy.changes.changedCount(copy.terms.kind.title.one, 2, copy.terms.organization, "Association"));
  expect((data as EntityRecord[]).map((record) => record.id).sort()).toEqual([acme.id, beta.id].sort());
  for (const record of data as EntityRecord[]) {
    expect(record.values.kind).toBe(named(kinds, "Association"));
    expect((await get("organizations", record.id)).json()).toEqual(record);
  }

  expect((await undoLatest()).statusCode).toBe(200);
  expect((await get("organizations", acme.id)).json()).toEqual(acme);
  expect((await get("organizations", beta.id)).json()).toEqual(beta);
});

test("a set on one record names the record", async () => {
  const acme = await organization("Acme");

  const response = await request("PATCH", "/api/entities/organizations", { ids: [acme.id], values: { kind: named(kinds, "Course") } });

  expect(response.json().change.label).toBe(copy.changes.nowIs(copy.terms.kind.title.one, "Acme", "Course"));
});

test("clearing a value on several records says it was cleared", async () => {
  const acme = await organization("Acme", { kind: named(kinds, "Employer") });
  const beta = await organization("Beta", { kind: named(kinds, "Course") });

  const response = await request("PATCH", "/api/entities/organizations", { ids: [acme.id, beta.id], values: { kind: null } });

  expect(response.statusCode, response.body).toBe(200);
  expect(response.json().change.label).toBe(copy.changes.changedCount(copy.terms.kind.title.one, 2, copy.terms.organization, null));
});

test("moving Applications to a Stage adds a history entry to each, and one undo takes back both entries and Stages", async () => {
  const acme = await organization("Acme");
  const first = await create("applications", { organization: acme.id });
  const second = await create("applications", { organization: acme.id });
  clock = new Date(start.getTime() + 24 * 60 * 60_000);

  const response = await request("PATCH", "/api/entities/applications", { ids: [first.id, second.id], values: { stage: named(stages, "Interviewing") } });

  expect(response.statusCode, response.body).toBe(200);
  expect(response.json().change.label).toBe(copy.changes.changedCount(copy.terms.stage.title.one, 2, copy.terms.application, "Interviewing"));
  expect(await historyOf(first.id)).toEqual([named(stages, "Interviewing"), first.values.stage]);
  expect(await historyOf(second.id)).toEqual([named(stages, "Interviewing"), second.values.stage]);

  expect((await undoLatest()).statusCode).toBe(200);
  expect(await historyOf(first.id)).toEqual([first.values.stage]);
  expect(await historyOf(second.id)).toEqual([second.values.stage]);
  expect((await get("applications", first.id)).json()).toEqual(first);
  expect((await get("applications", second.id)).json()).toEqual(second);
});

test("a bulk Stage move answers each record with its Applied date", async () => {
  const acme = await organization("Acme");
  const first = await create("applications", { organization: acme.id });
  const second = await create("applications", { organization: acme.id, stage: named(stages, "Applied") });
  clock = new Date(start.getTime() + 24 * 60 * 60_000);

  const response = await request("PATCH", "/api/entities/applications", { ids: [first.id, second.id], values: { stage: named(stages, "Interviewing") } });

  expect(response.statusCode, response.body).toBe(200);
  const applied = Object.fromEntries((response.json().data as EntityRecord[]).map((record) => [record.id, record.values.applied]));
  expect(applied).toEqual({ [first.id]: clock.toISOString(), [second.id]: start.toISOString() });
});

test("a bulk Stage move inside the merge window replaces each newest entry, and one undo puts both back", async () => {
  const acme = await organization("Acme");
  const first = await create("applications", { organization: acme.id });
  const second = await create("applications", { organization: acme.id });

  const response = await request("PATCH", "/api/entities/applications", { ids: [first.id, second.id], values: { stage: named(stages, "Interviewing") } });

  expect(response.statusCode, response.body).toBe(200);
  expect(await historyOf(first.id)).toEqual([named(stages, "Interviewing")]);
  expect(await historyOf(second.id)).toEqual([named(stages, "Interviewing")]);

  expect((await undoLatest()).statusCode).toBe(200);
  expect(await historyOf(first.id)).toEqual([first.values.stage]);
  expect(await historyOf(second.id)).toEqual([second.values.stage]);
  expect((await get("applications", first.id)).json()).toEqual(first);
  expect((await get("applications", second.id)).json()).toEqual(second);
});

test("a record deleted since is skipped, and a set where every record is gone writes no change", async () => {
  const acme = await organization("Acme");
  const gone = randomUUID();

  const response = await request("PATCH", "/api/entities/organizations", { ids: [gone, acme.id], values: { kind: named(kinds, "Course") } });

  expect(response.statusCode, response.body).toBe(200);
  expect((response.json().data as EntityRecord[]).map((record) => record.id)).toEqual([acme.id]);
  expect(response.json().change.label).toBe(copy.changes.nowIs(copy.terms.kind.title.one, "Acme", "Course"));

  const none = await request("PATCH", "/api/entities/organizations", { ids: [gone], values: { kind: named(kinds, "Course") } });
  expect(none.statusCode, none.body).toBe(200);
  expect(none.json()).toEqual({ data: [], change: null });
});

test("a set on the most records whose notes name many records writes them all", async () => {
  const [targets, records] = await withoutJournal(testApp.database.db, async (tx) => [
    await tx
      .insert(organizations)
      .values(Array.from({ length: 33 }, (_, index) => ({ name: `Target ${index}` })))
      .returning({ id: organizations.id }),
    await tx
      .insert(contacts)
      .values(Array.from({ length: bulkLimit }, (_, index) => ({ name: `Contact ${index}` })))
      .returning({ id: contacts.id }),
  ]);
  const notes = {
    type: "doc",
    content: [{ type: "paragraph", content: targets.map(({ id }) => ({ type: "mention", attrs: { type: "organizations", id, label: "x" } })) }],
  };

  const response = await request("PATCH", "/api/entities/contacts", { ids: records.map(({ id }) => id), values: { notes } });

  expect(response.statusCode, response.body).toBe(200);
  const mentionCount = async () => (await testApp.database.db.select({ id: mentions.id }).from(mentions)).length;
  expect(await mentionCount()).toBe(33 * bulkLimit);
}, 30_000);

test("an option deleted since refuses the whole set and writes nothing", async () => {
  const acme = await organization("Acme", { kind: named(kinds, "Employer") });
  const beta = await organization("Beta", { kind: named(kinds, "Employer") });

  const response = await request("PATCH", "/api/entities/organizations", { ids: [acme.id, beta.id], values: { kind: randomUUID() } });

  expect(response.statusCode).toBe(409);
  expect((await get("organizations", acme.id)).json()).toEqual(acme);
  expect((await get("organizations", beta.id)).json()).toEqual(beta);
});

test("an invalid value is refused at its field", async () => {
  const acme = await organization("Acme");

  const response = await request("PATCH", "/api/entities/organizations", { ids: [acme.id], values: { name: "" } });

  expect(response.statusCode).toBe(400);
  expect(response.json().errors).toHaveProperty("name");
});

test("an empty list, too many records, or ids that are not record ids are refused", async () => {
  const tooMany = Array.from({ length: bulkLimit + 1 }, () => randomUUID());
  for (const ids of [[], tooMany, ["acme"], undefined]) {
    for (const [method, url] of [
      ["PATCH", "/api/entities/organizations"],
      ["POST", "/api/entities/organizations/delete"],
      ["POST", "/api/entities/organizations/references"],
    ] as const) {
      const response = await request(method, url, { ids, values: {} });
      expect(response.statusCode, `${method} ${url} ${JSON.stringify(ids)?.slice(0, 40)}`).toBe(400);
      expect(response.json().message).toEqual(expect.any(String));
    }
  }
});

test("bulk routes on an unknown type are not found", async () => {
  const ids = [randomUUID()];
  expect((await request("PATCH", "/api/entities/nothing", { ids, values: {} })).statusCode).toBe(404);
  expect((await request("POST", "/api/entities/nothing/delete", { ids })).statusCode).toBe(404);
  expect((await request("POST", "/api/entities/nothing/references", { ids })).statusCode).toBe(404);
});

test("deleting several Organizations takes their Applications too, in one change one undo brings back", async () => {
  const acme = await organization("Acme");
  const beta = await organization("Beta");
  const other = await organization("Other");
  const applications = [await create("applications", { organization: acme.id }), await create("applications", { organization: beta.id })];
  const kept = await create("applications", { organization: other.id });

  const response = await request("POST", "/api/entities/organizations/delete", { ids: [acme.id, beta.id, randomUUID()] });

  expect(response.statusCode, response.body).toBe(200);
  const { data, change } = response.json();
  expect(change.label).toBe(copy.changes.deletedCount(2, copy.terms.organization));
  expect((data as EntityRecord[]).map((record) => record.id).sort()).toEqual([acme.id, beta.id].sort());
  for (const record of [acme, beta]) expect((await get("organizations", record.id)).statusCode).toBe(404);
  for (const record of applications) expect((await get("applications", record.id)).statusCode).toBe(404);
  expect((await get("applications", kept.id)).statusCode).toBe(200);

  expect((await undoLatest()).statusCode).toBe(200);
  expect((await get("organizations", acme.id)).json()).toEqual(acme);
  expect((await get("organizations", beta.id)).json()).toEqual(beta);
  for (const record of applications) expect((await get("applications", record.id)).json()).toEqual(record);
});

test("deleting one record through the bulk route names it", async () => {
  const acme = await organization("Acme");

  const response = await request("POST", "/api/entities/organizations/delete", { ids: [acme.id] });

  expect(response.json().change.label).toBe(copy.changes.deleted(copy.terms.organization, "Acme"));
});

test("a bulk delete strips relation values naming any of the records, and undo puts them back", async () => {
  const acme = await organization("Acme");
  const beta = await organization("Beta");
  const field = await relationField("contacts", "organizations", "Met at");
  const dana = await create("contacts", { name: "Dana", [field]: acme.id });
  const noa = await create("contacts", { name: "Noa", [field]: beta.id });

  const response = await request("POST", "/api/entities/organizations/delete", { ids: [acme.id, beta.id] });

  expect(response.statusCode, response.body).toBe(200);
  expect((await get("contacts", dana.id)).json().values[field]).toBeNull();
  expect((await get("contacts", noa.id)).json().values[field]).toBeNull();
  expect((await undoLatest()).statusCode).toBe(200);
  expect((await get("contacts", dana.id)).json()).toEqual(dana);
  expect((await get("contacts", noa.id)).json()).toEqual(noa);
});

test("a set's references count each dependent once, and leave out records of the set pointing at each other", async () => {
  const acme = await organization("Acme");
  const partner = await relationField("organizations", "organizations", "Partner");
  const beta = await organization("Beta", { [partner]: acme.id });
  await organization("Gamma", { [partner]: acme.id });
  const backer = await relationField("applications", "organizations", "Backer");
  await create("applications", { organization: acme.id, [backer]: beta.id });
  await create("applications", { organization: beta.id });

  const response = await request("POST", "/api/entities/organizations/references", { ids: [acme.id, beta.id] });

  expect(response.statusCode, response.body).toBe(200);
  expect(response.json()).toEqual({ removedFrom: 1, deleted: [{ type: "applications", count: 2 }] });
});

test("a bulk delete takes the Applications it cascades to in id order", async () => {
  const later = await organization("Later");
  const earlier = await organization("Earlier");
  const first = await create("applications", { organization: earlier.id });
  const second = await create("applications", { organization: later.id });

  const response = await whileHeld(
    testApp.database.db,
    async (tx) => {
      await tx.execute(sql`SET LOCAL deadlock_timeout = '10s'`);
      await tx.execute(sql`SELECT id FROM applications WHERE id = ${first.id} FOR UPDATE`);
    },
    () => request("POST", "/api/entities/organizations/delete", { ids: [later.id, earlier.id] }),
    (tx) => tx.execute(sql`SELECT id FROM applications WHERE id = ${second.id} FOR UPDATE`),
  );

  expect(response.statusCode, response.body).toBe(200);
  for (const record of [first, second]) expect((await get("applications", record.id)).statusCode).toBe(404);
});

test("a set's references count a Contact linked to two of its Organizations once per link", async () => {
  const acme = await organization("Acme");
  const beta = await organization("Beta");
  const dana = await create("contacts", { name: "Dana" });
  for (const organizationId of [acme.id, beta.id]) {
    const linked = await request("POST", "/api/links/contact-organizations", { contactId: dana.id, organizationId });
    expect(linked.statusCode, linked.body).toBe(200);
  }

  const response = await request("POST", "/api/entities/organizations/references", { ids: [acme.id, beta.id] });

  expect(response.statusCode, response.body).toBe(200);
  expect(response.json()).toEqual({ removedFrom: 2, deleted: [] });
});
