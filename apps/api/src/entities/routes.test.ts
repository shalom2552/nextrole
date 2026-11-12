import type { EntityRecord, Option } from "@jobtracker/shared";
import { pgTable, text, uuid } from "drizzle-orm/pg-core";
import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import { baseColumns } from "../db/columns.js";
import { organizations } from "../db/schema.js";
import { withoutJournal } from "../journal/journal.js";
import { createTestApp, type TestApp } from "../test-app.js";

// Stands in for a later table that points at Organizations (a Contact's employer).
const badges = pgTable("badges", {
  ...baseColumns(),
  label: text("label").notNull(),
  organizationId: uuid("organization_id").references(() => organizations.id, { onDelete: "cascade" }),
});

let testApp: TestApp;
let types: Option[];
let telAviv: string;
let haifa: string;

beforeAll(async () => {
  testApp = await createTestApp({ schema: { badges } });
  types = (await testApp.app.inject({ method: "GET", url: "/api/option-lists/organization-types" })).json();
  const addLocation = async (name: string) =>
    (await testApp.app.inject({ method: "POST", url: "/api/option-lists/locations", payload: { name } })).json().data.id;
  telAviv = await addLocation("Tel Aviv");
  haifa = await addLocation("Haifa");
});

afterAll(async () => {
  await testApp.close();
});

beforeEach(async () => {
  await withoutJournal(testApp.database.db, async (tx) => {
    await tx.delete(badges);
    await tx.delete(organizations);
  });
});

function typeId(name: string): string {
  const found = types.find((type) => type.name === name);
  if (!found) throw new Error(`no type ${name}`);
  return found.id;
}

const paragraph = (text: string) => ({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text }] }] });

function request(method: "GET" | "POST" | "PATCH" | "DELETE", url: string, payload?: object) {
  return testApp.app.inject({ method, url, payload });
}

async function create(values: object): Promise<EntityRecord> {
  const response = await request("POST", "/api/entities/organizations", values);
  expect(response.statusCode).toBe(200);
  return response.json().data;
}

async function get(id: string) {
  return request("GET", `/api/entities/organizations/${id}`);
}

test("Organization types start with the defaults", () => {
  expect(types.map((type) => type.name)).toEqual(["Employer", "Academy/bootcamp", "Course", "Association", "Recruiting agency"]);
});

test("creating an Organization stores every field and is one undoable change", async () => {
  const response = await request("POST", "/api/entities/organizations", {
    name: "Acme",
    types: [typeId("Recruiting agency"), typeId("Employer")],
    website: "acme.com",
    location: telAviv,
    notes: paragraph("Big on Rust"),
  });

  expect(response.statusCode).toBe(200);
  const { data, change } = response.json();
  expect(change).toEqual({ id: expect.any(String), label: 'Added Organization "Acme"' });
  expect(data).toEqual({
    id: expect.any(String),
    createdAt: expect.any(String),
    updatedAt: expect.any(String),
    values: {
      name: "Acme",
      types: [typeId("Employer"), typeId("Recruiting agency")],
      website: "https://acme.com",
      linkedin: null,
      location: telAviv,
      notes: paragraph("Big on Rust"),
    },
  });
  expect((await get(data.id)).json()).toEqual(data);

  await request("POST", `/api/changes/${change.id}/undo`);
  expect((await get(data.id)).statusCode).toBe(404);
});

test("the list holds every Organization, by name ignoring case", async () => {
  await create({ name: "beta" });
  await create({ name: "Acme", types: [typeId("Employer")] });
  await create({ name: "Gamma" });

  const response = await request("GET", "/api/entities/organizations");

  expect(response.json().map((record: EntityRecord) => [record.values.name, record.values.types])).toEqual([
    ["Acme", [typeId("Employer")]],
    ["beta", []],
    ["Gamma", []],
  ]);
});

test("an invalid Organization is refused with a message per field", async () => {
  const response = await request("POST", "/api/entities/organizations", { name: "", website: "ftp://acme.com" });

  expect(response.statusCode).toBe(400);
  expect(response.json()).toEqual({
    message: "Name is required. Website must be a web address like https://example.com.",
    errors: { name: "Name is required.", website: "Website must be a web address like https://example.com." },
  });
});

test("an edit changes only the fields it names, types included, and undoes in one step", async () => {
  const acme = await create({ name: "Acme", types: [typeId("Employer")], location: haifa });

  const response = await request("PATCH", `/api/entities/organizations/${acme.id}`, {
    name: "Acme Ltd",
    types: [typeId("Course")],
  });

  expect(response.statusCode).toBe(200);
  const { data, change } = response.json();
  expect(change.label).toBe('Edited Organization "Acme Ltd"');
  expect(data.values).toMatchObject({ name: "Acme Ltd", types: [typeId("Course")], location: haifa });

  await request("POST", `/api/changes/${change.id}/undo`);
  expect((await get(acme.id)).json()).toEqual(acme);
});

test("deleting an Organization removes it with its types; undo brings both back", async () => {
  const acme = await create({ name: "Acme", types: [typeId("Employer"), typeId("Course")] });

  const response = await request("DELETE", `/api/entities/organizations/${acme.id}`);

  expect(response.statusCode).toBe(200);
  expect(response.json().change.label).toBe('Deleted Organization "Acme"');
  expect((await get(acme.id)).statusCode).toBe(404);

  await request("POST", `/api/changes/${response.json().change.id}/undo`);
  expect((await get(acme.id)).json()).toEqual(acme);
});

test("references count other records pointing at an Organization, not its own types", async () => {
  const acme = await create({ name: "Acme", types: [typeId("Employer")] });
  const references = () => request("GET", `/api/entities/organizations/${acme.id}/references`);
  expect((await references()).json()).toEqual({ count: 0 });

  await withoutJournal(testApp.database.db, (tx) => tx.insert(badges).values({ label: "Partner", organizationId: acme.id }));

  expect((await references()).json()).toEqual({ count: 1 });
});

test("a type deleted since the page loaded is refused", async () => {
  const response = await request("POST", "/api/entities/organizations", {
    name: "Acme",
    types: ["0190a1b2-0000-7000-8000-000000000001"],
  });

  expect(response.statusCode).toBe(409);
  expect(response.json()).toEqual({ message: "An option was deleted since this page was loaded. Reload and try again." });
});

test("unknown types and records are not found", async () => {
  expect((await request("GET", "/api/entities/moods")).json()).toEqual({ message: "There is no entity type moods." });
  expect((await get("0190a1b2-0000-7000-8000-000000000001")).statusCode).toBe(404);
  expect((await get("not-an-id")).json()).toEqual({ message: "There is no such Organization." });
  expect((await request("PATCH", "/api/entities/organizations/0190a1b2-0000-7000-8000-000000000001", { name: "X" })).statusCode).toBe(404);
  expect((await request("DELETE", "/api/entities/organizations/0190a1b2-0000-7000-8000-000000000001")).statusCode).toBe(404);
});
