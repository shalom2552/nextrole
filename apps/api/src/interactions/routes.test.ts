import { clockSkewMs, copy, type EntityRecord, interactionName, type RecentInteractions, showMax } from "@nextrole/shared";
import pg from "pg";
import { afterAll, beforeAll, beforeEach, expect, test, vi } from "vitest";
import { contacts, interactions, organizations } from "../db/schema.js";
import { withoutJournal } from "../journal/journal.js";
import { createTestApp, type TestApp } from "../test-app.js";

let testApp: TestApp;
let clock: Date | undefined;

const past = (day: number) => new Date(Date.UTC(2026, 0, day, 9)).toISOString();
const planned = new Date(Date.UTC(2099, 0, 1, 9)).toISOString();

beforeAll(async () => {
  testApp = await createTestApp({ now: () => clock ?? new Date() });
});

afterAll(async () => {
  await testApp.close();
});

beforeEach(async () => {
  clock = undefined;
  await withoutJournal(testApp.database.db, async (tx) => {
    await tx.delete(interactions);
    await tx.delete(organizations);
    await tx.delete(contacts);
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

const contact = async (name: string) => (await create("contacts", { name })).id;
const organization = async (name: string) => (await create("organizations", { name })).id;
const application = async (organizationId: string) => (await create("applications", { organization: organizationId })).id;
const interaction = (values: object) => create("interactions", values);

async function timeline(slug: string, id: string): Promise<EntityRecord[]> {
  const response = await request("GET", `/api/entities/${slug}/${id}/interactions`);
  expect(response.statusCode, response.body).toBe(200);
  return response.json();
}

const ids = (records: readonly EntityRecord[]) => records.map((record) => record.id);

async function lastContact(slug: string, id: string) {
  const one = (await request("GET", `/api/entities/${slug}/${id}`)).json().values.lastContact;
  const listed: EntityRecord[] = (await request("GET", `/api/entities/${slug}`)).json();
  expect(listed.find((record) => record.id === id)?.values.lastContact).toBe(one);
  return one;
}

test("a Contact's timeline holds its Interactions, newest first and ties in id order, as full records", async () => {
  const [lena, amit] = [await contact("Lena Hartmann"), await contact("Amit Levi")];
  const older = await interaction({ contacts: [lena], occurredAt: past(1) });
  const [tieA, tieB] = [await interaction({ kind: "call", contacts: [lena], occurredAt: past(5) }), await interaction({ contacts: [lena, amit], occurredAt: past(5) })];
  const upcoming = await interaction({ kind: "meeting", contacts: [lena], occurredAt: planned });
  await interaction({ contacts: [amit], occurredAt: past(9) });

  const found = await timeline("contacts", lena);

  expect(ids(found)).toEqual([upcoming.id, ...[tieA.id, tieB.id].toSorted(), older.id]);
  expect(found.find((record) => record.id === tieB.id)).toEqual((await request("GET", `/api/entities/interactions/${tieB.id}`)).json());
});

test("an Application's timeline holds the Interactions linked to it", async () => {
  const acme = await organization("Acme");
  const [backend, frontend] = [await application(acme), await application(acme)];
  const linked = await interaction({ applications: [backend], occurredAt: past(2) });
  await interaction({ applications: [frontend], occurredAt: past(3) });

  expect(ids(await timeline("applications", backend))).toEqual([linked.id]);
});

test("an Organization's timeline holds Interactions linked to it or to its Applications, each once", async () => {
  const [acme, other] = [await organization("Acme"), await organization("Other")];
  const backend = await application(acme);
  const direct = await interaction({ organizations: [acme], occurredAt: past(1) });
  const viaApplication = await interaction({ applications: [backend], occurredAt: past(2) });
  const both = await interaction({ organizations: [acme], applications: [backend], occurredAt: past(3) });
  await interaction({ organizations: [other], applications: [await application(other)], occurredAt: past(4) });

  expect(ids(await timeline("organizations", acme))).toEqual([both.id, viaApplication.id, direct.id]);
});

test("a timeline with no Interactions is empty", async () => {
  expect(await timeline("contacts", await contact("Lena Hartmann"))).toEqual([]);
});

test("a timeline of a record that does not exist is 404 with the type's message", async () => {
  for (const id of ["0190a1b2-0000-7000-8000-000000000001", "not-an-id"]) {
    const response = await request("GET", `/api/entities/contacts/${id}/interactions`);
    expect(response.statusCode).toBe(404);
    expect(response.json().message).toBe(copy.server.records.noRecordError(copy.terms.contact));
  }
  expect((await request("GET", "/api/entities/interactions/0190a1b2-0000-7000-8000-000000000001/interactions")).statusCode).toBe(404);
});

async function recentAnswer(): Promise<RecentInteractions> {
  const response = await request("GET", "/api/interactions/recent");
  expect(response.statusCode, response.body).toBe(200);
  return response.json();
}

const recent = async () => (await recentAnswer()).interactions;

test("recent Interactions are the ones that happened, across records, newest first and ties in id order, as full records", async () => {
  const [lena, amit] = [await contact("Lena Hartmann"), await contact("Amit Levi")];
  const backend = await application(await organization("Acme"));
  const older = await interaction({ contacts: [lena], occurredAt: past(1) });
  const [tieA, tieB] = [await interaction({ kind: "call", contacts: [amit], occurredAt: past(5) }), await interaction({ applications: [backend], occurredAt: past(5) })];
  await interaction({ kind: "meeting", contacts: [lena], occurredAt: planned });
  const newest = await interaction({ contacts: [lena, amit], applications: [backend], occurredAt: past(9) });

  const found = await recent();

  expect(ids(found)).toEqual([newest.id, ...[tieA.id, tieB.id].toSorted(), older.id]);
  expect(found[0]).toEqual((await request("GET", `/api/entities/interactions/${newest.id}`)).json());
  expect(found[0]?.values.applications).toEqual([backend]);
  const name = interactionName(found[0] as EntityRecord);
  expect(name).toContain("Lena Hartmann");
  expect(name).toContain("Amit Levi");
});

test("recent Interactions hold at most the shared maximum, the newest ones", async () => {
  const lena = await contact("Lena Hartmann");
  const made: EntityRecord[] = [];
  for (let day = 1; day <= showMax + 2; day++) made.push(await interaction({ contacts: [lena], occurredAt: past(day) }));

  expect(ids(await recent())).toEqual(ids(made.toReversed().slice(0, showMax)));
});

test("with no Interactions, or only planned ones, recent Interactions are empty", async () => {
  expect(await recentAnswer()).toEqual({ interactions: [], next: null });
  await interaction({ contacts: [await contact("Lena Hartmann")], occurredAt: planned });
  expect(await recent()).toEqual([]);
});

test("next is when the soonest planned Interaction counts as happened, and from then it is listed", async () => {
  const lena = await contact("Lena Hartmann");
  await interaction({ contacts: [lena], occurredAt: past(3) });
  const soonest = await interaction({ contacts: [lena], occurredAt: "2098-06-01T09:00:00.000Z" });
  await interaction({ contacts: [lena], occurredAt: planned });

  const { next } = await recentAnswer();
  expect(next).toBe(new Date(Date.parse("2098-06-01T09:00:00.000Z") - clockSkewMs).toISOString());

  clock = new Date(next as string);
  const after = await recentAnswer();
  expect(ids(after.interactions)[0]).toBe(soonest.id);
  expect(after.next).toBe(new Date(Date.parse(planned) - clockSkewMs).toISOString());
});

test("Last Contact is the latest past Interaction of a Contact or an Application, on the list and on one record", async () => {
  const lena = await contact("Lena Hartmann");
  const acme = await organization("Acme");
  const backend = await application(acme);
  expect(await lastContact("contacts", lena)).toBeNull();
  expect(await lastContact("applications", backend)).toBeNull();

  const older = await interaction({ contacts: [lena], applications: [backend], occurredAt: past(3) });
  const newer = await interaction({ kind: "call", direction: "incoming", contacts: [lena], occurredAt: past(8) });
  await interaction({ kind: "meeting", contacts: [lena], applications: [backend], occurredAt: planned });

  expect(await lastContact("contacts", lena)).toBe(past(8));
  expect(await lastContact("applications", backend)).toBe(past(3));

  const backdated = await request("PATCH", `/api/entities/interactions/${newer.id}`, { occurredAt: past(2) });
  expect(backdated.statusCode, backdated.body).toBe(200);
  expect(await lastContact("contacts", lena)).toBe(past(3));

  expect((await request("DELETE", `/api/entities/interactions/${older.id}`)).statusCode).toBe(200);
  expect(await lastContact("contacts", lena)).toBe(past(2));
  expect(await lastContact("applications", backend)).toBeNull();
});

test("a Contact write answers its Last Contact", async () => {
  const lena = await contact("Lena Hartmann");
  await interaction({ contacts: [lena], occurredAt: past(4) });

  const renamed = await request("PATCH", `/api/entities/contacts/${lena}`, { name: "Lena H." });

  expect(renamed.json().data.values.lastContact).toBe(past(4));
});

async function statements(run: () => Promise<{ statusCode: number }>): Promise<number> {
  const spy = vi.spyOn(pg.Client.prototype, "query");
  try {
    expect((await run()).statusCode).toBe(200);
    return spy.mock.calls.length;
  } finally {
    spy.mockRestore();
  }
}

test("timelines, recent Interactions and lists with Last Contact take the same statements for one record as for several", async () => {
  const acme = await organization("Acme");
  const backend = await application(acme);
  const lena = await contact("Lena Hartmann");
  await interaction({ contacts: [lena], applications: [backend], organizations: [acme], occurredAt: past(1) });
  const reads = {
    contacts: () => request("GET", "/api/entities/contacts"),
    applications: () => request("GET", "/api/entities/applications"),
    contact: () => request("GET", `/api/entities/contacts/${lena}`),
    contactTimeline: () => request("GET", `/api/entities/contacts/${lena}/interactions`),
    organizationTimeline: () => request("GET", `/api/entities/organizations/${acme}/interactions`),
    recent: () => request("GET", "/api/interactions/recent"),
  };
  const count = async () => {
    const counted: Record<string, number> = {};
    for (const [name, read] of Object.entries(reads)) counted[name] = await statements(read);
    return counted;
  };
  const one = await count();

  for (const day of [2, 3, 4, 5]) {
    const other = await contact(`Contact ${day}`);
    const next = await application(acme);
    await interaction({ contacts: [lena, other], applications: [backend, next], organizations: [acme], occurredAt: past(day) });
  }
  await interaction({ contacts: [lena], occurredAt: planned });

  expect(await count()).toEqual(one);
});
