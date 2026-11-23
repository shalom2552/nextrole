import type { EntityRecord, Option } from "@nextrole/shared";
import pg from "pg";
import { afterAll, beforeAll, beforeEach, expect, test, vi } from "vitest";
import { contacts, interactions, organizations, settings } from "../db/schema.js";
import { withoutJournal } from "../journal/journal.js";
import { createTestApp, type TestApp } from "../test-app.js";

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

test("a Contact with nothing logged has no state, and an Application in an open Stage is Not Started", async () => {
  expect(await waiting("contacts", await contact("Lena Hartmann"))).toBeNull();
  expect(await waiting("applications", await application())).toBe("notStarted");
});

test("the latest past Interaction decides: incoming waits on me however old, outgoing waits on them until Quiet After has passed", async () => {
  const [lena, amit, noa] = [await contact("Lena Hartmann"), await contact("Amit Levi"), await contact("Noa Peretz")];
  await log("outgoing", iso(1), { contacts: [lena] });
  await log("incoming", iso(2), { contacts: [lena] });
  await log("outgoing", iso(16, 13), { contacts: [amit] });
  await log("outgoing", iso(15, 11), { contacts: [noa] });

  expect(await waiting("contacts", lena)).toBe("waitingOnMe");
  expect(await waiting("contacts", amit)).toBe("waitingOnThem");
  expect(await waiting("contacts", noa)).toBe("quiet");
});

test("Quiet follows the Quiet After setting", async () => {
  const lena = await contact("Lena Hartmann");
  await log("outgoing", iso(13), { contacts: [lena] });
  expect(await waiting("contacts", lena)).toBe("quiet");

  await quietAfter(14);
  expect(await waiting("contacts", lena)).toBe("waitingOnThem");

  await quietAfter(7);
  expect(await waiting("contacts", lena)).toBe("quiet");
});

test("a Contact with nothing logged for Quiet After plus 30 days has no state, an Application keeps one", async () => {
  const [lena, amit] = [await contact("Lena Hartmann"), await contact("Amit Levi")];
  const backend = await application();
  await log("incoming", "2026-10-17T12:00:00.000Z", { contacts: [lena], applications: [backend] });
  await log("outgoing", "2026-10-17T12:00:01.000Z", { contacts: [amit] });

  expect(await waiting("contacts", lena)).toBeNull();
  expect(await waiting("contacts", amit)).toBe("quiet");
  expect(await waiting("applications", backend)).toBe("waitingOnMe");

  await quietAfter(8);
  expect(await waiting("contacts", lena)).toBe("waitingOnMe");
});

test("a Follow-Up overrides the Interactions: due is Follow-Up Due, still ahead is Waiting on Them", async () => {
  const lena = await contact("Lena Hartmann");
  await log("incoming", iso(1), { contacts: [lena] });
  const followUp = (at: string) => request("PATCH", `/api/entities/contacts/${lena}`, { followUp: { at, timed: false, note: null } });

  expect((await followUp(iso(26, 5))).statusCode).toBe(200);
  expect(await waiting("contacts", lena)).toBe("waitingOnThem");

  expect((await followUp(iso(23, 5))).statusCode).toBe(200);
  expect(await waiting("contacts", lena)).toBe("followUpDue");

  expect(await waiting("contacts", await contact("Amit Levi", { followUp: { at: iso(30), timed: false, note: null } }))).toBe("waitingOnThem");
});

test("a won or lost Application is Closed whatever its Follow-Up and Interactions say", async () => {
  const rejected = await application({ followUp: { at: iso(20), timed: true, note: null } });
  await log("incoming", iso(22), { applications: [rejected] });
  await moveTo(rejected, "Rejected", on(21));
  const accepted = await application();
  await moveTo(accepted, "Accepted", on(21));

  expect(await waiting("applications", rejected)).toBe("closed");
  expect(await waiting("applications", accepted)).toBe("closed");
});

test("a planned Interaction holds the thread at Waiting on Them, never Quiet, and counts as itself once the clock passes it", async () => {
  const lena = await contact("Lena Hartmann");
  const quiet = await contact("Amit Levi");
  const backend = await application();
  await log("outgoing", iso(1), { contacts: [quiet] });
  await log("incoming", iso(25, 9), { contacts: [lena, quiet], applications: [backend] });

  expect(await waiting("contacts", lena)).toBe("waitingOnThem");
  expect(await waiting("contacts", quiet)).toBe("waitingOnThem");
  expect(await waiting("applications", backend)).toBe("notStarted");

  clock = on(25, 10);
  expect(await waiting("contacts", lena)).toBe("waitingOnMe");
  expect(await waiting("applications", backend)).toBe("waitingOnMe");
});

test("an Interaction up to a minute ahead of the clock counts as taken place, one further ahead as planned", async () => {
  const lena = await contact("Lena Hartmann");
  const amit = await contact("Amit Levi");
  await log("incoming", new Date(start.getTime() + 30_000).toISOString(), { contacts: [lena] });
  await log("incoming", new Date(start.getTime() + 61_000).toISOString(), { contacts: [amit] });

  expect(await waiting("contacts", lena)).toBe("waitingOnMe");
  expect(await waiting("contacts", amit)).toBe("waitingOnThem");
});

test("two Interactions at the same moment: the one with the greater id decides", async () => {
  const lena = await contact("Lena Hartmann");
  const first = await log("outgoing", iso(20), { contacts: [lena] });
  const second = await log("incoming", iso(20), { contacts: [lena] });

  expect(await waiting("contacts", lena)).toBe(first.id > second.id ? "waitingOnThem" : "waitingOnMe");
});

test("an Interaction with a Contact and an Application moves both, and one only with the Contact moves only the Contact", async () => {
  const lena = await contact("Lena Hartmann");
  const backend = await application();
  await log("incoming", iso(20), { contacts: [lena], applications: [backend] });
  expect(await waiting("contacts", lena)).toBe("waitingOnMe");
  expect(await waiting("applications", backend)).toBe("waitingOnMe");

  await log("outgoing", iso(21), { contacts: [lena] });
  expect(await waiting("contacts", lena)).toBe("waitingOnThem");
  expect(await waiting("applications", backend)).toBe("waitingOnMe");
});

test("applying and a later Stage change count as outgoing with nothing logged, and a newer Interaction wins over them", async () => {
  const backend = await application();
  await moveTo(backend, "Applied", on(10));
  expect(await waiting("applications", backend)).toBe("quiet");

  await moveTo(backend, "Interviewing", on(20));
  await log("incoming", iso(18), { applications: [backend] });
  expect(await waiting("applications", backend)).toBe("waitingOnThem");

  await log("incoming", iso(21), { applications: [backend] });
  expect(await waiting("applications", backend)).toBe("waitingOnMe");
});

test("an Application moved back to an open Stage is Not Started again, its Stage changes no longer counting", async () => {
  const backend = await application();
  await moveTo(backend, "Applied", on(20));
  expect(await waiting("applications", backend)).toBe("waitingOnThem");

  await moveTo(backend, "Wishlist", on(22));
  expect(await waiting("applications", backend)).toBe("notStarted");
});

test("a write answers fresh Waiting, a bulk one for every record", async () => {
  const [lena, amit] = [await contact("Lena Hartmann"), await contact("Amit Levi")];
  await log("outgoing", iso(22), { contacts: [lena, amit] });
  const due = { at: iso(23, 5), timed: false, note: null };

  const one = await request("PATCH", `/api/entities/contacts/${lena}`, { followUp: due });
  expect(one.json().data.values.waiting).toBe("followUpDue");

  const bulk = await request("PATCH", "/api/entities/contacts", { ids: [lena, amit], values: { followUp: null } });
  expect(bulk.statusCode, bulk.body).toBe(200);
  expect((bulk.json().data as EntityRecord[]).map((record) => record.values.waiting)).toEqual(["waitingOnThem", "waitingOnThem"]);

  const backend = await application();
  const moved = await request("PATCH", "/api/entities/applications", { ids: [backend], values: { stage: stage("Applied") } });
  expect((moved.json().data as EntityRecord[])[0]?.values.waiting).toBe("waitingOnThem");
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
    for (const [name, read] of Object.entries(reads(round))) counted[name] = await statements(read);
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
