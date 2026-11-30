import { copy, emptyProfile, type Option, type Profile } from "@nextrole/shared";
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import { withoutJournal } from "../journal/journal.js";
import { countStatements, createTestApp, type TestApp, whileHeld } from "../test-app.js";
import { profile } from "./table.js";

let testApp: TestApp;

beforeAll(async () => {
  testApp = await createTestApp();
});

afterAll(async () => {
  await testApp.close();
});

beforeEach(async () => {
  await withoutJournal(testApp.database.db, (tx) => tx.delete(profile));
});

const inject = (method: "GET" | "PATCH" | "POST" | "PUT", url: string, payload?: object) => testApp.app.inject({ method, url, payload });

const read = async (): Promise<Profile> => (await inject("GET", "/api/profile")).json();

const patch = (body: object) => inject("PATCH", "/api/profile", body);

let added = 0;

async function option(slug: string): Promise<Option> {
  added += 1;
  const response = await inject("POST", `/api/option-lists/${slug}`, { name: `Profile option ${added}` });
  expect(response.statusCode).toBe(200);
  return response.json().data;
}

const options = async (slug: string): Promise<Option[]> => (await inject("GET", `/api/option-lists/${slug}`)).json();

test("with nothing saved the Profile reads as empty, in one statement", async () => {
  expect(await read()).toEqual(emptyProfile);
  expect(await countStatements(() => inject("GET", "/api/profile"))).toBe(1);
});

test("a patch saves what it names and answers the whole Profile with its change", async () => {
  const role = await option("roles");
  const place = await option("locations");

  const response = await patch({ fullName: "Sam Okafor", headline: "Backend Engineer", location: place.id, targetRoles: [role.id], salaryTarget: 105000, currency: "eur" });

  expect(response.statusCode).toBe(200);
  const saved = { ...emptyProfile, fullName: "Sam Okafor", headline: "Backend Engineer", location: place.id, targetRoles: [role.id], salaryTarget: 105000, currency: "EUR" };
  expect(response.json()).toEqual({ data: saved, change: { id: expect.any(String), label: expect.any(String) } });
  expect(await read()).toEqual(saved);

  const second = await patch({ headline: null, targetLocations: [place.id] });
  expect(second.json().data).toEqual({ ...saved, headline: null, targetLocations: [place.id] });
  expect(await read()).toEqual({ ...saved, headline: null, targetLocations: [place.id] });
});

test("a bad value is refused at its key and saves nothing", async () => {
  const response = await patch({ fullName: "Sam", email: "sam at home" });

  expect(response.statusCode).toBe(400);
  const message = copy.fields.value.email(copy.app.settings.profile.email);
  expect(response.json()).toEqual({ message, errors: { email: message } });
  expect(await read()).toEqual(emptyProfile);
});

test("a salary in part units is refused, so salaries stay whole amounts", async () => {
  const response = await patch({ salaryMinimum: 85000.5 });

  expect(response.statusCode).toBe(400);
  const message = copy.fields.value.wholeNumber(copy.app.settings.profile.salaryMinimum);
  expect(response.json()).toEqual({ message, errors: { salaryMinimum: message } });
  expect(await read()).toEqual(emptyProfile);
});

test("an option that does not exist is refused", async () => {
  const response = await patch({ targetRoles: ["0190a1b2-0000-7000-8000-000000000001"] });

  expect(response.statusCode).toBe(409);
  expect(await read()).toEqual(emptyProfile);
});

test("a patch to the values already saved writes no change", async () => {
  const role = await option("roles");
  await patch({ fullName: "Sam", targetRoles: [role.id] });

  const response = await patch({ fullName: "Sam", targetRoles: [role.id] });

  expect(response.statusCode).toBe(200);
  expect(response.json().change).toBeNull();
});

test("undoing the first save brings back the empty Profile, and undoing a later one the values before it", async () => {
  const role = await option("roles");
  const first = (await patch({ fullName: "Sam", targetRoles: [role.id] })).json();
  const second = (await patch({ fullName: "Sam Okafor", targetRoles: [] })).json();

  expect((await inject("POST", `/api/changes/${second.change.id}/undo`, {})).statusCode).toBe(200);
  expect(await read()).toEqual({ ...emptyProfile, fullName: "Sam", targetRoles: [role.id] });

  expect((await inject("POST", `/api/changes/${first.change.id}/undo`, {})).statusCode).toBe(200);
  expect(await read()).toEqual(emptyProfile);
});

const usages = async (slug: string, id: string) => (await inject("GET", `/api/option-lists/${slug}/${id}/usages`)).json();

test("an option the Profile picks counts the Profile once, apart from records, even when two of its fields pick it", async () => {
  const role = await option("roles");
  const place = await option("locations");
  await patch({ location: place.id, targetRoles: [role.id], targetLocations: [place.id] });

  expect(await usages("locations", place.id)).toEqual({ records: 0, links: 0, history: 0, profile: true, clearable: true });
  expect(await usages("roles", role.id)).toEqual({ records: 0, links: 0, history: 0, profile: true, clearable: true });
  expect(await usages("locations", (await option("locations")).id)).toMatchObject({ profile: false });
});

test("deleting a Role or Location the Profile picks moves it to the replacement", async () => {
  const [role, replacement] = [await option("roles"), await option("roles")];
  const place = await option("locations");
  const other = await option("locations");
  await patch({ location: place.id, targetRoles: [role.id], targetLocations: [place.id] });

  const roles = (await options("roles")).filter((kept) => kept.id !== role.id);
  expect((await inject("PUT", "/api/option-lists/roles", { options: roles, deleted: [role.id], replacements: { [role.id]: replacement.id } })).statusCode).toBe(200);
  const places = (await options("locations")).filter((kept) => kept.id !== place.id);
  expect((await inject("PUT", "/api/option-lists/locations", { options: places, deleted: [place.id], replacements: { [place.id]: other.id } })).statusCode).toBe(200);

  expect(await read()).toMatchObject({ location: other.id, targetRoles: [replacement.id], targetLocations: [other.id] });
});

test("clearing a picked Role or Location removes it from the Profile", async () => {
  const role = await option("roles");
  const place = await option("locations");
  await patch({ location: place.id, targetRoles: [role.id], targetLocations: [place.id] });

  const roles = (await options("roles")).filter((kept) => kept.id !== role.id);
  expect((await inject("PUT", "/api/option-lists/roles", { options: roles, deleted: [role.id], replacements: {}, cleared: [role.id] })).statusCode).toBe(200);
  const places = (await options("locations")).filter((kept) => kept.id !== place.id);
  expect((await inject("PUT", "/api/option-lists/locations", { options: places, deleted: [place.id], replacements: {}, cleared: [place.id] })).statusCode).toBe(200);

  expect(await read()).toMatchObject({ location: null, targetRoles: [], targetLocations: [] });
});

test("a save that picks two Locations holds them in id order, so a Locations save holding them waits for it instead of deadlocking", async () => {
  const first = await option("locations");
  const second = await option("locations");

  const response = await whileHeld(
    testApp.database.db,
    async (tx) => {
      await tx.execute(sql`SET LOCAL deadlock_timeout = '10s'`);
      await tx.execute(sql`SELECT id FROM locations WHERE id = ${first.id} FOR UPDATE`);
    },
    () => patch({ location: second.id, targetLocations: [first.id] }),
    (tx) => tx.execute(sql`SELECT id FROM locations WHERE id = ${second.id} FOR UPDATE`),
  );

  expect(response.statusCode, response.body).toBe(200);
  expect(await read()).toMatchObject({ location: second.id, targetLocations: [first.id] });
});

test("a save that picks a Role and a Location holds them in the table order record saves use", async () => {
  const [place, role] = [await option("locations"), await option("roles")];

  const response = await whileHeld(
    testApp.database.db,
    async (tx) => {
      await tx.execute(sql`SET LOCAL deadlock_timeout = '10s'`);
      await tx.execute(sql`SELECT id FROM locations WHERE id = ${place.id} FOR UPDATE`);
    },
    () => patch({ targetRoles: [role.id], location: place.id }),
    (tx) => tx.execute(sql`SELECT id FROM roles WHERE id = ${role.id} FOR UPDATE`),
  );

  expect(response.statusCode, response.body).toBe(200);
  expect(await read()).toMatchObject({ location: place.id, targetRoles: [role.id] });
});

test("undoing a Clear of a picked Role and Location brings the Profile's picks back", async () => {
  const role = await option("roles");
  const place = await option("locations");
  await patch({ location: place.id, targetRoles: [role.id], targetLocations: [place.id] });

  const roles = (await options("roles")).filter((kept) => kept.id !== role.id);
  const clearedRole = await inject("PUT", "/api/option-lists/roles", { options: roles, deleted: [role.id], replacements: {}, cleared: [role.id] });
  const places = (await options("locations")).filter((kept) => kept.id !== place.id);
  const clearedPlace = await inject("PUT", "/api/option-lists/locations", { options: places, deleted: [place.id], replacements: {}, cleared: [place.id] });
  expect(await read()).toMatchObject({ location: null, targetRoles: [], targetLocations: [] });

  expect((await inject("POST", `/api/changes/${clearedPlace.json().change.id}/undo`, {})).statusCode).toBe(200);
  expect((await inject("POST", `/api/changes/${clearedRole.json().change.id}/undo`, {})).statusCode).toBe(200);
  expect(await read()).toMatchObject({ location: place.id, targetRoles: [role.id], targetLocations: [place.id] });
});

test("replacing a picked Role with one the Profile already picks leaves that one pick", async () => {
  const [role, replacement] = [await option("roles"), await option("roles")];
  await patch({ targetRoles: [role.id, replacement.id] });

  const roles = (await options("roles")).filter((kept) => kept.id !== role.id);
  const saved = await inject("PUT", "/api/option-lists/roles", { options: roles, deleted: [role.id], replacements: { [role.id]: replacement.id } });

  expect(saved.statusCode, saved.body).toBe(200);
  expect((await read()).targetRoles).toEqual([replacement.id]);
});
