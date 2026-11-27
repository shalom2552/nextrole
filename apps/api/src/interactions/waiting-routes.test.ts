import {
  countByStage,
  type EntityRecord,
  type NotificationList,
  type Option,
  type StageCounts,
  showMax,
  stageOf,
  type WaitingCut,
  type WaitingRows,
  type WaitingState,
} from "@nextrole/shared";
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

async function waiting(): Promise<WaitingRows> {
  const response = await request("GET", "/api/waiting");
  expect(response.statusCode, response.body).toBe(200);
  return response.json();
}

const none = { rows: [], total: 0 };

test("answers the Follow-Ups due, the threads waiting on me and the quiet ones, each row with its record, name, time and second line", async () => {
  const due = await contact("Dana Due", followUp(iso(22), "Ask about the offer"));
  await contact("Lars Later", followUp(iso(28)));
  await contact("Nina Nothing");
  const mia = await contact("Mia Owed");
  const owed = await log("incoming", iso(21), { contacts: [mia] });
  const quinn = await contact("Quinn Quiet");
  const quiet = await log("outgoing", iso(10), { contacts: [quinn] });
  await application("Wishlist Inc");

  expect((await waiting()).states).toEqual({
    followUpDue: {
      rows: [
        {
          record: { type: "contacts", id: due },
          records: [{ type: "contacts", id: due }],
          name: "Dana Due",
          at: iso(22),
          detail: "Ask about the offer",
          followUp: { at: iso(22), timed: true, note: "Ask about the offer" },
        },
      ],
      total: 1,
    },
    waitingOnMe: { rows: [{ record: { type: "contacts", id: mia }, records: [{ type: "contacts", id: mia }], name: "Mia Owed", at: iso(21), detail: owed.values.title, followUp: null }], total: 1 },
    quiet: { rows: [{ record: { type: "contacts", id: quinn }, records: [{ type: "contacts", id: quinn }], name: "Quinn Quiet", at: iso(10), detail: quiet.values.title, followUp: null }], total: 1 },
  });
});

test("a closed Application is never listed, whatever its Follow-Up and messages say", async () => {
  const rejected = await application("Rejected Ltd", followUp(iso(20)));
  await log("incoming", iso(22), { applications: [rejected.id] });
  await moveTo(rejected.id, "Rejected", iso(21));

  expect(await waiting()).toEqual({ states: { followUpDue: none, waitingOnMe: none, quiet: none }, next: null });
});

test("a Contact and their Application on one message are one row that opens the Application, holds both, and counts once", async () => {
  const mia = await contact("Mia Schröder");
  const halcyon = await application("Halcyon");
  const message = await log("incoming", iso(21), { contacts: [mia], applications: [halcyon.id] });

  expect((await waiting()).states.waitingOnMe).toEqual({
    rows: [
      {
        record: { type: "applications", id: halcyon.id },
        records: [
          { type: "applications", id: halcyon.id },
          { type: "contacts", id: mia },
        ],
        name: "Halcyon",
        at: iso(21),
        detail: message.values.title,
        followUp: null,
      },
    ],
    total: 1,
  });
});

test("when a Contact and their Application on one message are in different states, each shows in its own list", async () => {
  const mia = await contact("Mia Schröder");
  const halcyon = await application("Halcyon");
  const message = await log("incoming", iso(21), { contacts: [mia], applications: [halcyon.id] });
  await patch(halcyon.id, followUp(iso(22)));

  const { states } = await waiting();
  expect(states.waitingOnMe).toEqual({
    rows: [{ record: { type: "contacts", id: mia }, records: [{ type: "contacts", id: mia }], name: "Mia Schröder", at: iso(21), detail: message.values.title, followUp: null }],
    total: 1,
  });
  expect(states.followUpDue).toEqual({
    rows: [
      {
        record: { type: "applications", id: halcyon.id },
        records: [{ type: "applications", id: halcyon.id }],
        name: "Halcyon",
        at: iso(22),
        detail: null,
        followUp: { at: iso(22), timed: true, note: null },
      },
    ],
    total: 1,
  });
  expect(states.quiet).toEqual(none);
});

test("a Contact and their Application on one message with equal due Follow-Ups are one row holding both; a different note or message keeps them apart", async () => {
  const [mia, lena, noa] = [await contact("Mia Schröder"), await contact("Lena Hartmann"), await contact("Noa Cohen")];
  const [halcyon, meridian] = [await application("Halcyon"), await application("Meridian")];
  await log("incoming", iso(20), { contacts: [mia], applications: [halcyon.id] });
  await log("incoming", iso(20), { contacts: [lena], applications: [meridian.id] });
  await log("incoming", iso(19), { contacts: [noa] });
  const set = async (type: string, id: string, note: string) => {
    const response = await request("PATCH", `/api/entities/${type}/${id}`, followUp(iso(22), note));
    expect(response.statusCode, response.body).toBe(200);
  };
  await set("contacts", mia, "Chase");
  await set("applications", halcyon.id, "Chase");
  await set("contacts", lena, "Chase");
  await set("applications", meridian.id, "Ask");
  await set("contacts", noa, "Chase");

  const { followUpDue } = (await waiting()).states;
  expect(followUpDue.total).toBe(4);
  expect(followUpDue.rows.map((row) => row.records.map(({ id }) => id))).toEqual([[halcyon.id, mia], [lena], [meridian.id], [noa]]);
  expect(followUpDue.rows[0]).toMatchObject({ record: { type: "applications", id: halcyon.id }, name: "Halcyon", at: iso(22), detail: "Chase" });
});

test("a Quiet thread counts from its last touch: a Stage move has no second line, a message is the second line", async () => {
  const moved = await application("Moved Co");
  await moveTo(moved.id, "Applied", iso(10));
  const quinn = await contact("Quinn Quiet");
  const message = await log("outgoing", iso(12), { contacts: [quinn] });

  expect((await waiting()).states.quiet.rows).toEqual([
    { record: { type: "applications", id: moved.id }, records: [{ type: "applications", id: moved.id }], name: "Moved Co", at: iso(10), detail: null, followUp: null },
    { record: { type: "contacts", id: quinn }, records: [{ type: "contacts", id: quinn }], name: "Quinn Quiet", at: iso(12), detail: message.values.title, followUp: null },
  ]);
});

test("each list comes oldest first, ties by name: most overdue Follow-Up, oldest reply, longest quiet", async () => {
  for (const [name, day] of [["Cleo", 21], ["Bea", 20], ["Abe", 21]] as const) await contact(`${name} Due`, followUp(iso(day)));
  for (const [name, day] of [["Cleo", 21], ["Bea", 19], ["Abe", 21]] as const) await log("incoming", iso(day), { contacts: [await contact(`${name} Owed`)] });
  for (const [name, day] of [["Cleo", 5], ["Bea", 3], ["Abe", 5]] as const) await log("outgoing", iso(day), { contacts: [await contact(`${name} Quiet`)] });

  const names = (cut: WaitingCut) => cut.rows.map((row) => row.name);
  const { states } = await waiting();
  expect(names(states.followUpDue)).toEqual(["Bea Due", "Abe Due", "Cleo Due"]);
  expect(names(states.waitingOnMe)).toEqual(["Bea Owed", "Abe Owed", "Cleo Owed"]);
  expect(names(states.quiet)).toEqual(["Bea Quiet", "Abe Quiet", "Cleo Quiet"]);
});

test("each list holds at most the largest Show choice, the oldest ones, with the total of all", async () => {
  const quinns = [];
  for (let n = 0; n < showMax + 2; n++) {
    const quinn = await contact(`Quinn ${String(n).padStart(2, "0")}`);
    await log("outgoing", iso(1 + (n % 10), 1 + n), { contacts: [quinn] });
    quinns.push({ id: quinn, at: iso(1 + (n % 10), 1 + n) });
  }

  const { quiet } = (await waiting()).states;
  expect(quiet.total).toBe(showMax + 2);
  expect(quiet.rows.map((row) => row.record.id)).toEqual(quinns.toSorted((a, b) => a.at.localeCompare(b.at)).slice(0, showMax).map((quinn) => quinn.id));
});

test("next is when the answer changes, as the bell's", async () => {
  await contact("Lars Later", followUp(iso(23, 15)));
  const bell: NotificationList = (await request("GET", "/api/notifications?timeZone=UTC")).json();

  expect((await waiting()).next).toBe(iso(23, 15));
  expect(bell.next).toBe(iso(23, 15));

  clock = new Date(iso(23, 15));
  expect((await waiting()).states.followUpDue.total).toBe(1);
});

test("a dismissed reminder and a switched-off reminder kind are still listed", async () => {
  await contact("Dana Due", followUp(iso(22)));
  const mia = await contact("Mia Owed");
  await log("incoming", iso(21), { contacts: [mia] });
  const quinn = await contact("Quinn Quiet");
  await log("outgoing", iso(10), { contacts: [quinn] });
  const before = await waiting();
  expect(Object.values(before.states).map((cut) => cut.total)).toEqual([1, 1, 1]);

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
  const { states } = await waiting();
  expect(Object.values(states).reduce((total, cut) => total + cut.total, 0)).toBeGreaterThan(50);
  expect(Object.values(states).some((cut) => cut.total > cut.rows.length)).toBe(true);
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
    [stage("Wishlist")]: { applications: 1, needing: 0 },
    [stage("Applied")]: { applications: 3, needing: 2 },
    [stage("Rejected")]: { applications: 1, needing: 0 },
  });
  const list: EntityRecord[] = (await request("GET", "/api/entities/applications")).json();
  expect(counts).toEqual(countByStage(list.map(({ values }) => ({ stage: stageOf(values), waiting: values.waiting as WaitingState }))));
});

test("stage counts with no Applications are empty, and next is when a Follow-Up comes due", async () => {
  expect(await stageCounts()).toEqual({ counts: {}, next: null });

  const later = await application("Later Co");
  await moveTo(later.id, "Applied", iso(20));
  await patch(later.id, followUp(iso(23, 15)));
  expect((await stageCounts()).next).toBe(iso(23, 15));
  expect((await stageCounts()).counts[stage("Applied")]).toEqual({ applications: 1, needing: 0 });

  clock = new Date(iso(23, 15));
  expect((await stageCounts()).counts[stage("Applied")]).toEqual({ applications: 1, needing: 1 });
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
  expect(Object.values((await stageCounts()).counts).reduce((total, { applications }) => total + applications, 0)).toBe(61);
  expect(await statements(read)).toBe(few);
});
