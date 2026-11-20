import { copy, type EntityRecord } from "@nextrole/shared";
import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import { contacts } from "../db/schema.js";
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
  await withoutJournal(testApp.database.db, (tx) => tx.delete(contacts));
});

function request(method: "GET" | "POST", url: string, payload?: object) {
  return testApp.app.inject({ method, url, payload });
}

const paragraph = (text: string) => ({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text }] }] });

test("creating a Contact stores every field and is one undoable change", async () => {
  const values = { name: "Dana Levi", email: "dana@example.com", phone: "+972 50 123 4567", notes: paragraph("Met at the meetup") };
  const response = await request("POST", "/api/entities/contacts", values);

  expect(response.statusCode).toBe(200);
  const { data, change } = response.json() as { data: EntityRecord; change: { id: string; label: string } };
  expect(change).toEqual({ id: expect.any(String), label: copy.changes.added(copy.terms.contact, "Dana Levi") });
  expect(data.values).toMatchObject({ ...values, kind: null });
  expect((await request("GET", `/api/entities/contacts/${data.id}`)).json()).toEqual(data);

  await request("POST", `/api/changes/${change.id}/undo`);
  expect((await request("GET", `/api/entities/contacts/${data.id}`)).statusCode).toBe(404);
});

test("an invalid email or phone is refused with a message per field", async () => {
  const response = await request("POST", "/api/entities/contacts", { name: "Bad", email: "not-an-email", phone: "abc" });

  expect(response.statusCode).toBe(400);
  expect(response.json().errors).toEqual({ email: copy.fields.value.email(copy.records.fields.email), phone: copy.fields.value.phone(copy.records.fields.phone) });
});
