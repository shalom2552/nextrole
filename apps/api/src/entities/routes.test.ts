import { copy, type EntityRecord, isRecord, type Option, quote } from "@nextrole/shared";
import { eq, type SQL, sql } from "drizzle-orm";
import { pgTable, text, uuid } from "drizzle-orm/pg-core";
import pg from "pg";
import { afterAll, beforeAll, beforeEach, expect, test, vi } from "vitest";
import { baseColumns } from "../db/columns.js";
import { customFieldDefinitions, locations, organizations, userLists } from "../db/schema.js";
import { withoutJournal } from "../journal/journal.js";
import { createTestApp, type TestApp, whileHeld } from "../test-app.js";

const badges = pgTable("badges", {
  ...baseColumns(),
  label: text("label").notNull(),
  organizationId: uuid("organization_id").references(() => organizations.id, { onDelete: "cascade" }),
});

let testApp: TestApp;
let kinds: Option[];
let telAviv: string;
let haifa: string;

beforeAll(async () => {
  testApp = await createTestApp({ schema: { badges } });
  kinds = (await testApp.app.inject({ method: "GET", url: "/api/option-lists/organization-kinds" })).json();
  const addLocation = async (name: string) => (await testApp.app.inject({ method: "POST", url: "/api/option-lists/locations", payload: { name } })).json().data.id;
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
    await tx.delete(customFieldDefinitions);
  });
});

function kindId(name: string): string {
  const found = kinds.find((kind) => kind.name === name);
  if (!found) throw new Error(`no kind ${name}`);
  return found.id;
}

const paragraph = (text: string) => ({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text }] }] });

function request(method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE", url: string, payload?: object) {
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

test("creating an Organization stores every field and is one undoable change", async () => {
  const response = await request("POST", "/api/entities/organizations", {
    name: "Acme",
    kind: kindId("Recruiting Agency"),
    location: telAviv,
    notes: paragraph("Big on Rust"),
  });

  expect(response.statusCode).toBe(200);
  const { data, change } = response.json();
  expect(change).toEqual({ id: expect.any(String), label: copy.changes.added(copy.terms.organization, "Acme") });
  expect(data).toEqual({
    id: expect.any(String),
    createdAt: expect.any(String),
    updatedAt: expect.any(String),
    archivedAt: null,
    values: {
      name: "Acme",
      kind: kindId("Recruiting Agency"),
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
  await create({ name: "Acme", kind: kindId("Employer") });
  await create({ name: "Gamma" });

  const response = await request("GET", "/api/entities/organizations");

  expect(response.json().map((record: EntityRecord) => [record.values.name, record.values.kind])).toEqual([
    ["Acme", kindId("Employer")],
    ["beta", null],
    ["Gamma", null],
  ]);
});

test("an invalid Organization is refused with a message per field", async () => {
  const nameRequired = copy.common.requiredError(copy.records.fields.name);
  const kindInvalid = copy.fields.value.oneOption(copy.terms.kind.title.one);
  const response = await request("POST", "/api/entities/organizations", { name: "", kind: "nope" });

  expect(response.statusCode).toBe(400);
  expect(response.json()).toEqual({
    message: `${nameRequired} ${kindInvalid}`,
    errors: { name: nameRequired, kind: kindInvalid },
  });
});

test("an edit changes only the fields it names, kind included, and undoes in one step", async () => {
  const acme = await create({ name: "Acme", kind: kindId("Employer"), location: haifa });

  const response = await request("PATCH", `/api/entities/organizations/${acme.id}`, {
    name: "Acme Ltd",
    kind: kindId("Course"),
  });

  expect(response.statusCode).toBe(200);
  const { data, change } = response.json();
  expect(change.label).toBe(copy.changes.edited(copy.terms.organization, "Acme Ltd"));
  expect(data.values).toMatchObject({ name: "Acme Ltd", kind: kindId("Course"), location: haifa });

  await request("POST", `/api/changes/${change.id}/undo`);
  expect((await get(acme.id)).json()).toEqual(acme);
});

test("an edit of one value names it, and a rename names both titles, so undo says what it brings back", async () => {
  const acme = await create({ name: "Acme", kind: kindId("Employer") });
  const patch = async (body: object) => (await request("PATCH", `/api/entities/organizations/${acme.id}`, body)).json().change.label;

  expect(await patch({ kind: kindId("Course") })).toBe(copy.changes.changed(copy.terms.kind.title.one, "Acme"));
  expect(await patch({ name: "Acme Ltd" })).toBe(copy.changes.renamed("Acme", "Acme Ltd"));
  const motto = await addField({ label: "Motto", kind: "text" });
  expect(await patch({ [motto]: "Build" })).toBe(copy.changes.changed(quote("Motto"), "Acme Ltd"));
});

test("deleting an Organization removes it; undo brings it back", async () => {
  const acme = await create({ name: "Acme", kind: kindId("Employer") });

  const response = await request("DELETE", `/api/entities/organizations/${acme.id}`);

  expect(response.statusCode).toBe(200);
  expect(response.json().change.label).toBe(copy.changes.deleted(copy.terms.organization, "Acme"));
  expect((await get(acme.id)).statusCode).toBe(404);

  await request("POST", `/api/changes/${response.json().change.id}/undo`);
  expect((await get(acme.id)).json()).toEqual(acme);
});

test("references count other records pointing at an Organization, not its own kind", async () => {
  const acme = await create({ name: "Acme", kind: kindId("Employer") });
  const references = () => request("GET", `/api/entities/organizations/${acme.id}/references`);
  expect((await references()).json()).toEqual({ removedFrom: 0, deleted: [] });

  await withoutJournal(testApp.database.db, (tx) => tx.insert(badges).values({ label: "Partner", organizationId: acme.id }));

  expect((await references()).json()).toEqual({ removedFrom: 1, deleted: [] });
});

test("a kind deleted since the page loaded is refused", async () => {
  const response = await request("POST", "/api/entities/organizations", {
    name: "Acme",
    kind: "0190a1b2-0000-7000-8000-000000000001",
  });

  expect(response.statusCode).toBe(409);
  expect(response.json()).toEqual({ message: copy.server.records.optionGoneError });
});

test("an unknown type or record is not found, on reads, writes and references alike", async () => {
  const missing = "0190a1b2-0000-7000-8000-000000000001";

  expect((await request("GET", "/api/entities/moods")).json()).toEqual({ message: copy.server.records.noTypeError("moods") });
  expect((await get("not-an-id")).json()).toEqual({ message: copy.server.records.noRecordError(copy.terms.organization) });
  for (const [method, url] of [
    ["GET", `/api/entities/organizations/${missing}`],
    ["POST", "/api/entities/moods"],
    ["PATCH", `/api/entities/moods/${missing}`],
    ["PATCH", `/api/entities/organizations/${missing}`],
    ["PATCH", "/api/entities/organizations/not-an-id"],
    ["DELETE", `/api/entities/organizations/${missing}`],
    ["GET", `/api/entities/organizations/${missing}/references`],
  ] as const) {
    expect((await request(method, url, method === "GET" || method === "DELETE" ? undefined : { name: "X" })).statusCode, `${method} ${url}`).toBe(404);
  }
});

async function addField(field: object): Promise<string> {
  const response = await request("POST", "/api/custom-fields", { entityType: "organizations", ...field });
  expect(response.statusCode).toBe(200);
  return response.json().data.id;
}

async function storedCustom(id: string) {
  const [row] = await testApp.database.db.select({ custom: organizations.custom }).from(organizations).where(eq(organizations.id, id));
  return row?.custom;
}

test("custom values are written and read by field id, empty ones as the kind's empty value", async () => {
  const size = await addField({ label: "Headcount", kind: "number" });
  const remote = await addField({ label: "Remote", kind: "checkbox" });
  const city = await addField({ label: "City", kind: "list", list: "locations" });
  const cities = await addField({ label: "Cities", kind: "list", list: "locations", several: true });
  const motto = await addField({ label: "Motto", kind: "text" });

  const acme = await create({ name: "Acme", [size]: 40, [remote]: true, [city]: haifa, [cities]: [telAviv, haifa] });

  expect(acme.values).toMatchObject({ [size]: 40, [remote]: true, [city]: haifa, [cities]: [telAviv, haifa], [motto]: null });
  expect(await storedCustom(acme.id)).toEqual({ [size]: 40, [remote]: true, [city]: haifa, [cities]: [telAviv, haifa] });
  expect((await get(acme.id)).json()).toEqual(acme);
  expect((await request("GET", "/api/entities/organizations")).json()).toEqual([acme]);
});

test("a patch merges custom values, clearing one removes its key, and undo restores it", async () => {
  const size = await addField({ label: "Headcount", kind: "number" });
  const motto = await addField({ label: "Motto", kind: "text" });
  const remote = await addField({ label: "Remote", kind: "checkbox" });
  const acme = await create({ name: "Acme", [size]: 40, [motto]: "Ship it", [remote]: true });

  const merged = await request("PATCH", `/api/entities/organizations/${acme.id}`, { [size]: 50 });
  expect(merged.json().data.values).toMatchObject({ [size]: 50, [motto]: "Ship it", [remote]: true });
  expect(await storedCustom(acme.id)).toEqual({ [size]: 50, [motto]: "Ship it", [remote]: true });

  const cleared = await request("PATCH", `/api/entities/organizations/${acme.id}`, { [motto]: "", [remote]: false });
  expect(cleared.json().data.values).toMatchObject({ [size]: 50, [motto]: null, [remote]: false });
  expect(await storedCustom(acme.id)).toEqual({ [size]: 50 });

  await request("POST", `/api/changes/${cleared.json().change.id}/undo`);
  expect(await storedCustom(acme.id)).toEqual({ [size]: 50, [motto]: "Ship it", [remote]: true });
});

test("custom multi option values come back in option order", async () => {
  const cities = await addField({ label: "Cities", kind: "list", list: "locations", several: true });

  const acme = await create({ name: "Acme", [cities]: [haifa, telAviv] });

  expect(acme.values[cities]).toEqual([telAviv, haifa]);
  expect((await get(acme.id)).json().values[cities]).toEqual([telAviv, haifa]);
});

test("a custom number outside its range is refused", async () => {
  const size = await addField({ label: "Headcount", kind: "number", min: 1, max: 10 });

  const response = await request("POST", "/api/entities/organizations", { name: "Acme", [size]: 11 });

  expect(response.statusCode).toBe(400);
  expect(response.json().errors).toEqual({ [size]: copy.fields.value.between("Headcount", 1, 10) });
});

test("a custom list value naming an unknown or deleted option is refused like a built-in one", async () => {
  const city = await addField({ label: "City", kind: "list", list: "locations" });
  const cities = await addField({ label: "Cities", kind: "list", list: "locations", several: true });
  const eilat = (await request("POST", "/api/option-lists/locations", { name: "Eilat" })).json().data.id;
  await withoutJournal(testApp.database.db, (tx) => tx.delete(locations).where(eq(locations.id, eilat)));
  const acme = await create({ name: "Acme" });
  const gone = { message: copy.server.records.optionGoneError };

  const unknown = await request("POST", "/api/entities/organizations", { name: "Beta", [city]: "0190a1b2-0000-7000-8000-000000000001" });
  const deleted = await request("PATCH", `/api/entities/organizations/${acme.id}`, { [cities]: [haifa, eilat] });

  expect([unknown.statusCode, unknown.json()]).toEqual([409, gone]);
  expect([deleted.statusCode, deleted.json()]).toEqual([409, gone]);
  expect(await storedCustom(acme.id)).toEqual({});
});

test("a patch naming a deleted custom field is refused as stale", async () => {
  const motto = await addField({ label: "Motto", kind: "text" });
  const acme = await create({ name: "Acme", [motto]: "Ship it" });
  await request("DELETE", `/api/custom-fields/${motto}`);

  const response = await request("PATCH", `/api/entities/organizations/${acme.id}`, { [motto]: "Again" });

  expect(response.statusCode).toBe(409);
  expect(response.json()).toEqual({ message: copy.server.records.fieldGoneError });
  expect((await get(acme.id)).json().values).not.toHaveProperty(motto);
});

test("an invalid edit is refused with a message per field and changes nothing", async () => {
  const acme = await create({ name: "Acme" });

  const response = await request("PATCH", `/api/entities/organizations/${acme.id}`, { name: "", location: "nope" });

  expect(response.statusCode).toBe(400);
  expect(Object.keys(response.json().errors)).toEqual(["name", "location"]);
  expect((await get(acme.id)).json()).toEqual(acme);
});

test("an edit that changes nothing writes no change and keeps updatedAt", async () => {
  const motto = await addField({ label: "Motto", kind: "text" });
  const founded = await addField({ label: "Founded", kind: "date", time: true });
  const values = { name: "Acme", kind: kindId("Employer"), notes: paragraph("Big on Rust"), [motto]: "Ship it", [founded]: "2020-01-02T03:04:05.000Z" };
  const acme = await create(values);

  for (const patch of [{}, { name: " Acme ", kind: kindId("Employer") }, values, { [founded]: "2020-01-02T05:04:05+02:00" }]) {
    const response = await request("PATCH", `/api/entities/organizations/${acme.id}`, patch);
    expect(response.statusCode).toBe(200);
    expect(response.json().change).toBeNull();
  }
  expect((await get(acme.id)).json().updatedAt).toBe(acme.updatedAt);
});

const nul = String.fromCharCode(0);

test("a NUL in a text or rich text value is dropped", async () => {
  const response = await request("POST", "/api/entities/organizations", { name: `Ac${nul}me`, notes: paragraph(`Big${nul} on Rust`) });

  expect(response.statusCode, response.body).toBe(200);
  expect(response.json().data.values).toMatchObject({ name: "Acme", notes: paragraph("Big on Rust") });
});

test("a lone surrogate half in a name, notes or custom value is stored as U+FFFD instead of failing", async () => {
  const motto = await addField({ label: "Motto", kind: "text" });
  const lone = String.fromCharCode(0xd83d);

  const response = await request("POST", "/api/entities/organizations", { name: `Acme ${lone}`, notes: paragraph(`Big ${lone}`), [motto]: `Go ${lone}` });

  expect(response.statusCode, response.body).toBe(200);
  expect(response.json().data.values).toMatchObject({ name: "Acme \uFFFD", notes: paragraph("Big \uFFFD"), [motto]: "Go \uFFFD" });
});

async function deleteLocation(id: string) {
  const all: Option[] = (await request("GET", "/api/option-lists/locations")).json();
  const response = await request("PUT", "/api/option-lists/locations", {
    options: all.filter((option) => option.id !== id),
    deleted: [id],
    replacements: {},
  });
  expect(response.statusCode, response.body).toBe(200);
}

const addLocation = async (name: string): Promise<string> => (await request("POST", "/api/option-lists/locations", { name })).json().data.id;

test("an undo that would point a record at an option deleted since says it was deleted", async () => {
  const acre = await addLocation("Acre");
  const acme = await create({ name: "Acme", kind: kindId("Employer"), location: acre });
  const moved = (await request("PATCH", `/api/entities/organizations/${acme.id}`, { location: haifa })).json().change;
  await deleteLocation(acre);

  const undo = await request("POST", `/api/changes/${moved.id}/undo`);

  expect(undo.statusCode).toBe(409);
  expect(undo.json().message).toContain(copy.changes.undo.reasons.pointedAtGone);
  expect((await get(acme.id)).json().values.location).toBe(haifa);
});

test("an undo that puts back a deleted option in a single custom value reads it as empty", async () => {
  const city = await addField({ label: "City", kind: "list", list: "locations" });
  const acre = await addLocation("Acre");
  const acme = await create({ name: "Acme", [city]: acre });
  const cleared = (await request("PATCH", `/api/entities/organizations/${acme.id}`, { [city]: null })).json().change;
  await deleteLocation(acre);

  expect((await request("POST", `/api/changes/${cleared.id}/undo`)).statusCode).toBe(200);

  expect((await get(acme.id)).json().values[city]).toBeNull();
  expect((await request("GET", "/api/custom-fields/filled?entityType=organizations")).json()).toEqual({ [city]: 0 });
});

test("an undo that puts back a deleted option in a multi custom value leaves it out", async () => {
  const cities = await addField({ label: "Cities", kind: "list", list: "locations", several: true });
  const nazareth = await addLocation("Nazareth");
  const acme = await create({ name: "Acme", [cities]: [nazareth, haifa] });
  const edited = (await request("PATCH", `/api/entities/organizations/${acme.id}`, { [cities]: [haifa] })).json().change;
  await deleteLocation(nazareth);

  expect((await request("POST", `/api/changes/${edited.id}/undo`)).statusCode).toBe(200);

  expect((await get(acme.id)).json().values[cities]).toEqual([haifa]);
  expect((await request("GET", "/api/custom-fields/filled?entityType=organizations")).json()).toEqual({ [cities]: 1 });
});

test("deleting an option moves a value whose shape is not the field's to the replacement", async () => {
  const cities = await addField({ label: "Cities", kind: "list", list: "locations", several: true });
  const acre = await addLocation("Acre");
  const acme = await create({ name: "Acme" });
  await withoutJournal(testApp.database.db, (tx) =>
    tx
      .update(organizations)
      .set({ custom: { [cities]: acre } })
      .where(eq(organizations.id, acme.id)),
  );
  expect((await get(acme.id)).json().values[cities]).toEqual([acre]);

  const all: Option[] = (await request("GET", "/api/option-lists/locations")).json();
  const saved = await request("PUT", "/api/option-lists/locations", {
    options: all.filter((option) => option.id !== acre),
    deleted: [acre],
    replacements: { [acre]: haifa },
  });
  expect(saved.statusCode, saved.body).toBe(200);

  expect((await get(acme.id)).json().values[cities]).toEqual([haifa]);
});

test("a kind edit racing an option save that moves records is not a server error", async () => {
  const acme = await create({ name: "Acme", kind: kindId("Employer") });

  const response = await whileHeld(
    testApp.database.db,
    async (tx) => {
      await tx.execute(sql`SET LOCAL deadlock_timeout = '10s'`);
      await tx.execute(sql`SELECT id FROM organization_kinds FOR UPDATE`);
    },
    () => request("PATCH", `/api/entities/organizations/${acme.id}`, { kind: kindId("Course") }),
    (tx) => tx.execute(sql`UPDATE organizations SET kind_id = ${kindId("Course")} WHERE kind_id = ${kindId("Employer")}`),
  );

  expect(response.statusCode, response.body).toBe(200);
});

test("undoing a kind edit racing an option save that moves records is not a server error", async () => {
  const acme = await create({ name: "Acme", kind: kindId("Employer") });
  const edit = (await request("PATCH", `/api/entities/organizations/${acme.id}`, { kind: kindId("Course") })).json().change;

  const response = await whileHeld(
    testApp.database.db,
    async (tx) => {
      await tx.execute(sql`SET LOCAL deadlock_timeout = '10s'`);
      await tx.execute(sql`SELECT id FROM organization_kinds FOR UPDATE`);
    },
    () => request("POST", `/api/changes/${edit.id}/undo`),
    (tx) => tx.execute(sql`UPDATE organizations SET kind_id = ${kindId("Employer")} WHERE kind_id = ${kindId("Course")}`),
  );

  expect(response.statusCode, response.body).toBe(409);
});

test("deleting a record while a notes save on it drops a mention waits for the save instead of deadlocking", async () => {
  const dana = (await request("POST", "/api/entities/contacts", { name: "Dana" })).json().data.id as string;
  const mention = { type: "doc", content: [{ type: "paragraph", content: [{ type: "mention", attrs: { type: "contacts", id: dana, label: "Dana" } }] }] };
  const acme = await create({ name: "Acme", notes: mention });

  const response = await whileHeld(
    testApp.database.db,
    async (tx) => {
      await tx.execute(sql`SET LOCAL deadlock_timeout = '10s'`);
      await tx.execute(sql`UPDATE organizations SET name = 'Acme Ltd' WHERE id = ${acme.id}`);
    },
    () => request("DELETE", `/api/entities/organizations/${acme.id}`),
    (tx) => tx.execute(sql`DELETE FROM mentions WHERE from_id = ${acme.id}`),
  );

  expect(response.statusCode, response.body).toBe(200);
  expect((await get(acme.id)).statusCode).toBe(404);
});

test("a write waiting on a custom field that is deleted meanwhile is refused for a value and goes through for a clear", async () => {
  for (const [value, status] of [
    ["Again", 409],
    ["", 200],
  ] as const) {
    const motto = await addField({ label: "Motto", kind: "text" });
    const acme = await create({ name: "Acme" });

    const response = await whileHeld(
      testApp.database.db,
      (tx) => tx.delete(customFieldDefinitions).where(eq(customFieldDefinitions.id, motto)),
      () => request("PATCH", `/api/entities/organizations/${acme.id}`, { name: "Acme Ltd", [motto]: value }),
    );

    expect(response.statusCode, JSON.stringify(value)).toBe(status);
    expect(await storedCustom(acme.id)).toEqual({});
  }
});

async function heldInOrder(first: SQL, second: SQL, racing: () => ReturnType<typeof request>) {
  return whileHeld(
    testApp.database.db,
    async (tx) => {
      await tx.execute(sql`SET LOCAL deadlock_timeout = '10s'`);
      await tx.execute(first);
    },
    racing,
    (tx) => tx.execute(second),
  );
}

test("a save picking options of two lists holds them in table order, so it waits on an option save instead of deadlocking", async () => {
  const acme = await create({ name: "Acme" });
  const course = kindId("Course");

  const response = await heldInOrder(sql`SELECT id FROM locations WHERE id = ${haifa} FOR UPDATE`, sql`SELECT id FROM organization_kinds WHERE id = ${course} FOR UPDATE`, () =>
    request("PATCH", `/api/entities/organizations/${acme.id}`, { kind: course, location: haifa }),
  );

  expect(response.statusCode, response.body).toBe(200);
  expect((await get(acme.id)).json().values).toMatchObject({ kind: course, location: haifa });
});

test("a save picking options of two user lists holds them in id order across both lists", async () => {
  try {
    const field = async (label: string) => (await request("POST", "/api/custom-fields", { entityType: "organizations", label, kind: "list", list: { new: label } })).json().data;
    const [mode, plan] = [await field("Mode"), await field("Plan")];
    const option = async (list: string, name: string) => (await request("POST", `/api/option-lists/${list}`, { name })).json().data.id as string;
    const yearly = await option(plan.list, "Yearly");
    const remote = await option(mode.list, "Remote");
    expect(yearly < remote).toBe(true);
    const acme = await create({ name: "Acme" });

    const response = await heldInOrder(sql`SELECT id FROM user_list_options WHERE id = ${yearly} FOR UPDATE`, sql`SELECT id FROM user_list_options WHERE id = ${remote} FOR UPDATE`, () =>
      request("PATCH", `/api/entities/organizations/${acme.id}`, { [mode.id]: remote, [plan.id]: yearly }),
    );

    expect(response.statusCode, response.body).toBe(200);
    expect((await get(acme.id)).json().values).toMatchObject({ [mode.id]: remote, [plan.id]: yearly });
  } finally {
    await withoutJournal(testApp.database.db, async (tx) => {
      await tx.delete(customFieldDefinitions);
      await tx.delete(userLists);
    });
  }
});

test("an option of another user list is refused", async () => {
  try {
    const field = async (label: string) => (await request("POST", "/api/custom-fields", { entityType: "organizations", label, kind: "list", list: { new: label } })).json().data;
    const [mode, plan] = [await field("Mode"), await field("Plan")];
    const yearly = (await request("POST", `/api/option-lists/${plan.list}`, { name: "Yearly" })).json().data.id as string;
    const acme = await create({ name: "Acme" });

    const response = await request("PATCH", `/api/entities/organizations/${acme.id}`, { [mode.id]: yearly });

    expect(response.statusCode).toBe(409);
  } finally {
    await withoutJournal(testApp.database.db, async (tx) => {
      await tx.delete(customFieldDefinitions);
      await tx.delete(userLists);
    });
  }
});

test("deleting an Organization reads the custom field definitions once, not once per dependent type", async () => {
  const acme = await create({ name: "Acme" });
  const textOf = (query: unknown) => (typeof query === "string" ? query : isRecord(query) && typeof query.text === "string" ? query.text : "");
  const spy = vi.spyOn(pg.Client.prototype, "query");
  try {
    const response = await request("DELETE", `/api/entities/organizations/${acme.id}`);
    expect(response.statusCode, response.body).toBe(200);
    const reads = spy.mock.calls.map(([query]) => textOf(query)).filter((text) => text.includes('from "custom_field_definitions"') && /for share/i.test(text));
    expect(reads).toHaveLength(1);
  } finally {
    spy.mockRestore();
  }
});
