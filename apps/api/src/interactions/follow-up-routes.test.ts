import { randomUUID } from "node:crypto";
import { bulkLimit, copy, type EntityRecord, type FollowUp, type FollowUpWritten, followUpsPath, type NotificationList, type WaitingRows } from "@nextrole/shared";
import { sql } from "drizzle-orm";
import pg from "pg";
import { afterAll, beforeAll, beforeEach, expect, test, vi } from "vitest";
import { contacts, interactions, notificationStates, organizations, settings } from "../db/schema.js";
import { withoutJournal } from "../journal/journal.js";
import { createTestApp, type TestApp, whileHeld } from "../test-app.js";

let testApp: TestApp;
let clock: Date;

const start = new Date("2026-11-23T12:00:00.000Z");
const iso = (day: number, hour = 12) => new Date(Date.UTC(2026, 10, day, hour)).toISOString();

beforeAll(async () => {
  testApp = await createTestApp({ now: () => clock });
});

afterAll(async () => {
  await testApp.close();
});

beforeEach(async () => {
  clock = start;
  await withoutJournal(testApp.database.db, async (tx) => {
    await tx.delete(interactions);
    await tx.delete(organizations);
    await tx.delete(contacts);
    await tx.delete(settings);
    await tx.delete(notificationStates);
    await tx.insert(settings).values({ notifyDigest: false });
  });
});

function request(method: "GET" | "POST" | "PATCH", url: string, payload?: object) {
  return testApp.app.inject({ method, url, payload });
}

async function create(slug: string, values: object): Promise<EntityRecord> {
  const response = await request("POST", `/api/entities/${slug}`, values);
  expect(response.statusCode, response.body).toBe(200);
  return response.json().data;
}

const contact = (name: string, values: object = {}) => create("contacts", { name, ...values });

async function application(name: string, values: object = {}) {
  clock = new Date(iso(1));
  const organization = await create("organizations", { name });
  const created = await create("applications", { organization: organization.id, ...values });
  clock = start;
  return created;
}

const log = (direction: "outgoing" | "incoming", occurredAt: string, links: object) => create("interactions", { kind: "message", direction, occurredAt, ...links });

const due = (at: string, note: string | null = null, timed = true): FollowUp => ({ at, timed, note });

const setFollowUps = (records: readonly { type: string; id: string }[], followUp: FollowUp | null) => request("PATCH", followUpsPath, { records, followUp });

const get = (slug: string, id: string) => request("GET", `/api/entities/${slug}/${id}`);

async function waiting(): Promise<WaitingRows> {
  const response = await request("GET", "/api/waiting");
  expect(response.statusCode, response.body).toBe(200);
  return response.json();
}

async function bell(): Promise<NotificationList> {
  const response = await request("GET", "/api/notifications?timeZone=UTC");
  expect(response.statusCode, response.body).toBe(200);
  return response.json();
}

const followUpName = copy.terms.followUp.title.one;
const none = { rows: [], total: 0 };

test("a reminder on a merged thread sets the Follow-Up of every member in one change, and the row leaves the list and the bell at once", async () => {
  const mia = await contact("Mia Schröder");
  const halcyon = await application("Halcyon");
  await log("incoming", iso(21), { contacts: [mia.id], applications: [halcyon.id] });
  const [row] = (await waiting()).states.waitingOnMe.rows;
  expect(row?.records).toHaveLength(2);
  expect((await bell()).notifications).toHaveLength(1);

  const response = await setFollowUps(row?.records ?? [], due(iso(26), "Chase the offer"));

  expect(response.statusCode, response.body).toBe(200);
  const { data, change } = response.json();
  expect(change.label).toBe(copy.changes.editedCount(2, copy.terms.record));
  expect((data as FollowUpWritten[]).map(({ type, record }) => [type, record.id, record.values.followUp])).toEqual([
    ["contacts", mia.id, due(iso(26), "Chase the offer")],
    ["applications", halcyon.id, due(iso(26), "Chase the offer")],
  ]);
  for (const { type, record } of data as FollowUpWritten[]) expect((await get(type, record.id)).json()).toEqual(record);
  expect((await waiting()).states.waitingOnMe).toEqual(none);
  expect((await bell()).notifications).toEqual([]);
});

test("undo by the change id restores every member and brings the row back", async () => {
  const mia = await contact("Mia Schröder");
  const halcyon = await application("Halcyon");
  await log("incoming", iso(21), { contacts: [mia.id], applications: [halcyon.id] });
  const before = await waiting();
  const records = [(await get("contacts", mia.id)).json(), (await get("applications", halcyon.id)).json()];

  const { change } = (await setFollowUps(before.states.waitingOnMe.rows[0]?.records ?? [], due(iso(26)))).json();
  expect((await request("POST", `/api/changes/${change.id}/undo`, {})).statusCode).toBe(200);

  expect([(await get("contacts", mia.id)).json(), (await get("applications", halcyon.id)).json()]).toEqual(records);
  expect(await waiting()).toEqual(before);
});

test("marking a due Follow-Up done clears it, names the record, and leaves Follow-Ups Due", async () => {
  const dana = await contact("Dana Due", { followUp: due(iso(22), "Ask about the offer") });
  const [row] = (await waiting()).states.followUpDue.rows;

  const response = await setFollowUps(row?.records ?? [], null);

  expect(response.statusCode, response.body).toBe(200);
  expect(response.json().change.label).toBe(copy.changes.changed(followUpName, "Dana Due"));
  expect((await get("contacts", dana.id)).json().values.followUp).toBeNull();
  expect((await waiting()).states.followUpDue).toEqual(none);
  expect((await bell()).notifications).toEqual([]);
});

test("pushing a due Follow-Up to a later day keeps its time and note", async () => {
  const dana = await contact("Dana Due", { followUp: due(iso(22, 15), "Ask about the offer") });
  const [row] = (await waiting()).states.followUpDue.rows;
  const followUp = row?.followUp as FollowUp;

  const response = await setFollowUps(row?.records ?? [], { ...followUp, at: iso(25, 15) });

  expect(response.statusCode, response.body).toBe(200);
  expect((await get("contacts", dana.id)).json().values.followUp).toEqual(due(iso(25, 15), "Ask about the offer"));
  expect((await waiting()).states.followUpDue).toEqual(none);
});

test("clearing several says how many were cleared, by their type when they share one", async () => {
  const [abe, bea] = [await contact("Abe", { followUp: due(iso(20)) }), await contact("Bea", { followUp: due(iso(21)) })];
  const halcyon = await application("Halcyon", { followUp: due(iso(22)) });

  const contactsOnly = await setFollowUps([abe, bea].map(({ id }) => ({ type: "contacts", id })), null);
  expect(contactsOnly.json().change.label).toBe(copy.changes.changedCount(followUpName, 2, copy.terms.contact, null));

  await request("POST", "/api/changes/undo-latest", {});
  const mixed = await setFollowUps([{ type: "contacts", id: abe.id }, { type: "applications", id: halcyon.id }], null);
  expect(mixed.json().change.label).toBe(copy.changes.changedCount(followUpName, 2, copy.terms.record, null));
});

test("a Follow-Up already as sent writes no change", async () => {
  const dana = await contact("Dana Due", { followUp: due(iso(22)) });

  const response = await setFollowUps([{ type: "contacts", id: dana.id }], due(iso(22)));

  expect(response.statusCode, response.body).toBe(200);
  expect(response.json().change).toBeNull();
  expect(response.json().data.map(({ record }: FollowUpWritten) => record.id)).toEqual([dana.id]);
});

test("a record deleted since is skipped, and a set where every record is gone writes no change", async () => {
  const dana = await contact("Dana Due");
  const gone = randomUUID();

  const some = await setFollowUps([{ type: "applications", id: gone }, { type: "contacts", id: dana.id.toUpperCase() }, { type: "contacts", id: dana.id }], due(iso(26)));
  expect(some.statusCode, some.body).toBe(200);
  expect(some.json().data.map(({ type, record }: FollowUpWritten) => [type, record.id])).toEqual([["contacts", dana.id]]);
  expect(some.json().change.label).toBe(copy.changes.changed(followUpName, "Dana Due"));

  const all = await setFollowUps([{ type: "contacts", id: gone }], due(iso(26)));
  expect(all.statusCode, all.body).toBe(200);
  expect(all.json()).toEqual({ data: [], change: null });
});

test("refuses records that are not Contacts or Applications by ID, none, too many, and a Follow-Up that is missing or malformed", async () => {
  const dana = await contact("Dana Due");
  const ref = { type: "contacts", id: dana.id };
  const ids = copy.lists.bulk.idsError;
  const limit = copy.lists.bulk.limitError(bulkLimit);
  const cases: [object, string][] = [
    [{ followUp: null }, ids],
    [{ records: ref, followUp: null }, ids],
    [{ records: [{ type: "contacts", id: "nope" }], followUp: null }, ids],
    [{ records: [{ type: "organizations", id: dana.id }], followUp: null }, ids],
    [{ records: [{ type: "interactions", id: dana.id }], followUp: null }, ids],
    [{ records: [{ id: dana.id }], followUp: null }, ids],
    [{ records: [], followUp: null }, limit],
    [{ records: Array.from({ length: bulkLimit + 1 }, () => ({ type: "contacts", id: randomUUID() })), followUp: null }, limit],
  ];
  for (const [payload, message] of cases) {
    const response = await request("PATCH", followUpsPath, payload);
    expect(response.statusCode, JSON.stringify(payload).slice(0, 80)).toBe(400);
    expect(response.json().message).toBe(message);
  }

  for (const payload of [{ records: [ref] }, { records: [ref], followUp: { at: "soon", timed: false, note: null } }, { records: [ref], followUp: { at: null, timed: false, note: "x" } }]) {
    const response = await request("PATCH", followUpsPath, payload);
    expect(response.statusCode, response.body).toBe(400);
    expect(Object.keys(response.json().errors)).toEqual(["followUp"]);
  }
  expect((await get("contacts", dana.id)).json()).toEqual(dana);
});

test("takes Contacts before Applications whatever order they are sent in, so a write holding that order never deadlocks with it", async () => {
  const mia = await contact("Mia Schröder");
  const halcyon = await application("Halcyon");

  const response = await whileHeld(
    testApp.database.db,
    async (tx) => {
      await tx.execute(sql`SET LOCAL deadlock_timeout = '10s'`);
      await tx.execute(sql`SELECT id FROM contacts WHERE id = ${mia.id} FOR UPDATE`);
    },
    () => setFollowUps([{ type: "applications", id: halcyon.id }, { type: "contacts", id: mia.id }], due(iso(26))),
    (tx) => tx.execute(sql`SELECT id FROM applications WHERE id = ${halcyon.id} FOR UPDATE`),
  );

  expect(response.statusCode, response.body).toBe(200);
  expect(response.json().data).toHaveLength(2);
});

async function statements(run: () => Promise<{ statusCode: number; body: string }>): Promise<number> {
  const spy = vi.spyOn(pg.Client.prototype, "query");
  try {
    const response = await run();
    expect(response.statusCode, response.body).toBe(200);
    return spy.mock.calls.length;
  } finally {
    spy.mockRestore();
  }
}

test("takes the same statements for a Contact and an Application as for sixty of each", async () => {
  const refs = async (n: number, from: number) => {
    const made = [];
    for (let i = from; i < from + n; i++) {
      made.push({ type: "contacts", id: (await contact(`Mia ${i}`)).id });
      made.push({ type: "applications", id: (await application(`Halcyon ${i}`)).id });
    }
    return made;
  };
  const few = await refs(1, 0);
  const many = await refs(60, 1);

  const fewSet = await statements(() => setFollowUps(few, due(iso(26))));
  const manySet = await statements(() => setFollowUps(many, due(iso(26))));
  const fewClear = await statements(() => setFollowUps(few, null));
  const manyClear = await statements(() => setFollowUps(many, null));

  expect(manySet).toBe(fewSet);
  expect(manyClear).toBe(fewClear);
});
