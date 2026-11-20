import { copy } from "@nextrole/shared";
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, expect, test } from "vitest";
import { buildApp } from "./app.js";
import { createDatabase } from "./db/database.js";
import { createTestDatabase } from "./db/test-database.js";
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

test("a server error answers a plain message and never the SQL or its values", async () => {
  const app = buildApp(testApp.database);
  app.get("/api/test-failing-query", () => testApp.database.db.execute(sql`SELECT ${"secret value"}::int`));

  const response = await app.inject({ method: "GET", url: "/api/test-failing-query" });

  expect(response.statusCode).toBe(500);
  expect(response.body).not.toMatch(/select|secret value/i);
  expect(response.json().message).toEqual(expect.any(String));
  await app.close();
});

test("a statement past the timeout is cancelled in the database, and the client is told to try again", async () => {
  const scratch = await createTestDatabase();
  const slow = createDatabase(scratch.config, { statementTimeoutMillis: 100 });
  const app = buildApp(slow);
  app.get("/api/test-slow-query", () => slow.db.execute(sql`SELECT pg_sleep(3)`));

  const response = await app.inject({ method: "GET", url: "/api/test-slow-query" });

  expect(response.statusCode).toBe(503);
  expect(response.json()).toEqual({ message: expect.any(String) });
  const running = await testApp.database.db.execute(
    sql`SELECT 1 FROM pg_stat_activity WHERE datname = ${scratch.config.database} AND state = 'active' AND query LIKE '%pg_sleep%'`,
  );
  expect(running.rows).toEqual([]);
  await app.close();
  await slow.close();
  await scratch.drop();
});

// A plain sentence, never Fastify's technical words for the refusal.
function expectPlainMessage(body: unknown) {
  expect(body).toEqual({ message: expect.any(String) });
  expect((body as { message: string }).message).not.toMatch(/json|body|content-type|media type|FST_|querystring|must be (string|number|object|array)/i);
}

test("Fastify's own client errors answer in plain words, and the log keeps Fastify's own error", async () => {
  const lines: string[] = [];
  const app = buildApp(testApp.database, { logger: { level: "info", stream: { write: (line: string) => lines.push(line) } } });
  const response = await app.inject({
    method: "PATCH",
    url: "/api/settings",
    headers: { "content-type": "application/json" },
    payload: "{not json",
  });

  expect(response.statusCode).toBe(400);
  expectPlainMessage(response.json());
  expect(response.json()).toEqual({ message: copy.server.unreadableError });
  const refused = lines.map((line) => JSON.parse(line)).find((entry) => entry.msg === "request refused");
  expect(refused?.err?.code).toBe("FST_ERR_CTP_INVALID_JSON_BODY");
  await app.close();
});

test("a query its schema refuses answers in plain words", async () => {
  const response = await testApp.app.inject({ method: "GET", url: "/api/mentions?to=a&to=b" });

  expect(response.statusCode).toBe(400);
  expectPlainMessage(response.json());
  expect(response.json()).toEqual({ message: copy.server.unreadableError });
});

test("an unknown route answers 404 with a message, like every other refusal", async () => {
  const response = await testApp.app.inject({ method: "GET", url: "/api/nothing-here" });

  expect(response.statusCode).toBe(404);
  expect(response.json()).toEqual({ message: expect.any(String) });
});

const undoLatest = (headers: Record<string, string>) => testApp.app.inject({ method: "POST", url: "/api/changes/undo-latest", headers });

test("same-origin writes and writes with no fetch metadata reach the route", async () => {
  const allowed: Record<string, string>[] = [{}, { "sec-fetch-site": "same-origin" }, { "sec-fetch-site": "none" }];
  for (const headers of allowed) {
    expect((await undoLatest(headers)).statusCode).toBe(404);
  }
});

test("with no fetch metadata, a write whose Origin is the app's own host reaches the route", async () => {
  const response = await undoLatest({ host: "nextrole.example", origin: "https://nextrole.example" });

  expect(response.statusCode).toBe(404);
});

test("with no fetch metadata, the port is part of the origin: the app's own passes, another app on the host is refused", async () => {
  expect((await undoLatest({ host: "127.0.0.1:5173", origin: "http://127.0.0.1:5173" })).statusCode).toBe(404);
  expect((await undoLatest({ host: "127.0.0.1:5173", origin: "http://127.0.0.1:8080" })).statusCode).toBe(403);
});

test("with no fetch metadata, a write from another origin is refused", async () => {
  for (const origin of ["https://evil.example", "null"]) {
    expect((await undoLatest({ host: "nextrole.example", origin })).statusCode).toBe(403);
  }
});

test("a cross-site write is refused before it reaches the route", async () => {
  for (const site of ["cross-site", "same-site"]) {
    const response = await undoLatest({ "sec-fetch-site": site, "content-type": "text/plain" });
    expect(response.statusCode).toBe(403);
  }
});

test("a cross-site read still passes, and answers carry the standard security headers", async () => {
  const response = await testApp.app.inject({ method: "GET", url: "/api/health", headers: { "sec-fetch-site": "cross-site" } });

  expect(response.statusCode).toBe(200);
  expect(response.headers).toMatchObject({ "x-content-type-options": "nosniff", "x-frame-options": "SAMEORIGIN", "cross-origin-resource-policy": "same-origin" });
  expect(response.headers).not.toHaveProperty("strict-transport-security");
});

test("a body sent as plain text is refused, so a cross-site form cannot post one", async () => {
  const response = await testApp.app.inject({ method: "POST", url: "/api/option-lists", headers: { "content-type": "text/plain" }, payload: "title" });

  expect(response.statusCode).toBe(415);
  expectPlainMessage(response.json());
  expect(response.json()).toEqual({ message: copy.server.unreadableError });
});

test("a body over Fastify's 1 MiB limit is refused before any route reads it, saying it is too long", async () => {
  const response = await testApp.app.inject({ method: "POST", url: "/api/option-lists", payload: { title: "x".repeat(1024 * 1024) } });

  expect(response.statusCode).toBe(413);
  expectPlainMessage(response.json());
  expect(response.json()).not.toEqual({ message: copy.common.unexpectedError });
});
