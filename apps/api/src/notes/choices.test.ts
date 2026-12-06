import { copy, type EntityRecord, type NoteChoices, noteChoicesMax, noteChoicesShown } from "@nextrole/shared";
import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import { notes } from "../db/schema.js";
import { withoutJournal } from "../journal/journal.js";
import { countStatements, createTestApp, type TestApp } from "../test-app.js";

let testApp: TestApp;

beforeAll(async () => {
  testApp = await createTestApp();
});

afterAll(async () => {
  await testApp.close();
});

beforeEach(async () => {
  await withoutJournal(testApp.database.db, (tx) => tx.delete(notes));
});

const inject = (method: "GET" | "POST" | "PATCH", url: string, payload?: object) => testApp.app.inject({ method, url, payload });

async function create(values: object): Promise<EntityRecord> {
  const response = await inject("POST", "/api/entities/notes", values);
  expect(response.statusCode, response.body).toBe(200);
  return response.json().data;
}

const doc = (...lines: string[]) => ({ type: "doc", content: lines.map((line) => (line ? { type: "paragraph", content: [{ type: "text", text: line }] } : { type: "paragraph" })) });

const choices = async (query = ""): Promise<NoteChoices> => {
  const response = await inject("GET", `/api/notes/choices${query}`);
  expect(response.statusCode, response.body).toBe(200);
  return response.json();
};

test("choices are the open Reminders, then the newest edited Notes, each with its title, text and reminder", async () => {
  const older = await create({ title: "Salary research", body: doc("Berlin pays 85K.") });
  const dated = await create({ title: "Renew domain", reminder: { at: "2026-12-01T00:00:00.000Z", timed: false, repeat: "monthly" } });
  expect((await inject("PATCH", `/api/entities/notes/${older.id}`, { title: "Salary notes" })).statusCode).toBe(200);

  expect(await choices()).toEqual({
    notes: [
      {
        id: dated.id,
        title: "Renew domain",
        reminder: { at: "2026-12-01T00:00:00.000Z", timed: false, repeat: "monthly", days: [], anchor: null },
        state: "open",
        color: null,
        body: null,
        createdAt: dated.createdAt,
        updatedAt: dated.updatedAt,
      },
      { id: older.id, title: "Salary notes", reminder: null, state: "open", color: null, body: older.values.body, createdAt: older.createdAt, updatedAt: expect.any(String) },
    ],
    total: 2,
  });
});

test("every open Reminder is offered, however long ago its Note was edited", async () => {
  const old = await create({ title: "Old reminder", reminder: { at: "2026-12-01T00:00:00.000Z", timed: false } });
  for (let n = 0; n < noteChoicesShown; n++) await create({ title: `Note ${n}` });

  const shown = await choices();
  expect(shown.notes[0]?.id).toBe(old.id);
  expect(shown.notes).toHaveLength(noteChoicesShown + 1);
});

test("a mention reads its record's current name", async () => {
  const contact = (await inject("POST", "/api/entities/contacts", { name: "Dana Levi" })).json().data as EntityRecord;
  const mention = { type: "mention", attrs: { id: contact.id, type: "contacts", label: "Dana" } };
  await create({ title: "Call", body: { type: "doc", content: [{ type: "paragraph", content: [mention] }] } });
  expect((await inject("PATCH", `/api/entities/contacts/${contact.id}`, { name: "Dana Cohen" })).statusCode).toBe(200);

  const [call] = (await choices()).notes;
  expect(call?.body?.content?.[0]?.content?.[0]?.attrs?.label).toBe("Dana Cohen");
});

test("a choice carries its Note's color, so the picker shows it", async () => {
  const palette = (await inject("GET", "/api/option-lists/palette")).json() as { id: string }[];
  const color = palette[0]?.id as string;
  const colored = await create({ title: "Interview prep", color });

  expect((await choices()).notes.find((note) => note.id === colored.id)?.color).toBe(color);
});

test("pinned Notes come first, each part newest edited first", async () => {
  const pinned = await create({ title: "Interview prep", pinned: true });
  const newer = await create({ title: "Salary research" });
  expect((await choices()).notes.map((note) => [note.id, note.title])).toEqual([
    [pinned.id, "Interview prep"],
    [newer.id, "Salary research"],
  ]);
});

test("done Reminders come last, so they do not take the places of open ones", async () => {
  const done = await create({ title: "Book a mock", pinned: true, state: "done", reminder: { at: "2026-12-01T00:00:00.000Z", timed: false } });
  const open = await create({ title: "Salary research" });
  expect((await choices()).notes.map((note) => note.id)).toEqual([open.id, done.id]);
});

test("a long text is cut to the excerpt", async () => {
  await create({ title: "Long", body: doc("word ".repeat(400)) });

  const [long] = (await choices()).notes;
  expect(JSON.stringify(long?.body).length).toBeLessThan(2000);
});

test("a search matches the title or the text, any case, with % and _ taken as typed", async () => {
  const byTitle = await create({ title: "Call Dana" });
  const byText = await create({ title: "Prep", body: doc("Ask DANA about on-call") });
  await create({ title: "Unrelated" });
  const percent = await create({ title: "Raise 10% ask" });

  expect((await choices("?search=dana")).notes.map((note) => note.id)).toEqual([byText.id, byTitle.id]);
  expect((await choices("?search=dana")).total).toBe(2);
  expect((await choices("?search=%25")).notes.map((note) => note.id)).toEqual([percent.id]);
  expect((await choices("?search=_")).notes).toEqual([]);
  expect((await choices("?search=%20%20")).total).toBe(4);
});

test("the answer is cut to the limit asked, 20 by default and 50 at most, and the total counts every match", async () => {
  for (let n = 0; n < noteChoicesMax + 3; n++) await create({ title: `Note ${n}` });

  const shown = await choices();
  expect(shown.notes).toHaveLength(noteChoicesShown);
  expect(shown.total).toBe(noteChoicesMax + 3);
  expect(shown.notes[0]?.title).toBe(`Note ${noteChoicesMax + 2}`);
  expect((await choices("?limit=5")).notes).toHaveLength(5);
  expect((await choices("?limit=500")).notes).toHaveLength(noteChoicesMax);
});

test.each([["0"], ["-1"], ["two"], ["1.5"]])("a limit of %s is refused", async (limit) => {
  const response = await inject("GET", `/api/notes/choices?limit=${limit}`);
  expect(response.statusCode).toBe(400);
  expect(response.json()).toEqual({ message: copy.server.search.limitError });
});

test("choices take the same statements for a few Notes as for many", async () => {
  const count = () => countStatements(() => inject("GET", "/api/notes/choices?search=note"));
  await create({ title: "Note 1", body: doc("One") });
  const few = await count();
  for (let n = 0; n < 30; n++) await create({ title: `Note ${n}`, body: doc("Text") });

  expect(await count()).toBe(few);
});
