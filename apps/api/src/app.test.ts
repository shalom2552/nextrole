import { expect, test } from "vitest";
import { buildApp } from "./app.js";

test("health check reports ok when the database is up", async () => {
  const app = buildApp({ isDatabaseUp: async () => true });

  const response = await app.inject({ method: "GET", url: "/api/health" });

  expect(response.statusCode).toBe(200);
  expect(response.json()).toEqual({ status: "ok", database: "up" });
});

test("health check reports an error when the database is down", async () => {
  const app = buildApp({ isDatabaseUp: async () => false });

  const response = await app.inject({ method: "GET", url: "/api/health" });

  expect(response.statusCode).toBe(503);
  expect(response.json()).toEqual({ status: "error", database: "down" });
});
