import { type GoalCountsAnswer, goalCountsPath, goalCountsQuery, type Option, type WeekStart } from "@nextrole/shared";
import { inArray } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import { contacts, interactions, organizations } from "../db/schema.js";
import { withoutJournal } from "../journal/journal.js";
import { countStatements, createTestApp, optionNamed, type TestApp } from "../test-app.js";

let testApp: TestApp;
let stages: Option[];
let clock: Date;
let organization: string;

const now = new Date("2026-12-16T12:00:00.000Z");

beforeAll(async () => {
  testApp = await createTestApp({ now: () => clock });
  stages = (await request("GET", "/api/option-lists/stages")).json();
});

afterAll(async () => {
  await testApp.close();
});

beforeEach(async () => {
  clock = now;
  await withoutJournal(testApp.database.db, async (tx) => {
    await tx.delete(interactions);
    await tx.delete(organizations);
    await tx.delete(contacts);
  });
  organization = (await request("POST", "/api/entities/organizations", { name: "Acme" })).json().data.id;
});

function request(method: "GET" | "POST" | "PATCH", url: string, payload?: object) {
  return testApp.app.inject({ method, url, payload });
}

const countsUrl = (day: string, timeZone = "UTC", weekStart = "monday") => goalCountsQuery(day, timeZone, weekStart as WeekStart);

async function counts(day = "2026-12-16", timeZone?: string, weekStart?: string): Promise<GoalCountsAnswer> {
  const response = await request("GET", countsUrl(day, timeZone, weekStart));
  expect(response.statusCode, response.body).toBe(200);
  return response.json();
}

function stage(name: string): string {
  const found = stages.find((option) => option.name === name);
  if (!found) throw new Error(`no stage ${name}`);
  return found.id;
}

async function interaction(kind: string, direction: string, occurredAt: string): Promise<string> {
  const response = await request("POST", "/api/entities/interactions", { kind, direction, occurredAt, organizations: [organization] });
  expect(response.statusCode, response.body).toBe(200);
  return response.json().data.id;
}

async function application(path: [string, string][]): Promise<void> {
  const [[first, firstAt], ...rest] = path as [[string, string], ...[string, string][]];
  clock = new Date(firstAt);
  const created = await request("POST", "/api/entities/applications", {
    organization,
    role: await optionNamed(testApp, "roles", "Backend engineer"),
    stage: stage(first),
  });
  expect(created.statusCode, created.body).toBe(200);
  for (const [name, at] of rest) {
    clock = new Date(at);
    const moved = await request("PATCH", `/api/entities/applications/${created.json().data.id}`, { stage: stage(name) });
    expect(moved.statusCode, moved.body).toBe(200);
  }
  clock = now;
}

async function contact(name: string, createdAt: string): Promise<void> {
  const response = await request("POST", "/api/entities/contacts", { name });
  expect(response.statusCode, response.body).toBe(200);
  await withoutJournal(testApp.database.db, (tx) =>
    tx
      .update(contacts)
      .set({ createdAt: new Date(createdAt) })
      .where(inArray(contacts.id, [response.json().data.id])),
  );
}

test("counts each activity from the week's start up to now", async () => {
  await interaction("message", "outgoing", "2026-12-14T10:00:00.000Z");
  const archived = await interaction("message", "outgoing", "2026-12-16T11:00:00.000Z");
  expect((await request("POST", `/api/entities/interactions/${archived}/archive`)).statusCode).toBe(200);
  await interaction("message", "outgoing", "2026-12-13T10:00:00.000Z");
  await interaction("message", "outgoing", "2026-12-17T10:00:00.000Z");
  await interaction("message", "incoming", "2026-12-15T10:00:00.000Z");
  await interaction("call", "outgoing", "2026-12-15T11:00:00.000Z");
  await interaction("call", "incoming", "2026-12-16T10:00:00.000Z");
  await interaction("meeting", "outgoing", "2026-12-14T09:00:00.000Z");
  await interaction("meeting", "outgoing", "2026-12-18T09:00:00.000Z");

  await application([
    ["Wishlist", "2026-12-10T09:00:00.000Z"],
    ["Applied", "2026-12-15T09:00:00.000Z"],
  ]);
  await application([["Applied", "2026-12-14T09:00:00.000Z"]]);
  await application([
    ["Wishlist", "2026-12-09T09:00:00.000Z"],
    ["Applied", "2026-12-11T09:00:00.000Z"],
    ["Interviewing", "2026-12-15T09:00:00.000Z"],
  ]);
  await application([["Wishlist", "2026-12-15T09:00:00.000Z"]]);

  await contact("Lena", "2026-12-15T09:00:00.000Z");
  await contact("Omar", "2026-12-12T09:00:00.000Z");

  expect(await counts()).toEqual({
    from: "2026-12-14",
    to: "2026-12-20",
    counts: { applied: 2, messagesSent: 2, callsHeld: 3, peopleAdded: 1, repliesReceived: 2 },
  });
});

test("the week follows the asked week start and time zone", async () => {
  await interaction("message", "outgoing", "2026-12-13T23:30:00.000Z");

  expect((await counts("2026-12-16", "UTC", "monday")).counts.messagesSent).toBe(0);
  expect(await counts("2026-12-16", "UTC", "sunday")).toMatchObject({ from: "2026-12-13", to: "2026-12-19", counts: { messagesSent: 1 } });
  expect((await counts("2026-12-16", "Asia/Jerusalem", "monday")).counts.messagesSent).toBe(1);
  expect((await counts("2026-12-16", "America/Los_Angeles", "sunday")).counts.messagesSent).toBe(1);
  expect((await counts("2026-12-16", "America/Los_Angeles", "monday")).counts.messagesSent).toBe(0);
});

test("a day in last week answers all of last week", async () => {
  await interaction("message", "outgoing", "2026-12-07T08:00:00.000Z");
  await interaction("message", "outgoing", "2026-12-13T20:00:00.000Z");
  await interaction("message", "outgoing", "2026-12-14T08:00:00.000Z");

  expect(await counts("2026-12-09")).toMatchObject({ from: "2026-12-07", to: "2026-12-13", counts: { messagesSent: 2 } });
});

test("takes the same number of statements for few records and many", async () => {
  await interaction("message", "outgoing", "2026-12-14T10:00:00.000Z");
  await application([["Applied", "2026-12-14T09:00:00.000Z"]]);
  const few = await countStatements(() => request("GET", countsUrl("2026-12-16")));

  for (let n = 0; n < 12; n++) {
    await interaction("call", "incoming", "2026-12-15T10:00:00.000Z");
    await application([
      ["Wishlist", "2026-12-08T09:00:00.000Z"],
      ["Applied", "2026-12-15T09:00:00.000Z"],
    ]);
    await contact(`Person ${n}`, "2026-12-15T09:00:00.000Z");
  }
  expect(await countStatements(() => request("GET", countsUrl("2026-12-16")))).toBe(few);
  expect((await counts()).counts).toMatchObject({ applied: 13, peopleAdded: 12 });
});

test("a missing or wrong day, time zone or week start is refused", async () => {
  for (const url of [
    `${goalCountsPath}?timeZone=UTC&weekStart=monday`,
    countsUrl("2026-13-01"),
    `${goalCountsPath}?day=2026-12-16&weekStart=monday`,
    countsUrl("2026-12-16", "Mars/Base"),
    countsUrl("2026-12-16", "UTC", "friday"),
  ]) {
    expect((await request("GET", url)).statusCode, url).toBe(400);
  }
});
