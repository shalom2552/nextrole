import type { EntityRecord } from "@nextrole/shared";
import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import { organizations } from "../db/schema.js";
import { withoutJournal } from "../journal/journal.js";
import { countStatements, createTestApp, type TestApp } from "../test-app.js";

let testApp: TestApp;

beforeAll(async () => {
  testApp = await createTestApp();
});

afterAll(async () => {
  await testApp.close();
});

beforeEach(async () => {
  await withoutJournal(testApp.database.db, async (tx) => {
    await tx.delete(organizations);
  });
});

function request(method: "GET" | "POST", url: string, payload?: object) {
  return testApp.app.inject({ method, url, payload });
}

async function create(slug: string, values: object): Promise<EntityRecord> {
  const response = await request("POST", `/api/entities/${slug}`, values);
  expect(response.statusCode, response.body).toBe(200);
  return response.json().data;
}

const organization = async (name: string) => (await create("organizations", { name })).id;
const application = async (organizationId: string) => (await create("applications", { organization: organizationId })).id;

const applicationsOf = (id: string) => request("GET", `/api/entities/organizations/${id}/applications`);

test("an Organization's Applications are its own, as full records, in the list's order", async () => {
  const [acme, globex] = [await organization("Acme"), await organization("Globex")];
  const own = [await application(acme), await application(acme), await application(acme)];
  await application(globex);

  const response = await applicationsOf(acme);

  expect(response.statusCode).toBe(200);
  const found: EntityRecord[] = response.json();
  const listed: EntityRecord[] = (await request("GET", "/api/entities/applications")).json();
  expect(found).toEqual(listed.filter((record) => record.values.organization === acme));
  expect(found.map((record) => record.id)).toEqual(own.toSorted());
});

test("an Organization with no Applications answers none, and an unknown one is not found", async () => {
  const acme = await organization("Acme");

  expect((await applicationsOf(acme)).json()).toEqual([]);
  expect((await applicationsOf("00000000-0000-4000-8000-000000000000")).statusCode).toBe(404);
  expect((await applicationsOf("not-an-id")).statusCode).toBe(404);
});

test("an Organization's Applications take the same statements for 2 as for 20", async () => {
  const acme = await organization("Acme");
  for (const _ of [1, 2]) await application(acme);
  const few = await countStatements(() => applicationsOf(acme));

  for (const _ of Array.from({ length: 18 })) await application(acme);
  expect((await applicationsOf(acme)).json()).toHaveLength(20);

  expect(await countStatements(() => applicationsOf(acme))).toBe(few);
});
