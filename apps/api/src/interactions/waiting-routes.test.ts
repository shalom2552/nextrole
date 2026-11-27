import { countByStage, type EntityRecord, type NotificationList, type Option, sharedThreads, type StageCounts, type WaitingList } from "@nextrole/shared";
import pg from "pg";
import { afterAll, beforeAll, beforeEach, expect, test, vi } from "vitest";
import { contacts, interactions, notificationStates, organizations, settings } from "../db/schema.js";
import { withoutJournal } from "../journal/journal.js";
import { createTestApp, type TestApp } from "../test-app.js";

let testApp: TestApp;
let stages: Option[];
let clock: Date;

const start = new Date("2026-11-23T12:00:00.000Z");
const iso = (day: number, hour = 12) => new Date(Date.UTC(2026, 10, day, hour)).toISOString();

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

const contact = async (name: string, values: object = {}) => (await create("contacts", { name, ...values })).id;

async function application(name: string, values: object = {}) {
  clock = new Date(iso(1));
  const organization = await create("organizations", { name });
  const created = await create("applications", { organization: organization.id, ...values });
  clock = start;
  return created;
}

function stage(name: string): string {
  const found = stages.find((option) => option.name === name);
  if (!found) throw new Error(`no stage ${name}`);
  return found.id;
}

async function moveTo(id: string, stageName: string, at: string) {
  clock = new Date(at);
  const response = await request("PATCH", `/api/entities/applications/${id}`, { stage: stage(stageName) });
  expect(response.statusCode, response.body).toBe(200);
  clock = start;
}

const log = (direction: "outgoing" | "incoming", occurredAt: string, links: object) => create("interactions", { kind: "message", direction, occurredAt, ...links });

const followUp = (at: string, note: string | null = null) => ({ followUp: { at, timed: true, note } });

async function waiting(): Promise<WaitingList> {
  const response = await request("GET", "/api/waiting");
  expect(response.statusCode, response.body).toBe(200);
  return response.json();
}

const byName = (list: WaitingList) => list.subjects.toSorted((a, b) => a.name.localeCompare(b.name));

test("lists Follow-Up Due, Waiting on Me and Quiet subjects only, each with its name, cause and Follow-Up", async () => {
  const due = await contact("Dana Due", followUp(iso(22), "Ask about the offer"));
  await contact("Lars Later", followUp(iso(28)));
  await contact("Nina Nothing");
  const mia = await contact("Mia Owed");
  const owed = await log("incoming", iso(21), { contacts: [mia] });
  const quinn = await contact("Quinn Quiet");
  const quiet = await log("outgoing", iso(10), { contacts: [quinn] });
  await application("Wishlist Inc");

  expect(byName(await waiting())).toEqual([
    { type: "contacts", id: due, name: "Dana Due", state: "followUpDue", cause: { at: iso(22), interaction: null }, followUp: { at: iso(22), timed: true, note: "Ask about the offer" } },
    { type: "contacts", id: mia, name: "Mia Owed", state: "waitingOnMe", cause: { at: iso(21), interaction: owed.id }, followUp: null },
    { type: "contacts", id: quinn, name: "Quinn Quiet", state: "quiet", cause: { at: iso(10), interaction: quiet.id }, followUp: null },
  ]);
});

test("a closed Application is never listed, whatever its Follow-Up and messages say", async () => {
  const rejected = await application("Rejected Ltd", followUp(iso(20)));
  await log("incoming", iso(22), { applications: [rejected.id] });
  await moveTo(rejected.id, "Rejected", iso(21));

  expect(await waiting()).toEqual({ subjects: [], messages: {}, next: null });
});

test("a Contact and their Application on one message are both listed with that message as cause, so the web shows one thread", async () => {
  const mia = await contact("Mia Schröder");
  const halcyon = await application("Halcyon");
  const message = await log("incoming", iso(21), { contacts: [mia], applications: [halcyon.id] });

  const list = await waiting();
  expect(list.subjects).toHaveLength(2);
  expect(list.subjects).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ type: "contacts", id: mia, state: "waitingOnMe", cause: { at: iso(21), interaction: message.id } }),
      expect.objectContaining({ type: "applications", id: halcyon.id, state: "waitingOnMe", cause: { at: iso(21), interaction: message.id } }),
    ]),
  );
  expect(list.messages).toEqual({ [message.id]: message.values.title });
  expect(sharedThreads(list.subjects, "waitingOnMe")).toEqual([
    { thread: message.id, cause: { at: iso(21), interaction: message.id }, record: { type: "applications", id: halcyon.id }, names: ["Mia Schröder"] },
  ]);
});

test("a Quiet thread counts from its last touch: a Stage move names no message, a message is named", async () => {
  const moved = await application("Moved Co");
  await moveTo(moved.id, "Applied", iso(10));
  const quinn = await contact("Quinn Quiet");
  const message = await log("outgoing", iso(12), { contacts: [quinn] });

  const list = await waiting();
  expect(list.subjects).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ type: "applications", id: moved.id, state: "quiet", cause: { at: iso(10), interaction: null } }),
      expect.objectContaining({ type: "contacts", id: quinn, state: "quiet", cause: { at: iso(12), interaction: message.id } }),
    ]),
  );
  expect(list.messages).toEqual({ [message.id]: message.values.title });
});

test("next is when the answer changes, as the bell's", async () => {
  await contact("Lars Later", followUp(iso(23, 15)));
  const bell: NotificationList = (await request("GET", "/api/notifications?timeZone=UTC")).json();

  expect((await waiting()).next).toBe(iso(23, 15));
  expect(bell.next).toBe(iso(23, 15));

  clock = new Date(iso(23, 15));
  expect((await waiting()).subjects).toMatchObject([{ state: "followUpDue" }]);
});

test("a dismissed reminder and a switched-off reminder kind are still listed", async () => {
  await contact("Dana Due", followUp(iso(22)));
  const mia = await contact("Mia Owed");
  await log("incoming", iso(21), { contacts: [mia] });
  const quinn = await contact("Quinn Quiet");
  await log("outgoing", iso(10), { contacts: [quinn] });
  const before = await waiting();
  expect(before.subjects).toHaveLength(3);

  const bell: NotificationList = (await request("GET", "/api/notifications?timeZone=UTC")).json();
  const items = bell.notifications.map(({ key, cause }) => ({ key, cause }));
  expect((await request("POST", "/api/notifications/state", { timeZone: "UTC", items, dismissed: true })).statusCode).toBe(200);
  expect(await waiting()).toEqual(before);

  expect((await request("PATCH", "/api/settings", { notifyFollowUpDue: false, notifyReply: false, notifyQuiet: false })).statusCode).toBe(200);
  expect(await waiting()).toEqual(before);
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

test("takes the same statements for a handful of records as for two hundred", async () => {
  const add = async (n: number) => {
    const mia = await contact(`Mia ${n}`, n % 2 ? followUp(iso(22)) : {});
    const halcyon = await application(`Halcyon ${n}`);
    await moveTo(halcyon.id, "Applied", iso(n % 20 + 1));
    if (n % 3 === 0) await log(n % 2 ? "incoming" : "outgoing", iso(n % 20 + 1, 14), { contacts: [mia], applications: [halcyon.id] });
  };
  const read = () => request("GET", "/api/waiting");
  const halcyon = await application("Halcyon");
  await moveTo(halcyon.id, "Applied", iso(10));
  await log("incoming", iso(21), { contacts: [await contact("Mia Owed")], applications: [halcyon.id] });
  const few = await statements(read);

  for (let n = 1; n <= 60; n++) await add(n);
  expect((await waiting()).subjects.length).toBeGreaterThan(50);
  expect(await statements(read)).toBe(few);
});

const stageCountsPath = "/api/entities/applications/stage-counts";

async function stageCounts(): Promise<StageCounts> {
  const response = await request("GET", stageCountsPath);
  expect(response.statusCode, response.body).toBe(200);
  return response.json();
}

async function patch(id: string, values: object) {
  const response = await request("PATCH", `/api/entities/applications/${id}`, values);
  expect(response.statusCode, response.body).toBe(200);
}

test("stage counts hold every Application in its Stage, and how many there need you, as the Applications list says", async () => {
  await application("Wishlist Inc");
  const due = await application("Due Co");
  await moveTo(due.id, "Applied", iso(5));
  await patch(due.id, followUp(iso(22)));
  const owed = await application("Owed Co");
  await moveTo(owed.id, "Applied", iso(10));
  await log("incoming", iso(21), { applications: [owed.id] });
  const quiet = await application("Quiet Co");
  await moveTo(quiet.id, "Applied", iso(10));
  const rejected = await application("Rejected Ltd");
  await patch(rejected.id, followUp(iso(20)));
  await moveTo(rejected.id, "Rejected", iso(21));

  const { counts } = await stageCounts();
  expect(counts).toEqual({
    [stage("Wishlist")]: { held: 1, needing: 0 },
    [stage("Applied")]: { held: 3, needing: 2 },
    [stage("Rejected")]: { held: 1, needing: 0 },
  });
  const list: EntityRecord[] = (await request("GET", "/api/entities/applications")).json();
  expect(counts).toEqual(countByStage(list.map(({ values }) => ({ stage: values.stage, waiting: values.waiting }))));
});

test("stage counts with no Applications are empty, and next is when a Follow-Up comes due", async () => {
  expect(await stageCounts()).toEqual({ counts: {}, next: null });

  const later = await application("Later Co");
  await moveTo(later.id, "Applied", iso(20));
  await patch(later.id, followUp(iso(23, 15)));
  expect((await stageCounts()).next).toBe(iso(23, 15));
  expect((await stageCounts()).counts[stage("Applied")]).toEqual({ held: 1, needing: 0 });

  clock = new Date(iso(23, 15));
  expect((await stageCounts()).counts[stage("Applied")]).toEqual({ held: 1, needing: 1 });
});

test("stage counts take the same statements for a handful of Applications as for sixty", async () => {
  const read = () => request("GET", stageCountsPath);
  const first = await application("Halcyon");
  await moveTo(first.id, "Applied", iso(10));
  await log("incoming", iso(21), { applications: [first.id] });
  const few = await statements(read);

  for (let n = 1; n <= 60; n++) {
    const made = await application(`Halcyon ${n}`);
    await moveTo(made.id, n % 2 ? "Applied" : "Interviewing", iso((n % 20) + 1));
    if (n % 3 === 0) await log("incoming", iso((n % 20) + 1, 14), { applications: [made.id] });
  }
  expect(Object.values((await stageCounts()).counts).reduce((total, { held }) => total + held, 0)).toBe(61);
  expect(await statements(read)).toBe(few);
});
