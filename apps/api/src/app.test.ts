import { expect, test } from "vitest";
import { buildApp } from "./app.js";

test("health check reports ok", async () => {
  const app = buildApp();

  const response = await app.inject({ method: "GET", url: "/api/health" });

  expect(response.statusCode).toBe(200);
  expect(response.json()).toEqual({ status: "ok" });
});
