import { copy } from "@nextrole/shared";
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, expect, test } from "vitest";
import { createTestApp, type TestApp, whileHeld } from "../test-app.js";

const otherDefaults = {
  reduceMotion: "system",
  stageGraceMinutes: 5,
};

let testApp: TestApp;

beforeAll(async () => {
  testApp = await createTestApp();
});

afterAll(async () => {
  await testApp.close();
});

function patchSettings(payload: object) {
  return testApp.app.inject({ method: "PATCH", url: "/api/settings", payload });
}

async function getSettings() {
  return (await testApp.app.inject({ method: "GET", url: "/api/settings" })).json();
}

test("a settings change is journaled and undone from its change id", async () => {
  const written = await patchSettings({ accentColor: "blue" });

  expect(written.statusCode).toBe(200);
  expect(written.json()).toEqual({
    data: { ...otherDefaults, accentColor: "blue" },
    change: { id: expect.any(String), label: copy.changes.changedWhole(copy.app.settings.accentColor.label, "changed") },
  });

  const undone = await testApp.app.inject({ method: "POST", url: `/api/changes/${written.json().change.id}/undo` });

  expect(undone.statusCode).toBe(200);
  expect(undone.json()).toEqual({ undone: written.json().change });
  expect(await getSettings()).toEqual({ ...otherDefaults, accentColor: "white" });
});

test("undo latest steps back through changes, then reports nothing to undo", async () => {
  await patchSettings({ accentColor: "purple" });
  await patchSettings({ accentColor: "pink" });

  const undo = () => testApp.app.inject({ method: "POST", url: "/api/changes/undo-latest" });

  expect((await undo()).statusCode).toBe(200);
  expect(await getSettings()).toEqual({ ...otherDefaults, accentColor: "purple" });
  expect((await undo()).statusCode).toBe(200);
  expect(await getSettings()).toEqual({ ...otherDefaults, accentColor: "white" });

  const none = await undo();
  expect(none.statusCode).toBe(404);
  expect(none.json()).toEqual({ message: copy.changes.undo.nothingToUndoError });
});

test("redo latest brings an undone change back, then reports nothing to redo", async () => {
  await patchSettings({ accentColor: "red" });
  const written = await patchSettings({ accentColor: "green" });
  await testApp.app.inject({ method: "POST", url: "/api/changes/undo-latest" });

  const redo = () => testApp.app.inject({ method: "POST", url: "/api/changes/redo-latest" });

  const redone = await redo();
  expect(redone.statusCode).toBe(200);
  expect(redone.json()).toEqual({ redone: written.json().change });
  expect(await getSettings()).toEqual({ ...otherDefaults, accentColor: "green" });

  const none = await redo();
  expect(none.statusCode).toBe(404);
  expect(none.json()).toEqual({ message: copy.changes.undo.nothingToRedoError });
  await testApp.app.inject({ method: "POST", url: "/api/changes/undo-latest" });
  await testApp.app.inject({ method: "POST", url: "/api/changes/undo-latest" });
});

test("a patch that changes nothing has no change to undo", async () => {
  const written = await patchSettings({});

  expect(written.json()).toEqual({ data: { ...otherDefaults, accentColor: "white" }, change: null });
});

test("undoing a change twice is refused", async () => {
  const written = await patchSettings({ accentColor: "teal" });
  const url = `/api/changes/${written.json().change.id}/undo`;

  await testApp.app.inject({ method: "POST", url });
  const again = await testApp.app.inject({ method: "POST", url });

  expect(again.statusCode).toBe(409);
  expect(again.json().message).toBe(copy.changes.undo.alreadyUndoneToast(written.json().change.label));
});

test("undoing an unknown change is not found", async () => {
  const response = await testApp.app.inject({ method: "POST", url: "/api/changes/nope/undo" });

  expect(response.statusCode).toBe(404);
});

const inject = (method: "POST" | "PATCH" | "PUT", url: string, payload?: object) => testApp.app.inject({ method, url, payload });

// Each race holds what a write takes first, lets the undo wait on it, then takes what that write takes next. An undo
// that locked the later row first is a deadlock, answered "busy" (503) instead of the refusal.
test("undoing a field change while a record edit holds the fields waits its turn and is refused, not busy", async () => {
  const age = (await inject("POST", "/api/custom-fields", { entityType: "contacts", label: "Age", kind: "text" })).json().data.id as string;
  const amit = (await inject("POST", "/api/entities/contacts", { name: "Amit", [age]: "5" })).json().data.id as string;
  const changed = await inject("PATCH", `/api/custom-fields/${age}`, { kind: "number", lost: [] });
  expect(changed.statusCode, changed.body).toBe(200);

  const response = await whileHeld(
    testApp.database.db,
    async (tx) => {
      await tx.execute(sql`SET LOCAL deadlock_timeout = '10s'`);
      await tx.execute(sql`SELECT id FROM custom_field_definitions WHERE entity_type = 'contacts' FOR SHARE`);
    },
    () => inject("POST", `/api/changes/${changed.json().change.id}/undo`),
    (tx) => tx.execute(sql`UPDATE contacts SET name = 'Amit L' WHERE id = ${amit}`),
  );

  expect(response.statusCode, response.body).toBe(409);
});

test("undoing an option save while another save holds the options waits its turn and is refused, not busy", async () => {
  const place = (await inject("POST", "/api/custom-fields", { entityType: "contacts", label: "Place", kind: "list", list: "locations" })).json().data.id as string;
  const rome = (await inject("POST", "/api/option-lists/locations", { name: "Rome" })).json().data;
  const oslo = (await inject("POST", "/api/option-lists/locations", { name: "Oslo" })).json().data;
  const amit = (await inject("POST", "/api/entities/contacts", { name: "Amit", [place]: rome.id })).json().data.id as string;
  const saved = await inject("PUT", "/api/option-lists/locations", { options: [oslo], deleted: [rome.id], replacements: { [rome.id]: oslo.id } });
  expect(saved.statusCode, saved.body).toBe(200);

  const response = await whileHeld(
    testApp.database.db,
    async (tx) => {
      await tx.execute(sql`SET LOCAL deadlock_timeout = '10s'`);
      await tx.execute(sql`SELECT id FROM locations FOR UPDATE`);
    },
    () => inject("POST", `/api/changes/${saved.json().change.id}/undo`),
    (tx) => tx.execute(sql`UPDATE contacts SET name = 'Amit L' WHERE id = ${amit}`),
  );

  expect(response.statusCode, response.body).toBe(409);
});
