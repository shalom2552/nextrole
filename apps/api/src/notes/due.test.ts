import { type EntityRecord, type RemindersDue, remindersDuePath, showMax } from "@nextrole/shared";
import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import { notes } from "../db/schema.js";
import { withoutJournal } from "../journal/journal.js";
import { countStatements, createTestApp, type TestApp } from "../test-app.js";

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
  await withoutJournal(testApp.database.db, (tx) => tx.delete(notes));
});

const inject = (method: "GET" | "POST" | "PATCH", url: string, payload?: object) => testApp.app.inject({ method, url, payload });

async function note(title: string, reminder: { at: string; timed: boolean } | null = null, values: object = {}): Promise<EntityRecord> {
  const response = await inject("POST", "/api/entities/notes", { title, reminder, ...values });
  expect(response.statusCode, response.body).toBe(200);
  return response.json().data;
}

async function due(): Promise<RemindersDue> {
  const response = await inject("GET", remindersDuePath);
  expect(response.statusCode, response.body).toBe(200);
  return response.json();
}

test("the answer is the open Reminders due now, oldest first, with how many are due and when the next one ahead is", async () => {
  const cv = await note("Update CV", { at: iso(23, 9), timed: true });
  const rent = await note("Pay rent", { at: iso(20, 0), timed: false });
  const weekly = await note("Weekly review", { at: iso(22, 0), timed: false }, { repeat: "weekly", state: "done" });
  await note("Ideas");
  await note("Sent the CV", { at: iso(21), timed: false }, { state: "done" });
  await note("Mock interview", { at: iso(25, 15), timed: true });
  await note("Domain", { at: iso(24, 0), timed: false });

  expect(await due()).toEqual({
    reminders: [
      { id: rent.id, title: "Pay rent", at: iso(20, 0), timed: false, repeat: "never" },
      { id: weekly.id, title: "Weekly review", at: iso(22, 0), timed: false, repeat: "weekly" },
      { id: cv.id, title: "Update CV", at: iso(23, 9), timed: true, repeat: "never" },
    ],
    total: 3,
    next: iso(24, 0),
    upcoming: { at: iso(24, 0), timed: false },
  });

  clock = new Date(iso(25, 15));
  expect((await due()).reminders.map((one) => one.title)).toEqual(["Pay rent", "Weekly review", "Update CV", "Domain", "Mock interview"]);
  expect((await due()).next).toBeNull();
});

test("Done drops a Reminder and a new date ahead moves it out; undo brings each back", async () => {
  const cv = await note("Update CV", { at: iso(22), timed: false });
  const weekly = await note("Weekly review", { at: iso(21), timed: false }, { repeat: "weekly" });

  expect((await inject("PATCH", `/api/entities/notes/${cv.id}`, { state: "done" })).statusCode).toBe(200);
  expect((await inject("PATCH", `/api/entities/notes/${weekly.id}`, { reminder: { at: iso(28), timed: false } })).statusCode).toBe(200);
  expect(await due()).toEqual({ reminders: [], total: 0, next: iso(28), upcoming: { at: iso(28), timed: false } });

  for (let n = 0; n < 2; n++) expect((await inject("POST", "/api/changes/undo-latest", {})).statusCode).toBe(200);
  expect((await due()).reminders.map((one) => one.id)).toEqual([weekly.id, cv.id]);
});

test("the rows are cut to the largest Show choice, and the total counts every due one", async () => {
  await withoutJournal(testApp.database.db, (tx) =>
    tx.insert(notes).values(Array.from({ length: showMax + 5 }, (_, n) => ({ title: `Note ${n}`, reminderAt: new Date(Date.UTC(2026, 10, 1, n)), reminderTimed: true, repeat: "never", state: "open" }))),
  );

  const answer = await due();
  expect(answer.reminders).toHaveLength(showMax);
  expect(answer.reminders[0]?.title).toBe("Note 0");
  expect(answer.total).toBe(showMax + 5);
});

test("the answer takes the same statements for a few Notes as for many", async () => {
  const count = () => countStatements(() => inject("GET", remindersDuePath));
  await note("One due", { at: iso(22), timed: false });
  await note("One ahead", { at: iso(28), timed: false });
  const few = await count();
  await withoutJournal(testApp.database.db, (tx) =>
    tx.insert(notes).values(Array.from({ length: 60 }, (_, n) => ({ title: `Note ${n}`, reminderAt: new Date(Date.UTC(2026, 10, n % 2 === 0 ? 10 : 28, n % 24)), reminderTimed: true, repeat: "never", state: "open" }))),
  );

  expect(await count()).toBe(few);
});
