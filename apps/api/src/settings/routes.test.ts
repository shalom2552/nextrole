import { afterAll, beforeAll, expect, test } from "vitest";
import { createTestApp, type TestApp } from "../test-app.js";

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
  expect(response.json()).toEqual({});
});

test("an empty patch leaves settings as they are", async () => {
  const response = await testApp.app.inject({ method: "PATCH", url: "/api/settings", payload: {} });

  expect(response.statusCode).toBe(200);
  expect(response.json()).toEqual({});
});

test("an invalid patch is rejected with a message", async () => {
  const response = await testApp.app.inject({ method: "PATCH", url: "/api/settings", payload: { theme: "dark" } });

  expect(response.statusCode).toBe(400);
  expect(response.json()).toEqual({ message: "Unknown setting: theme." });
});
