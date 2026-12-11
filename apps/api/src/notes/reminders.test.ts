import { type EntityRecord, type RemindersCut, remindersQuery, showMax } from "@nextrole/shared";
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

async function note(
  title: string,
  reminder: { at: string; timed: boolean; repeat?: string; days?: number[]; anchor?: number; every?: number; until?: string } | null = null,
  values: object = {},
): Promise<EntityRecord> {
  const response = await inject("POST", "/api/entities/notes", { title, reminder, ...values });
  expect(response.statusCode, response.body).toBe(200);
  return response.json().data;
}

async function shown(timeZone = "UTC"): Promise<RemindersCut> {
  const response = await inject("GET", remindersQuery(timeZone));
  expect(response.statusCode, response.body).toBe(200);
  return response.json();
}

const titles = async () => (await shown()).reminders.map((one) => one.title);

const insert = (rows: { title: string; at: Date }[]) =>
  withoutJournal(testApp.database.db, (tx) => tx.insert(notes).values(rows.map(({ title, at }) => ({ title, reminderAt: at, reminderTimed: true, reminderRepeat: "never", state: "open" }))));

test("the answer is every open Reminder, the due ones oldest first, then the ones ahead soonest first, with a weekly one's chosen days, and counts them all", async () => {
  const cv = await note("Update CV", { at: iso(23, 9), timed: true });
  const rent = await note("Pay rent", { at: iso(20, 0), timed: false });
  const weekly = await note("Weekly review", { at: iso(22, 0), timed: false, repeat: "weekly", days: [1, 3] }, { state: "done" });
  const domain = await note("Domain", { at: iso(24, 0), timed: false });
  const mock = await note("Mock interview", { at: iso(25, 15), timed: true });
  await note("Ideas");
  await note("Sent the CV", { at: iso(21), timed: false }, { state: "done" });

  expect(await shown()).toEqual({
    reminders: [
      { type: "notes", id: rent.id, title: "Pay rent", at: iso(20, 0), timed: false, repeat: "never", days: [], anchor: null },
      { type: "notes", id: weekly.id, title: "Weekly review", at: iso(22, 0), timed: false, repeat: "weekly", days: [1, 3], anchor: null },
      { type: "notes", id: cv.id, title: "Update CV", at: iso(23, 9), timed: true, repeat: "never", days: [], anchor: null },
      { type: "notes", id: domain.id, title: "Domain", at: iso(24, 0), timed: false, repeat: "never", days: [], anchor: null },
      { type: "notes", id: mock.id, title: "Mock interview", at: iso(25, 15), timed: true, repeat: "never", days: [], anchor: null },
    ],
    total: 5,
  });
});

test("Done drops a Reminder, a new date moves it to its place, and undo brings each back", async () => {
  const cv = await note("Update CV", { at: iso(22), timed: false });
  const weekly = await note("Weekly review", { at: iso(21), timed: false, repeat: "weekly" });
  await note("Domain", { at: iso(25), timed: false });

  expect((await inject("PATCH", `/api/entities/notes/${cv.id}`, { state: "done" })).statusCode).toBe(200);
  expect((await inject("PATCH", `/api/entities/notes/${weekly.id}`, { reminder: { at: iso(28), timed: false, repeat: "weekly" } })).statusCode).toBe(200);
  expect(await titles()).toEqual(["Domain", "Weekly review"]);

  for (let n = 0; n < 2; n++) expect((await inject("POST", "/api/changes/undo-latest", {})).statusCode).toBe(200);
  expect(await titles()).toEqual(["Weekly review", "Update CV", "Domain"]);
});

test("a monthly Reminder answers with the day of the month it keeps, so a Done from anywhere keeps it", async () => {
  const rent = await note("Pay rent", { at: iso(20, 0), timed: false, repeat: "monthly" });
  expect((await inject("PATCH", `/api/entities/notes/${rent.id}`, { reminder: { at: iso(28, 0), timed: false, repeat: "monthly", anchor: 31 }, state: "open" })).statusCode).toBe(200);
  expect((await shown()).reminders).toEqual([{ type: "notes", id: rent.id, title: "Pay rent", at: iso(28, 0), timed: false, repeat: "monthly", days: [], anchor: 31 }]);
});

test("a Reminder every N answers with its step and end day, so a Done from anywhere keeps them", async () => {
  const review = await note("Review", { at: iso(20, 0), timed: false, repeat: "weekly", every: 2, until: "2027-03-01" });
  const once = await note("Call", { at: iso(21, 0), timed: false });
  expect((await shown()).reminders).toEqual([
    { type: "notes", id: review.id, title: "Review", at: iso(20, 0), timed: false, repeat: "weekly", days: [], anchor: null, every: 2, until: "2027-03-01" },
    { type: "notes", id: once.id, title: "Call", at: iso(21, 0), timed: false, repeat: "never", days: [], anchor: null },
  ]);
});

test("the rows are cut to the largest Show choice across due and ahead ones, and the total counts every open Reminder", async () => {
  await insert(Array.from({ length: showMax + 5 }, (_, n) => ({ title: `Note ${n}`, at: new Date(Date.UTC(2026, 10, 10 + n, 9)) })));

  const answer = await shown();
  expect(answer.reminders.map((one) => one.title)).toEqual(Array.from({ length: showMax }, (_, n) => `Note ${n}`));
  expect(answer.reminders.some((one) => Date.parse(one.at) > clock.getTime())).toBe(true);
  expect(answer.total).toBe(showMax + 5);
});

test("the answer takes the same statements for a few Notes as for many", async () => {
  const count = () => countStatements(() => inject("GET", remindersQuery("UTC")));
  await note("One due", { at: iso(22), timed: false });
  await note("One ahead", { at: iso(28), timed: false });
  const few = await count();
  await insert(Array.from({ length: 60 }, (_, n) => ({ title: `Note ${n}`, at: new Date(Date.UTC(2026, 10, n % 2 === 0 ? 10 : 28, n % 24)) })));

  expect(await count()).toBe(few);
});

test("Reminders on one day sort by the asked zone's day, then the one made first", async () => {
  const late = await note("Late call", { at: "2026-11-24T22:30:00.000Z", timed: true });
  const plain = await note("Plain", { at: "2026-11-25T00:00:00.000Z", timed: false });
  const twin = await note("Twin", { at: "2026-11-25T00:00:00.000Z", timed: false });
  expect((await shown("Asia/Jerusalem")).reminders.map((one) => one.id)).toEqual([plain.id, twin.id, late.id]);
  expect((await shown("UTC")).reminders.map((one) => one.id)).toEqual([late.id, plain.id, twin.id]);
  expect((await inject("GET", "/api/reminders")).statusCode).toBe(400);
});
