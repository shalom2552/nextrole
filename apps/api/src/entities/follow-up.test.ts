import { copy, type EntityRecord } from "@nextrole/shared";
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import { contacts, organizations } from "../db/schema.js";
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
    await tx.delete(organizations);
    await tx.delete(contacts);
  });
});

function request(method: "GET" | "POST" | "PATCH", url: string, payload?: object) {
  return testApp.app.inject({ method, url, payload });
}

async function contact(name: string, values: object = {}): Promise<EntityRecord> {
  const response = await request("POST", "/api/entities/contacts", { name, ...values });
  expect(response.statusCode, response.body).toBe(200);
  return response.json().data;
}

const read = async (id: string) => (await request("GET", `/api/entities/contacts/${id}`)).json().values.followUp;

const day = { at: "2026-11-26T05:00:00.000Z", timed: false, note: null };

test("a Contact starts with no Follow-Up, takes a day alone, then a time and a note, and reads each back", async () => {
  const lena = await contact("Lena");
  expect(lena.values.followUp).toBeNull();

  const set = await request("PATCH", `/api/entities/contacts/${lena.id}`, { followUp: day });
  expect(set.statusCode, set.body).toBe(200);
  expect(set.json().data.values.followUp).toEqual(day);
  expect(set.json().change.label).toBe(copy.changes.changed(copy.terms.followUp.title.one, "Lena"));

  const timed = { at: "2026-11-26T15:30:00+01:00", timed: true, note: " Ask about the take-home " };
  expect((await request("PATCH", `/api/entities/contacts/${lena.id}`, { followUp: timed })).statusCode).toBe(200);
  expect(await read(lena.id)).toEqual({ at: "2026-11-26T14:30:00.000Z", timed: true, note: "Ask about the take-home" });
});

test("clearing a Follow-Up clears its time and note with it, and undo brings all three back", async () => {
  const followUp = { at: "2026-11-26T14:30:00.000Z", timed: true, note: "Ask" };
  const lena = await contact("Lena", { followUp });

  const cleared = await request("PATCH", `/api/entities/contacts/${lena.id}`, { followUp: null });
  expect(cleared.statusCode, cleared.body).toBe(200);
  expect(await read(lena.id)).toBeNull();
  const [row] = (await testApp.database.db.execute(sql`SELECT follow_up_at, follow_up_timed, follow_up_note FROM contacts WHERE id = ${lena.id}`)).rows;
  expect(row).toEqual({ follow_up_at: null, follow_up_timed: null, follow_up_note: null });

  expect((await request("POST", `/api/changes/${cleared.json().change.id}/undo`, {})).statusCode).toBe(200);
  expect(await read(lena.id)).toEqual(followUp);
});

test("a note with no date is refused at the field and nothing is written", async () => {
  const lena = await contact("Lena", { followUp: day });

  const response = await request("PATCH", `/api/entities/contacts/${lena.id}`, { followUp: { at: null, timed: false, note: "Ask" } });

  expect(response.statusCode).toBe(400);
  expect(response.json().errors).toEqual({ followUp: copy.fields.followUp.noteNeedsDate(copy.terms.followUp.title.one) });
  expect(await read(lena.id)).toEqual(day);
});

test("an Application takes a Follow-Up on create, and its duplicate starts with none", async () => {
  const acme = (await request("POST", "/api/entities/organizations", { name: "Acme" })).json().data.id;
  const created = await request("POST", "/api/entities/applications", { organization: acme, followUp: { ...day, note: "Nudge" } });
  expect(created.statusCode, created.body).toBe(200);
  expect(created.json().data.values.followUp).toEqual({ ...day, note: "Nudge" });

  const copied = await request("POST", `/api/entities/applications/${created.json().data.id}/duplicate`, {});

  expect(copied.statusCode, copied.body).toBe(200);
  expect(copied.json().data.values.followUp).toBeNull();
});

test("the database refuses a note or a time with no date, and a date that does not say whether it has a time", async () => {
  const insert = (columns: string) =>
    withoutJournal(testApp.database.db, (tx) => tx.execute(sql.raw(`INSERT INTO contacts (name, follow_up_at, follow_up_timed, follow_up_note) VALUES ('X', ${columns})`)));

  await expect(insert("NULL, NULL, 'Ask'")).rejects.toMatchObject({ cause: { constraint: "contacts_follow_up_date" } });
  await expect(insert("NULL, true, NULL")).rejects.toMatchObject({ cause: { constraint: "contacts_follow_up_date" } });
  await expect(insert("now(), NULL, NULL")).rejects.toMatchObject({ cause: { constraint: "contacts_follow_up_date" } });
  await expect(insert("now(), false, NULL")).resolves.toBeDefined();
});
