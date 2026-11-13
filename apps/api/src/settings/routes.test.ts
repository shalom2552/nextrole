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

test("settings start at their defaults", async () => {
  const response = await testApp.app.inject({ method: "GET", url: "/api/settings" });

  expect(response.statusCode).toBe(200);
  expect(response.json()).toEqual({ ...otherDefaults, journalRetentionDays: 30 });
});

test("a patch updates the settings it names", async () => {
  const response = await testApp.app.inject({ method: "PATCH", url: "/api/settings", payload: { journalRetentionDays: 90 } });

  expect(response.statusCode).toBe(200);
  expect(response.json().data).toEqual({ ...otherDefaults, journalRetentionDays: 90 });
  expect((await testApp.app.inject({ method: "GET", url: "/api/settings" })).json()).toEqual({ ...otherDefaults, journalRetentionDays: 90 });
});

test("an invalid patch is rejected with a message", async () => {
  const response = await testApp.app.inject({ method: "PATCH", url: "/api/settings", payload: { journalRetentionDays: 0 } });

  expect(response.statusCode).toBe(400);
  expect(response.json()).toEqual({ message: "Keep undo history must be a whole number from 1 to 3650." });
});
