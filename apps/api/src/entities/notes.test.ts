import { copy, type EntityRecord } from "@nextrole/shared";
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import { changes, contacts, mentions, notes } from "../db/schema.js";
import { withoutJournal } from "../journal/journal.js";
import { createTestApp, type TestApp } from "../test-app.js";

let testApp: TestApp;

beforeAll(async () => {
  testApp = await createTestApp();
});

afterAll(async () => {
  await testApp.close();
});

beforeEach(async () => {
  await withoutJournal(testApp.database.db, async (tx) => {
    await tx.delete(notes);
    await tx.delete(contacts);
    await tx.delete(mentions);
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

const get = async (id: string) => (await request("GET", `/api/entities/notes/${id}`)).json() as EntityRecord;

const changeCount = async () => (await testApp.database.db.select({ id: changes.id }).from(changes)).length;

const undo = async () => expect((await request("POST", "/api/changes/undo-latest", {})).statusCode).toBe(200);

const mentioning = (id: string, label: string) => ({
  type: "doc",
  content: [{ type: "paragraph", content: [{ type: "text", text: "Ask " }, { type: "mention", attrs: { type: "contacts", id, label } }] }],
});

test("a Note starts with no reminder, Never repeating and Open, and its title is required", async () => {
  const note = await create("notes", { title: "Ideas" });
  expect(note.values).toMatchObject({ title: "Ideas", body: null, reminder: null, repeat: "never", state: "open" });

  const refused = await request("POST", "/api/entities/notes", { body: null });
  expect(refused.statusCode).toBe(400);
  expect(refused.json().errors.title).toBe(copy.fields.value.required(copy.records.notes.title));
});

test("a reminder is a day with an optional time, kept as sent", async () => {
  const dayOnly = await create("notes", { title: "Pay rent", reminder: { at: "2026-12-01T00:00:00.000Z", timed: false } });
  expect(dayOnly.values.reminder).toEqual({ at: "2026-12-01T00:00:00.000Z", timed: false });
  const timed = await create("notes", { title: "Call back", reminder: { at: "2026-12-01T15:30:00+01:00", timed: true } });
  expect((await get(timed.id)).values.reminder).toEqual({ at: "2026-12-01T14:30:00.000Z", timed: true });
  const cleared = await request("PATCH", `/api/entities/notes/${timed.id}`, { reminder: null });
  expect(cleared.json().data.values.reminder).toBeNull();
});

test("the table refuses a time with no date", async () => {
  await expect(
    withoutJournal(testApp.database.db, (tx) => tx.execute(sql`INSERT INTO notes (title, repeat, state, reminder_timed) VALUES ('Bad', 'never', 'open', true)`)),
  ).rejects.toMatchObject({ cause: { constraint: "notes_reminder_date" } });
});

test("create, edit, Done and delete are each one change, and undo takes each back", async () => {
  const before = await changeCount();
  const note = await create("notes", { title: "Update CV", reminder: { at: "2026-12-01T00:00:00.000Z", timed: false } });
  expect(await changeCount()).toBe(before + 1);

  expect((await request("PATCH", `/api/entities/notes/${note.id}`, { title: "Update the CV" })).statusCode).toBe(200);
  expect((await request("PATCH", `/api/entities/notes/${note.id}`, { state: "done" })).statusCode).toBe(200);
  expect(await changeCount()).toBe(before + 3);

  await undo();
  expect((await get(note.id)).values.state).toBe("open");
  await undo();
  expect((await get(note.id)).values.title).toBe("Update CV");

  expect((await request("DELETE", `/api/entities/notes/${note.id}`, {})).statusCode).toBe(200);
  expect((await request("GET", `/api/entities/notes/${note.id}`)).statusCode).toBe(404);
  await undo();
  expect((await get(note.id)).values.title).toBe("Update CV");
  await undo();
  expect((await request("GET", `/api/entities/notes/${note.id}`)).statusCode).toBe(404);
});

test("Done and Not Done are labeled as the user did them, so their undo never names State", async () => {
  const note = await create("notes", { title: "Update CV", reminder: { at: "2026-12-01T00:00:00.000Z", timed: false } });
  const done = await request("PATCH", `/api/entities/notes/${note.id}`, { state: "done" });
  expect(done.json().change.label).toBe(copy.records.notes.markDone.done("Update CV"));
  const undone = await request("POST", `/api/changes/${done.json().change.id}/undo`, {});
  expect(undone.json().undone.label).toBe(copy.records.notes.markDone.done("Update CV"));

  await request("PATCH", `/api/entities/notes/${note.id}`, { state: "done" });
  const reopened = await request("PATCH", `/api/entities/notes/${note.id}`, { state: "open" });
  expect(reopened.json().change.label).toBe(copy.records.notes.markNotDone.done("Update CV"));
  expect(copy.records.notes.markNotDone.done("Update CV")).toBe("Reminder “Update CV” marked not done");
  expect(copy.records.notes.markDone.done("Update CV")).toBe("Reminder “Update CV” marked done");
});

test("setting Repeat writes State Open in the same change, so a stored Done cannot come back with Never, and undo restores both", async () => {
  const note = await create("notes", { title: "Weekly review", reminder: { at: "2026-12-01T00:00:00.000Z", timed: false }, state: "done" });
  const before = await changeCount();
  const repeated = await request("PATCH", `/api/entities/notes/${note.id}`, { repeat: "weekly" });
  expect(repeated.json().data.values).toMatchObject({ repeat: "weekly", state: "open" });
  expect(await changeCount()).toBe(before + 1);
  expect((await request("PATCH", `/api/entities/notes/${note.id}`, { repeat: "never" })).json().data.values).toMatchObject({ repeat: "never", state: "open" });

  await undo();
  await undo();
  expect((await get(note.id)).values).toMatchObject({ repeat: "never", state: "done" });
});

test("a new Reminder date reopens a done Note in the same change; clearing the date leaves State alone; undo restores both", async () => {
  const note = await create("notes", { title: "Book a mock interview", reminder: { at: "2026-11-27T00:00:00.000Z", timed: false }, state: "done" });
  const moved = await request("PATCH", `/api/entities/notes/${note.id}`, { reminder: { at: "2026-12-04T00:00:00.000Z", timed: false } });
  expect(moved.json().data.values).toMatchObject({ reminder: { at: "2026-12-04T00:00:00.000Z", timed: false }, state: "open" });
  expect(moved.json().change.label).toBe(copy.changes.changed(copy.records.notes.reminder, "Book a mock interview"));
  await undo();
  expect((await get(note.id)).values).toMatchObject({ reminder: { at: "2026-11-27T00:00:00.000Z", timed: false }, state: "done" });

  const cleared = await request("PATCH", `/api/entities/notes/${note.id}`, { reminder: null });
  expect(cleared.json().data.values).toMatchObject({ reminder: null, state: "done" });
});

test("a bulk set of Repeat writes State Open on every Note it sets", async () => {
  const done = { reminder: { at: "2026-11-27T00:00:00.000Z", timed: false }, state: "done" };
  const ids = [(await create("notes", { title: "A", ...done })).id, (await create("notes", { title: "B", ...done })).id];
  expect((await request("PATCH", "/api/entities/notes", { ids, values: { repeat: "daily" } })).statusCode).toBe(200);
  for (const id of ids) expect((await get(id)).values).toMatchObject({ repeat: "daily", state: "open" });
});

test("a monthly Done keeps the day it names; a date or Repeat the user sets forgets it; undo brings the day back", async () => {
  const note = await create("notes", { title: "Pay rent", reminder: { at: "2027-01-31T00:00:00.000Z", timed: false }, repeat: "monthly" });
  expect(note.values.repeatDay).toBeNull();

  const done = await request("PATCH", `/api/entities/notes/${note.id}`, { reminder: { at: "2027-02-28T00:00:00.000Z", timed: false }, repeatDay: 31, state: "open" });
  expect(done.json().data.values).toMatchObject({ reminder: { at: "2027-02-28T00:00:00.000Z", timed: false }, repeatDay: 31, state: "open" });
  expect(done.json().change.label).toBe(copy.records.notes.markDone.done("Pay rent"));

  const timed = await request("PATCH", `/api/entities/notes/${note.id}`, { reminder: { at: "2027-02-28T09:30:00.000Z", timed: true }, repeatDay: 31 });
  expect(timed.json().data.values.repeatDay).toBe(31);
  expect(timed.json().change.label).toBe(copy.changes.changed(copy.records.notes.reminder, "Pay rent"));
  await undo();

  const moved = await request("PATCH", `/api/entities/notes/${note.id}`, { reminder: { at: "2027-03-10T00:00:00.000Z", timed: false } });
  expect(moved.json().data.values.repeatDay).toBeNull();
  expect(moved.json().change.label).toBe(copy.changes.changed(copy.records.notes.reminder, "Pay rent"));
  await undo();
  expect((await get(note.id)).values).toMatchObject({ reminder: { at: "2027-02-28T00:00:00.000Z", timed: false }, repeatDay: 31 });

  expect((await request("PATCH", `/api/entities/notes/${note.id}`, { repeat: "weekly" })).json().data.values.repeatDay).toBeNull();
  await undo();
  expect((await get(note.id)).values.repeatDay).toBe(31);

  await undo();
  expect((await get(note.id)).values).toMatchObject({ reminder: { at: "2027-01-31T00:00:00.000Z", timed: false }, repeatDay: null });
});

test("a weekly Reminder's chosen days are kept in week order, cleared when Repeat leaves Weekly, and undo brings them back", async () => {
  const note = await create("notes", { title: "Gym", reminder: { at: "2026-11-29T00:00:00.000Z", timed: false }, repeat: "weekly" });
  expect(note.values.weekdays).toEqual([]);

  const chosen = await request("PATCH", `/api/entities/notes/${note.id}`, { weekdays: [5, 0, 1] });
  expect(chosen.json().data.values).toMatchObject({ weekdays: [0, 1, 5], reminder: { at: "2026-11-29T00:00:00.000Z", timed: false } });
  expect(chosen.json().change.label).toBe(copy.changes.changed(copy.records.notes.weekdays, "Gym"));

  expect((await request("PATCH", `/api/entities/notes/${note.id}`, { repeat: "daily" })).json().data.values.weekdays).toEqual([]);
  await undo();
  expect((await get(note.id)).values).toMatchObject({ repeat: "weekly", weekdays: [0, 1, 5] });
  await undo();
  expect((await get(note.id)).values.weekdays).toEqual([]);
});

test("chosen days are days of the week, each once", async () => {
  const note = await create("notes", { title: "Gym", reminder: { at: "2026-11-29T00:00:00.000Z", timed: false }, repeat: "weekly" });
  for (const weekdays of [[7], [-1], [1.5], [1, 1], "mon"]) expect((await request("PATCH", `/api/entities/notes/${note.id}`, { weekdays })).statusCode).toBe(400);
});

test("the day kept is a whole day of the month", async () => {
  const note = await create("notes", { title: "Pay rent", reminder: { at: "2027-01-31T00:00:00.000Z", timed: false }, repeat: "monthly" });
  for (const repeatDay of [0, 32, 1.5]) expect((await request("PATCH", `/api/entities/notes/${note.id}`, { reminder: note.values.reminder, repeatDay })).statusCode).toBe(400);
});

test("Pin and Unpin are one change each, named as the user did them, and undo takes each back", async () => {
  const note = await create("notes", { title: "Interview prep" });
  expect(note.values.pinned).toBe(false);
  const before = await changeCount();
  const pinned = await request("PATCH", `/api/entities/notes/${note.id}`, { pinned: true });
  expect(pinned.json().data.values.pinned).toBe(true);
  expect(pinned.json().change.label).toBe(copy.records.notes.pin.done("Interview prep"));
  const unpinned = await request("PATCH", `/api/entities/notes/${note.id}`, { pinned: false });
  expect(unpinned.json().change.label).toBe(copy.records.notes.pin.undone("Interview prep"));
  expect(await changeCount()).toBe(before + 2);
  await undo();
  expect((await get(note.id)).values.pinned).toBe(true);
  await undo();
  expect((await get(note.id)).values.pinned).toBe(false);
});

test("a Note's color is a Palette color or none, and starts as none", async () => {
  const palette = (await request("GET", "/api/option-lists/palette")).json() as { id: string }[];
  const color = palette[0]?.id as string;
  const note = await create("notes", { title: "Ideas" });
  expect(note.values.color).toBeNull();
  expect((await request("PATCH", `/api/entities/notes/${note.id}`, { color })).json().data.values.color).toBe(color);
  expect((await request("PATCH", `/api/entities/notes/${note.id}`, { color: null })).json().data.values.color).toBeNull();
});

test("a Note's text mentions records, which list the Note under Mentioned In until the mention goes", async () => {
  const lena = await create("contacts", { name: "Lena Hartmann" });
  const note = await create("notes", { title: "Coffee", body: mentioning(lena.id, "Lena Hartmann") });
  const mentionedIn = async () => (await request("GET", `/api/mentions?to=${lena.id}`)).json().map((found: { type: string; title: string }) => [found.type, found.title]);
  expect(await mentionedIn()).toEqual([["notes", "Coffee"]]);

  expect((await request("PATCH", `/api/entities/notes/${note.id}`, { body: null })).statusCode).toBe(200);
  expect(await mentionedIn()).toEqual([]);
  await undo();
  expect(await mentionedIn()).toEqual([["notes", "Coffee"]]);
});
