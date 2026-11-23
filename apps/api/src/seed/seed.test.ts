import { execFile } from "node:child_process";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { type CustomFieldDefinition, starterFields } from "@nextrole/shared";
import { afterAll, beforeAll, expect, test } from "vitest";
import { createTestApp, type TestApp } from "../test-app.js";

let testApp: TestApp;
let url: string;

beforeAll(async () => {
  testApp = await createTestApp();
  url = await testApp.app.listen({ host: "127.0.0.1", port: 0 });
});

afterAll(async () => {
  await testApp.close();
});

test("the seed runs on a fresh install, fills the starter fields and makes no second copy of them", { timeout: 120_000 }, async () => {
  await promisify(execFile)(process.execPath, ["--import", "tsx", fileURLToPath(new URL("./seed.ts", import.meta.url))], {
    env: { ...process.env, SEED_API_URL: url },
  });

  for (const type of ["organizations", "contacts", "applications"] as const) {
    const fields = (await testApp.app.inject({ url: `/api/custom-fields?entityType=${type}` })).json<(CustomFieldDefinition & { filled: number })[]>();
    const starters = starterFields[type].map((field) => field.label);
    expect(fields.slice(0, starters.length).map((field) => field.label)).toEqual(starters);
    expect(new Set(fields.map((field) => field.label.toLowerCase())).size).toBe(fields.length);
    for (const field of fields.slice(0, starters.length)) expect(field.filled, `${type} ${field.label}`).toBeGreaterThan(0);
  }
  const roles = new Set((await testApp.app.inject({ url: "/api/option-lists/roles" })).json<{ id: string }[]>().map((role) => role.id));
  const picked = (await testApp.app.inject({ url: "/api/entities/applications" })).json<{ values: { role: string | null } }[]>().flatMap(({ values }) => values.role ?? []);
  expect(picked.length).toBeGreaterThan(0);
  expect(picked.every((role) => roles.has(role))).toBe(true);

  const list = (await testApp.app.inject({ url: "/api/entities/interactions" })).json<{ values: { kind: string; direction: string; medium: string | null; occurredAt: string; contacts: string[]; applications: string[]; organizations: string[] } }[]>();
  const values = list.map((record) => record.values);
  expect(new Set(values.map((value) => value.kind))).toEqual(new Set(["message", "call", "meeting"]));
  expect(new Set(values.map((value) => value.direction))).toEqual(new Set(["outgoing", "incoming"]));
  expect(values.some((value) => value.medium === null)).toBe(true);
  expect(values.some((value) => value.medium !== null)).toBe(true);
  expect(values.some((value) => Date.parse(value.occurredAt) > Date.now())).toBe(true);
  expect(values.some((value) => Date.parse(value.occurredAt) < Date.now())).toBe(true);
  expect(values.some((value) => value.contacts.length + value.applications.length + value.organizations.length > 1)).toBe(true);
  expect(values.some((value) => value.applications.length > 0)).toBe(true);
  expect(values.some((value) => value.organizations.length > 0)).toBe(true);
});
