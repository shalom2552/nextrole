import { afterAll, beforeAll, expect, test } from "vitest";
import { createTestApp, type TestApp } from "../test-app.js";

const otherDefaults = {
  organizationKindsColor: false,
  companySizesColor: false,
  industriesColor: false,
  locationsColor: false,
  contactKindsColor: false,
  contactMethodKindsColor: false,
  rolesColor: false,
  reduceMotion: "system",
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
    change: { id: expect.any(String), label: "Changed Accent color" },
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
  expect(none.json()).toEqual({ message: "Nothing to undo." });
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
  expect(none.json()).toEqual({ message: "Nothing to redo." });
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
  expect(again.json()).toEqual({ message: '“Changed Accent color” was already undone.' });
});

test("undoing an unknown change is not found", async () => {
  const response = await testApp.app.inject({ method: "POST", url: "/api/changes/nope/undo" });

  expect(response.statusCode).toBe(404);
});
