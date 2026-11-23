import { copy, settingDefinitions } from "@nextrole/shared";
import { afterAll, beforeAll, expect, test } from "vitest";
import { createTestApp, type TestApp } from "../test-app.js";

const defaults = Object.fromEntries(Object.entries(settingDefinitions).map(([key, definition]) => [key, definition.default]));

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
  expect(response.json()).toEqual(defaults);
});

test("a patch updates the settings it names", async () => {
  const response = await testApp.app.inject({ method: "PATCH", url: "/api/settings", payload: { accentColor: "blue" } });

  expect(response.statusCode).toBe(200);
  expect(response.json().data).toEqual({ ...defaults, accentColor: "blue" });
  expect((await testApp.app.inject({ method: "GET", url: "/api/settings" })).json()).toEqual({ ...defaults, accentColor: "blue" });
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

test("Quiet After saves whole days from 1 to 60 and refuses the rest at its key", async () => {
  const patch = (quietDays: unknown) => testApp.app.inject({ method: "PATCH", url: "/api/settings", payload: { quietDays } });

  expect((await patch(60)).json().data.quietDays).toBe(60);
  for (const value of [0, 61, 2.5]) {
    const refused = await patch(value);
    expect(refused.statusCode).toBe(400);
    expect(refused.json().message).toEqual(expect.any(String));
  }
  expect((await testApp.app.inject({ method: "GET", url: "/api/settings" })).json().quietDays).toBe(60);
});
