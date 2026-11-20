import { copy } from "@nextrole/shared";
import { afterAll, beforeAll, expect, test } from "vitest";
import { createTestApp, type TestApp } from "../test-app.js";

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

test("settings start at their defaults", async () => {
  const response = await testApp.app.inject({ method: "GET", url: "/api/settings" });

  expect(response.statusCode).toBe(200);
  expect(response.json()).toEqual({ ...otherDefaults, accentColor: "white" });
});

test("a patch updates the settings it names", async () => {
  const response = await testApp.app.inject({ method: "PATCH", url: "/api/settings", payload: { accentColor: "blue" } });

  expect(response.statusCode).toBe(200);
  expect(response.json().data).toEqual({ ...otherDefaults, accentColor: "blue" });
  expect((await testApp.app.inject({ method: "GET", url: "/api/settings" })).json()).toEqual({ ...otherDefaults, accentColor: "blue" });
});

test("an invalid patch is rejected with a message", async () => {
  const response = await testApp.app.inject({ method: "PATCH", url: "/api/settings", payload: { accentColor: "nope" } });

  expect(response.statusCode).toBe(400);
  expect(response.json()).toEqual({ message: copy.app.settings.mustBeOneOfColors(copy.app.settings.accentColor.label) });
});

test("a patch to the value already set writes no change", async () => {
  await testApp.app.inject({ method: "PATCH", url: "/api/settings", payload: { accentColor: "green" } });

  const response = await testApp.app.inject({ method: "PATCH", url: "/api/settings", payload: { accentColor: "green" } });

  expect(response.statusCode).toBe(200);
  expect(response.json().change).toBeNull();
});
