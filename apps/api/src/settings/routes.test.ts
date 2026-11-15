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
  expect(response.json()).toEqual({ message: "Accent color must be one of its colors." });
});
