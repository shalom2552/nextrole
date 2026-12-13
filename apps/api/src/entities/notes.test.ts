import { copy, type EntityRecord, type RichTextDoc } from "@nextrole/shared";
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
  content: [
    {
      type: "paragraph",
      content: [
        { type: "text", text: "Ask " },
        { type: "mention", attrs: { type: "contacts", id, label } },
      ],
    },
  ],
});

const once = (at: string, timed = false) => ({ at, timed, repeat: "never", days: [], anchor: null });

test("a Note starts with no Reminder and Open, and its title is required", async () => {
  const note = await create("notes", { title: "Ideas" });
  expect(note.values).toMatchObject({ title: "Ideas", body: null, reminder: null, state: "open" });

  const refused = await request("POST", "/api/entities/notes", { body: null });
  expect(refused.statusCode).toBe(400);
  expect(refused.json().errors.title).toBe(copy.fields.value.required(copy.records.notes.title));
});

test("a Reminder is a day with an optional time and repeat, kept as one value", async () => {
  const dayOnly = await create("notes", { title: "Pay rent", reminder: { at: "2026-12-01T00:00:00.000Z", timed: false } });
  expect(dayOnly.values.reminder).toEqual(once("2026-12-01T00:00:00.000Z"));
  const timed = await create("notes", { title: "Call back", reminder: { at: "2026-12-01T15:30:00+01:00", timed: true, repeat: "weekly", days: [5, 1] } });
  expect((await get(timed.id)).values.reminder).toEqual({ ...once("2026-12-01T14:30:00.000Z", true), repeat: "weekly", days: [1, 5] });
  const monthly = await create("notes", { title: "Rent", reminder: { at: "2027-02-28T00:00:00.000Z", repeat: "monthly", anchor: 31 } });
  expect((await get(monthly.id)).values.reminder).toEqual({ ...once("2027-02-28T00:00:00.000Z"), repeat: "monthly", anchor: 31 });
  const ending = await create("notes", { title: "Stretch", reminder: { at: "2026-12-01T00:00:00.000Z", repeat: "daily", until: "2026-12-20" } });
  expect((await get(ending.id)).values.reminder).toEqual({ ...once("2026-12-01T00:00:00.000Z"), repeat: "daily", until: "2026-12-20" });
  const stepped = await create("notes", { title: "Review", reminder: { at: "2026-12-01T00:00:00.000Z", repeat: "monthly", every: 2, until: "2027-12-31" } });
  expect((await get(stepped.id)).values.reminder).toEqual({ ...once("2026-12-01T00:00:00.000Z"), repeat: "monthly", every: 2, until: "2027-12-31" });
  const single = await create("notes", { title: "Walk", reminder: { at: "2026-12-01T00:00:00.000Z", repeat: "daily", every: 1 } });
  expect((await get(single.id)).values.reminder).toEqual({ ...once("2026-12-01T00:00:00.000Z"), repeat: "daily" });
  const cleared = await request("PATCH", `/api/entities/notes/${timed.id}`, { reminder: null });
  expect(cleared.json().data.values.reminder).toBeNull();
  expect(cleared.json().change.label).toBe(copy.changes.removed(copy.records.notes.reminder, "Call back"));
});

test("a bad repeat, day or day of the month is refused", async () => {
  const note = await create("notes", { title: "Gym" });
  for (const reminder of [
    { at: "2026-11-29T00:00:00.000Z", repeat: "yearly" },
    { at: "2026-11-29T00:00:00.000Z", repeat: "weekly", days: [7] },
    { at: "2026-11-29T00:00:00.000Z", repeat: "weekly", days: [1, 1] },
    { at: "2026-11-29T00:00:00.000Z", repeat: "monthly", anchor: 32 },
    { at: null, repeat: "daily" },
    { at: "2026-11-29T00:00:00.000Z", until: "2026-12-31" },
    { at: "2026-11-29T00:00:00.000Z", repeat: "daily", until: "2026-11-28" },
    { at: "2026-11-29T00:00:00.000Z", repeat: "daily", every: 0 },
    { at: "2026-11-29T00:00:00.000Z", repeat: "daily", every: 100 },
  ]) {
    expect((await request("PATCH", `/api/entities/notes/${note.id}`, { reminder })).statusCode, JSON.stringify(reminder)).toBe(400);
  }
});

test("the table holds a Reminder whole: no time, repeat, days, day of the month, end day or every N without a date, days only on Weekly, an end day only on a repeat, every N from 1 to 99", async () => {
  const insert = (columns: string, values: string) =>
    withoutJournal(testApp.database.db, (tx) => tx.execute(sql.raw(`INSERT INTO notes (title, state, ${columns}) VALUES ('Bad', 'open', ${values})`)));
  await expect(insert("reminder_timed", "true")).rejects.toMatchObject({ cause: { constraint: "notes_reminder_date" } });
  await expect(insert("reminder_repeat", "'daily'")).rejects.toMatchObject({ cause: { constraint: "notes_reminder_date" } });
  await expect(insert("reminder_at, reminder_timed, reminder_repeat", "now(), false, 'yearly'")).rejects.toMatchObject({ cause: { constraint: "notes_reminder_repeat_known" } });
  await expect(insert("reminder_at, reminder_timed, reminder_repeat, reminder_days", "now(), false, 'daily', '{1}'")).rejects.toMatchObject({ cause: { constraint: "notes_reminder_days_known" } });
  await expect(insert("reminder_at, reminder_timed, reminder_repeat, reminder_anchor", "now(), false, 'weekly', 31")).rejects.toMatchObject({ cause: { constraint: "notes_reminder_anchor_known" } });
  await expect(insert("reminder_at, reminder_timed, reminder_repeat, reminder_until", "now(), false, 'never', '2026-12-31'")).rejects.toMatchObject({
    cause: { constraint: "notes_reminder_until_known" },
  });
  await expect(insert("reminder_until", "'2026-12-31'")).rejects.toMatchObject({ cause: { constraint: "notes_reminder_until_known" } });
  await expect(insert("reminder_every", "1")).rejects.toMatchObject({ cause: { constraint: "notes_reminder_every_known" } });
  await expect(insert("reminder_at, reminder_timed, reminder_repeat, reminder_every", "now(), false, 'daily', 100")).rejects.toMatchObject({ cause: { constraint: "notes_reminder_every_known" } });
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

test("a Reminder written reopens a done Note in the same change; removing it leaves State alone; undo restores the whole value", async () => {
  const note = await create("notes", { title: "Book a mock interview", reminder: { at: "2026-11-27T00:00:00.000Z", timed: false }, state: "done" });
  const weekly = { ...once("2026-12-04T09:00:00.000Z", true), repeat: "weekly", days: [1, 3] };
  const before = await changeCount();
  const moved = await request("PATCH", `/api/entities/notes/${note.id}`, { reminder: weekly });
  expect(moved.json().data.values).toMatchObject({ reminder: weekly, state: "open" });
  expect(moved.json().change.label).toBe(copy.changes.changed(copy.records.notes.reminder, "Book a mock interview"));
  expect(await changeCount()).toBe(before + 1);
  await undo();
  expect((await get(note.id)).values).toMatchObject({ reminder: once("2026-11-27T00:00:00.000Z"), state: "done" });

  await request("PATCH", `/api/entities/notes/${note.id}`, { reminder: weekly });
  const removed = await request("PATCH", `/api/entities/notes/${note.id}`, { reminder: null });
  expect(removed.json().data.values).toMatchObject({ reminder: null, state: "open" });
  await undo();
  expect((await get(note.id)).values.reminder).toEqual(weekly);
});

test("a repeat Done writes the next date and Open as one change, labeled Done", async () => {
  const note = await create("notes", { title: "Pay rent", reminder: { at: "2027-01-31T00:00:00.000Z", repeat: "monthly" } });
  const next = { ...once("2027-02-28T00:00:00.000Z"), repeat: "monthly", anchor: 31 };
  const done = await request("PATCH", `/api/entities/notes/${note.id}`, { reminder: next, state: "open" });
  expect(done.json().data.values).toMatchObject({ reminder: next, state: "open" });
  expect(done.json().change.label).toBe(copy.records.notes.markDone.done("Pay rent"));
  await undo();
  expect((await get(note.id)).values.reminder).toEqual({ ...once("2027-01-31T00:00:00.000Z"), repeat: "monthly" });
});

test("a bulk set of a Reminder writes State Open on every Note it sets", async () => {
  const done = { reminder: { at: "2026-11-27T00:00:00.000Z", timed: false }, state: "done" };
  const ids = [(await create("notes", { title: "A", ...done })).id, (await create("notes", { title: "B", ...done })).id];
  const daily = { ...once("2026-11-28T00:00:00.000Z"), repeat: "daily" };
  expect((await request("PATCH", "/api/entities/notes", { ids, values: { reminder: daily } })).statusCode).toBe(200);
  for (const id of ids) expect((await get(id)).values).toMatchObject({ reminder: daily, state: "open" });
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

test("every read of a Note gives each mention its record's current name, and marks a deleted record's mention gone with the saved name", async () => {
  const lena = await create("contacts", { name: "Lena Hartmann" });
  const note = await create("notes", { title: "Coffee", body: mentioning(lena.id, "Lena") });
  const mention = (record: EntityRecord) => (record.values.body as RichTextDoc).content?.[0]?.content?.[1]?.attrs;
  expect((await request("PATCH", `/api/entities/contacts/${lena.id}`, { name: "Lena Weber" })).statusCode).toBe(200);
  const listed = (await request("GET", "/api/entities/notes")).json() as EntityRecord[];
  const live = mention(listed.find((record) => record.id === note.id) as EntityRecord);
  expect(live).toMatchObject({ label: "Lena Weber" });
  expect(live).not.toHaveProperty("gone");

  expect((await request("DELETE", `/api/entities/contacts/${lena.id}`)).statusCode).toBe(200);
  expect(mention(await get(note.id))).toMatchObject({ label: "Lena", gone: true });
});
