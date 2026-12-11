import { blockValues, copy, type DatedAnswer, datedQuery, type EntityRecord, remindersQuery } from "@nextrole/shared";
import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import { blocks, notes, notificationStates, settings } from "../db/schema.js";
import { withoutJournal } from "../journal/journal.js";
import { createTestApp, type TestApp } from "../test-app.js";

let testApp: TestApp;
let clock: Date;

const at = (day: number, time: string) => `2026-11-${String(day).padStart(2, "0")}T${time}:00.000Z`;
const outreach = blockValues({ start: at(23, "09:00"), end: at(23, "10:00") });
const endError = copy.server.records.endAfterStartError(copy.records.blocks.end, copy.records.blocks.start);

beforeAll(async () => {
  testApp = await createTestApp({ now: () => clock });
});

afterAll(async () => {
  await testApp.close();
});

beforeEach(async () => {
  clock = new Date(at(23, "12:00"));
  await withoutJournal(testApp.database.db, async (tx) => {
    await tx.delete(blocks);
    await tx.delete(notes);
    await tx.delete(settings);
    await tx.delete(notificationStates);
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

const read = async (url: string) => {
  const response = await request("GET", url);
  expect(response.statusCode, response.body).toBe(200);
  return response.json();
};

test("an end not after the start is refused at End, on create and on a change of either time", async () => {
  for (const end of [at(23, "08:00"), at(23, "09:00")]) {
    const refused = await request("POST", "/api/entities/blocks", { name: "Outreach", ...outreach, end });
    expect(refused.statusCode).toBe(400);
    expect(refused.json()).toEqual({ message: endError, errors: { end: endError } });
  }
  const { id } = await create("blocks", { name: "Outreach", ...outreach });

  for (const patch of [{ end: at(23, "08:30") }, { start: { at: at(23, "11:00"), timed: true } }]) {
    const refused = await request("PATCH", `/api/entities/blocks/${id}`, patch);
    expect(refused.statusCode).toBe(400);
    expect(refused.json().errors).toEqual({ end: endError });
  }
  expect((await read(`/api/entities/blocks/${id}`)).values).toMatchObject(outreach);
});

test("a move and a change of length name the Block in the undo history", async () => {
  const { id } = await create("blocks", { name: "Outreach", ...outreach });

  const moved = await request("PATCH", `/api/entities/blocks/${id}`, blockValues({ start: at(24, "13:00"), end: at(24, "14:00") }));
  expect(moved.json().change.label).toBe(copy.changes.moved(copy.terms.block, "Outreach"));
  const longer = await request("PATCH", `/api/entities/blocks/${id}`, { end: at(24, "15:00") });
  expect(longer.json().change.label).toBe(copy.changes.changed(copy.records.blocks.time, "Outreach"));
});

test("a Block never shows as a Reminder: the inbox, its unread count, the digest, the reminders read and Waiting answer as if it were not there", async () => {
  expect((await request("PATCH", "/api/settings", { notifyDigest: true, digestTime: "08:00" })).statusCode).toBe(200);
  await create("notes", { title: "Update CV", reminder: { at: at(22, "00:00"), timed: false } });
  const seen = async () => ({
    inbox: await read("/api/notifications?timeZone=UTC"),
    unread: await read("/api/notifications?timeZone=UTC&unread=true"),
    reminders: await read(remindersQuery("UTC")),
    waiting: await read("/api/waiting"),
  });
  const without = [await seen()];
  clock = new Date(at(23, "16:30"));
  without.push(await seen());

  const made: [name: string, start: string, end: string][] = [
    ["Earlier", at(22, "09:00"), at(22, "10:00")],
    ["Now", at(23, "11:00"), at(23, "12:30")],
    ["Later", at(23, "16:00"), at(23, "17:00")],
  ];
  for (const [name, start, end] of made) {
    await create("blocks", { name, ...blockValues({ start, end }) });
  }
  const week = (await read(datedQuery({ from: "2026-11-22", to: "2026-11-23", timeZone: "UTC" }))) as DatedAnswer;
  expect(week.items.filter((item) => item.type === "blocks").map((item) => item.title)).toEqual(["Earlier", "Now", "Later"]);

  clock = new Date(at(23, "12:00"));
  expect(await seen()).toEqual(without[0]);
  clock = new Date(at(23, "16:30"));
  expect(await seen()).toEqual(without[1]);
  const { notifications, unread } = without[1]?.inbox ?? {};
  expect(unread).toBe(2);
  expect(notifications.find((notification: { kind: string }) => notification.kind === "digest")?.facts).toEqual({ counts: { reminderDue: 1 } });
});
