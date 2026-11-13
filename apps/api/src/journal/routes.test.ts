import { afterAll, beforeAll, expect, test } from "vitest";
import { createTestApp, type TestApp } from "../test-app.js";

const otherDefaults = { organizationKindsColor: false, locationsColor: false, accentColor: "white" };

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
  const written = await patchSettings({ journalRetentionDays: 7 });

  expect(written.statusCode).toBe(200);
  expect(written.json()).toEqual({
    data: { ...otherDefaults, journalRetentionDays: 7 },
    change: { id: expect.any(String), label: "Changed Keep undo history" },
  });

  const undone = await testApp.app.inject({ method: "POST", url: `/api/changes/${written.json().change.id}/undo` });

  expect(undone.statusCode).toBe(200);
  expect(undone.json()).toEqual({ undone: written.json().change });
  expect(await getSettings()).toEqual({ ...otherDefaults, journalRetentionDays: 30 });
});

test("undo latest steps back through changes, then reports nothing to undo", async () => {
  await patchSettings({ journalRetentionDays: 10 });
  await patchSettings({ journalRetentionDays: 20 });

  const undo = () => testApp.app.inject({ method: "POST", url: "/api/changes/undo-latest" });

  expect((await undo()).statusCode).toBe(200);
  expect(await getSettings()).toEqual({ ...otherDefaults, journalRetentionDays: 10 });
  expect((await undo()).statusCode).toBe(200);
  expect(await getSettings()).toEqual({ ...otherDefaults, journalRetentionDays: 30 });

  const none = await undo();
  expect(none.statusCode).toBe(404);
  expect(none.json()).toEqual({ message: "Nothing to undo." });
});

test("redo latest brings an undone change back, then reports nothing to redo", async () => {
  await patchSettings({ journalRetentionDays: 12 });
  const written = await patchSettings({ journalRetentionDays: 14 });
  await testApp.app.inject({ method: "POST", url: "/api/changes/undo-latest" });

  const redo = () => testApp.app.inject({ method: "POST", url: "/api/changes/redo-latest" });

  const redone = await redo();
  expect(redone.statusCode).toBe(200);
  expect(redone.json()).toEqual({ redone: written.json().change });
  expect(await getSettings()).toEqual({ ...otherDefaults, journalRetentionDays: 14 });

  const none = await redo();
  expect(none.statusCode).toBe(404);
  expect(none.json()).toEqual({ message: "Nothing to redo." });
  await testApp.app.inject({ method: "POST", url: "/api/changes/undo-latest" });
  await testApp.app.inject({ method: "POST", url: "/api/changes/undo-latest" });
});

test("a patch that changes nothing has no change to undo", async () => {
  const written = await patchSettings({});

  expect(written.json()).toEqual({ data: { ...otherDefaults, journalRetentionDays: 30 }, change: null });
});

test("undoing a change twice is refused", async () => {
  const written = await patchSettings({ journalRetentionDays: 5 });
  const url = `/api/changes/${written.json().change.id}/undo`;

  await testApp.app.inject({ method: "POST", url });
  const again = await testApp.app.inject({ method: "POST", url });

  expect(again.statusCode).toBe(409);
  expect(again.json()).toEqual({ message: '"Changed Keep undo history" was already undone.' });
});

test("undoing an unknown change is not found", async () => {
  const response = await testApp.app.inject({ method: "POST", url: "/api/changes/nope/undo" });

  expect(response.statusCode).toBe(404);
});
