import type { EntityRecord, Option } from "@nextrole/shared";
import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import { contacts, interactions, organizations, settings } from "../db/schema.js";
import { withoutJournal } from "../journal/journal.js";
import { countStatements, createTestApp, type TestApp } from "../test-app.js";

let testApp: TestApp;
let stages: Option[];
let clock: Date;

const start = new Date("2026-11-23T12:00:00.000Z");
const on = (day: number, hour = 12, minute = 0) => new Date(Date.UTC(2026, 10, day, hour, minute));
const iso = (day: number, hour = 12, minute = 0) => on(day, hour, minute).toISOString();

beforeAll(async () => {
  testApp = await createTestApp({ now: () => clock });
  stages = (await request("GET", "/api/option-lists/stages")).json();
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

function stage(name: string): string {
  const found = stages.find((option) => option.name === name);
  if (!found) throw new Error(`no stage ${name}`);
  return found.id;
}

const contact = async (name: string, values: object = {}) => (await create("contacts", { name, ...values })).id;

async function application(values: object = {}, at = on(1)) {
  clock = at;
  const acme = await create("organizations", { name: "Acme" });
  const created = await create("applications", { organization: acme.id, ...values });
  clock = start;
  return created.id;
}

async function moveTo(id: string, stageName: string, at: Date) {
  clock = at;
  const response = await request("PATCH", `/api/entities/applications/${id}`, { stage: stage(stageName) });
  expect(response.statusCode, response.body).toBe(200);
  clock = start;
}

const log = (direction: "outgoing" | "incoming", occurredAt: string, links: object) => create("interactions", { direction, occurredAt, ...links });

async function waiting(slug: string, id: string) {
  const one = (await request("GET", `/api/entities/${slug}/${id}`)).json().values.waiting;
  const listed: EntityRecord[] = (await request("GET", `/api/entities/${slug}`)).json();
  expect(listed.find((record) => record.id === id)?.values.waiting).toBe(one);
  return one;
}

const quietAfter = async (days: number) => expect((await request("PATCH", "/api/settings", { quietDays: days })).statusCode).toBe(200);

test("a Contact has no Needs You value, and an Application in an open Stage with nothing logged has none", async () => {
  const lena = await contact("Lena Hartmann");
  await log("incoming", iso(1), { contacts: [lena] });
  expect(Object.hasOwn((await request("GET", `/api/entities/contacts/${lena}`)).json().values, "waiting")).toBe(false);
  expect((await request("GET", "/api/entities/contacts")).json().map((record: EntityRecord) => Object.hasOwn(record.values, "waiting"))).toEqual([false]);
  expect(await waiting("applications", await application())).toBeNull();
});

test("the latest past Interaction, either way, turns an Application Quiet once Quiet After has passed", async () => {
  const [lena, amit, noa] = [await application(), await application(), await application()];
  await log("outgoing", iso(1), { applications: [lena] });
  await log("incoming", iso(2), { applications: [lena] });
  await log("outgoing", iso(16, 13), { applications: [amit] });
  await log("incoming", iso(15, 11), { applications: [noa] });

  expect(await waiting("applications", lena)).toBe("quiet");
  expect(await waiting("applications", amit)).toBeNull();
  expect(await waiting("applications", noa)).toBe("quiet");
});

test("Quiet follows the Quiet After setting", async () => {
  const backend = await application();
  await log("outgoing", iso(13), { applications: [backend] });
  expect(await waiting("applications", backend)).toBe("quiet");

  await quietAfter(14);
  expect(await waiting("applications", backend)).toBeNull();

  await quietAfter(7);
  expect(await waiting("applications", backend)).toBe("quiet");
});

test("a Follow-Up overrides the Interactions: due is Follow-Up Due, still ahead holds Quiet off", async () => {
  const backend = await application();
  await log("incoming", iso(1), { applications: [backend] });
  const followUp = (at: string) => request("PATCH", `/api/entities/applications/${backend}`, { followUp: { at, timed: false, note: null } });

  expect((await followUp(iso(26, 5))).statusCode).toBe(200);
  expect(await waiting("applications", backend)).toBeNull();

  expect((await followUp(iso(23, 5))).statusCode).toBe(200);
  expect(await waiting("applications", backend)).toBe("followUpDue");
});

test("a won or lost Application has no Needs You value whatever its Follow-Up and Interactions say", async () => {
  const rejected = await application({ followUp: { at: iso(20), timed: true, note: null } });
  await log("incoming", iso(2), { applications: [rejected] });
  await moveTo(rejected, "Rejected", on(3));
  const accepted = await application();
  await moveTo(accepted, "Accepted", on(3));

  expect(await waiting("applications", rejected)).toBeNull();
  expect(await waiting("applications", accepted)).toBeNull();
});

test("a planned Interaction holds Quiet off, and counts as itself once the clock passes it", async () => {
  const quiet = await application();
  await log("outgoing", iso(1), { applications: [quiet] });
  await log("incoming", iso(25, 9), { applications: [quiet] });
  expect(await waiting("applications", quiet)).toBeNull();

  clock = on(25, 10);
  expect(await waiting("applications", quiet)).toBeNull();

  clock = on(30, 10);
  expect(await waiting("applications", quiet)).toBeNull();
  clock = on(25 + 7, 10);
  expect(await waiting("applications", quiet)).toBe("quiet");
});

test("an Interaction up to a minute ahead of the clock counts as taken place, one further ahead as planned", async () => {
  const [soon, later] = [await application(), await application()];
  const soonAt = new Date(start.getTime() + 30_000).toISOString();
  await log("incoming", soonAt, { applications: [soon] });
  await log("incoming", new Date(start.getTime() + 61_000).toISOString(), { applications: [later] });

  const lastContact = async (id: string) => (await request("GET", `/api/entities/applications/${id}`)).json().values.lastContact;
  expect(await lastContact(soon)).toBe(soonAt);
  expect(await lastContact(later)).toBeNull();
});

test("an Interaction about two Applications moves both, and one about one moves only that one", async () => {
  const [backend, frontend] = [await application(), await application()];
  await log("incoming", iso(10), { applications: [backend, frontend] });
  expect(await waiting("applications", backend)).toBe("quiet");
  expect(await waiting("applications", frontend)).toBe("quiet");

  await log("outgoing", iso(21), { applications: [backend] });
  expect(await waiting("applications", backend)).toBeNull();
  expect(await waiting("applications", frontend)).toBe("quiet");
});

test("applying and a later Stage change count as activity, and a newer Interaction wins over them", async () => {
  const backend = await application();
  await moveTo(backend, "Applied", on(10));
  expect(await waiting("applications", backend)).toBe("quiet");

  await moveTo(backend, "Interviewing", on(20));
  await log("incoming", iso(2), { applications: [backend] });
  expect(await waiting("applications", backend)).toBeNull();

  clock = on(28);
  await log("incoming", iso(22), { applications: [backend] });
  expect(await waiting("applications", backend)).toBeNull();
});

test("an Application moved back to an open Stage stops counting its Stage changes", async () => {
  const backend = await application();
  await moveTo(backend, "Applied", on(10));
  expect(await waiting("applications", backend)).toBe("quiet");

  await moveTo(backend, "Wishlist", on(11));
  expect(await waiting("applications", backend)).toBeNull();
});

test("a write answers a fresh Needs You value, a bulk one for every record", async () => {
  const [backend, frontend] = [await application(), await application()];
  await log("outgoing", iso(10), { applications: [backend, frontend] });
  const due = { at: iso(23, 5), timed: false, note: null };

  const one = await request("PATCH", `/api/entities/applications/${backend}`, { followUp: due });
  expect(one.json().data.values.waiting).toBe("followUpDue");

  const bulk = await request("PATCH", "/api/entities/applications", { ids: [backend, frontend], values: { followUp: null } });
  expect(bulk.statusCode, bulk.body).toBe(200);
  expect((bulk.json().data as EntityRecord[]).map((record) => record.values.waiting)).toEqual(["quiet", "quiet"]);

  const moved = await request("PATCH", "/api/entities/applications", { ids: [backend], values: { stage: stage("Applied") } });
  expect((moved.json().data as EntityRecord[])[0]?.values.waiting).toBeNull();
});

test("lists and writes with Waiting take the same statements for one record as for several", async () => {
  const lena = await contact("Lena Hartmann", { followUp: { at: iso(26), timed: false, note: null } });
  const backend = await application();
  await moveTo(backend, "Applied", on(20));
  await log("incoming", iso(21), { contacts: [lena], applications: [backend] });
  const all = { contacts: [lena], applications: [backend] };
  const reads = (round: { email: string; stage: string }) => ({
    contacts: () => request("GET", "/api/entities/contacts"),
    applications: () => request("GET", "/api/entities/applications"),
    application: () => request("GET", `/api/entities/applications/${backend}`),
    bulkContacts: () => request("PATCH", "/api/entities/contacts", { ids: all.contacts, values: { email: round.email } }),
    bulkApplications: () => request("PATCH", "/api/entities/applications", { ids: all.applications, values: { stage: stage(round.stage) } }),
  });
  const count = async (round: { email: string; stage: string }) => {
    const counted: Record<string, number> = {};
    for (const [name, read] of Object.entries(reads(round))) counted[name] = await countStatements(read);
    return counted;
  };
  const one = await count({ email: "one@example.com", stage: "Offer" });

  for (const day of [15, 16, 17, 18]) {
    const other = await contact(`Contact ${day}`, { followUp: { at: iso(day), timed: false, note: null } });
    const next = await application();
    await moveTo(next, "Applied", on(day));
    await log(day % 2 ? "incoming" : "outgoing", iso(day, 14), { contacts: [lena, other], applications: [backend, next] });
    all.contacts.push(other);
    all.applications.push(next);
  }
  await log("incoming", iso(30), { contacts: [lena], applications: [backend] });
  clock = on(23, 13);

  expect(await count({ email: "several@example.com", stage: "Interviewing" })).toEqual(one);
});
