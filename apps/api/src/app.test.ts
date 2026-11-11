import { afterAll, beforeAll, expect, test } from "vitest";
import { buildApp } from "./app.js";
import { createDatabase } from "./db/database.js";
import { createTestApp, type TestApp } from "./test-app.js";

let testApp: TestApp;

beforeAll(async () => {
  testApp = await createTestApp();
});

afterAll(async () => {
  await testApp.close();
});

test("health check reports ok when the database is up", async () => {
  const response = await testApp.app.inject({ method: "GET", url: "/api/health" });

  expect(response.statusCode).toBe(200);
  expect(response.json()).toEqual({ status: "ok", database: "up" });
});

test("health check reports an error when the database is down", async () => {
  const unreachable = createDatabase({ host: "127.0.0.1", port: 1, user: "nobody", password: "none", database: "none" });
  const app = buildApp(unreachable);

  const response = await app.inject({ method: "GET", url: "/api/health" });

  expect(response.statusCode).toBe(503);
  expect(response.json()).toEqual({ status: "error", database: "down" });

  await app.close();
  await unreachable.close();
});
