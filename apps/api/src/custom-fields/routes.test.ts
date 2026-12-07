import { randomUUID } from "node:crypto";
import { copy, isRecord, listTitleTaken } from "@nextrole/shared";
import { eq, sql } from "drizzle-orm";
import pg from "pg";
import { afterAll, beforeAll, beforeEach, expect, test, vi } from "vitest";
import { pgErrorCode, pgErrors } from "../db/errors.js";
import { customFieldDefinitions, locations, organizations, userLists } from "../db/schema.js";
import { withoutJournal } from "../journal/journal.js";
import { countStatements, createTestApp, type TestApp, whileHeld } from "../test-app.js";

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
    await tx.delete(customFieldDefinitions);
    await tx.delete(locations);
  });
});

const inject = (method: "GET" | "POST" | "PATCH" | "PUT" | "DELETE", url: string, payload?: object) =>
  testApp.app.inject({ method, url, payload });

async function create(entityType: string, label: string, extra: object = {}) {
  const response = await inject("POST", "/api/custom-fields", { entityType, label, kind: "text", ...extra });
  expect(response.statusCode).toBe(200);
  return response.json().data;
}

async function addOrganization(name: string, custom: object) {
  return withoutJournal(testApp.database.db, async (tx) => {
    const [row] = await tx.insert(organizations).values({ name, custom }).returning();
    return row as { id: string; updatedAt: Date };
  });
}

async function patchAsPreviewed(id: string, patch: object) {
  const preview = await inject("POST", `/api/custom-fields/${id}/preview`, patch);
  expect(preview.statusCode).toBe(200);
  return inject("PATCH", `/api/custom-fields/${id}`, { ...patch, lost: preview.json().lost });
}

function whileKindChanges(fieldId: string, settings: { kind: string } & Record<string, unknown>, racing: () => Promise<unknown>) {
  const { kind, ...rest } = settings;
  return whileHeld(
    testApp.database.db,
    (tx) => tx.update(customFieldDefinitions).set({ kind, settings: rest }).where(eq(customFieldDefinitions.id, fieldId)),
    racing,
  );
}

const textOf = (query: unknown) => (typeof query === "string" ? query : isRecord(query) && typeof query.text === "string" ? query.text : "");

async function customOf(id: string) {
  const [row] = await testApp.database.db.select().from(organizations).where(eq(organizations.id, id));
  return row as unknown as { custom: Record<string, unknown>; updatedAt: Date };
}

test("create puts a field last in its type and returns its definition", async () => {
  const first = await create("organizations", "Headcount");
  const second = await create("organizations", "Stage", { kind: "number", min: 1 });
  const other = await create("contacts", "Nickname");
  expect([first.position, second.position, other.position]).toEqual([0, 1, 0]);
  expect(second).toMatchObject({ entityType: "organizations", kind: "number", min: 1, max: null, showInTable: false, showOnCards: false });
  expect(second).not.toHaveProperty("filled");
});

test("create is refused with errors by key", async () => {
  const response = await inject("POST", "/api/custom-fields", { entityType: "organizations", label: "", kind: "text" });
  expect(response.statusCode).toBe(400);
  expect(response.json().errors).toEqual({ label: copy.fields.errors.nameRequired });
  expect((await inject("POST", "/api/custom-fields", { entityType: "nope", label: "A", kind: "text" })).statusCode).toBe(400);
});

test("a hidden type such as Blocks takes no custom field", async () => {
  const response = await inject("POST", "/api/custom-fields", { entityType: "blocks", label: "Goal", kind: "text" });
  expect(response.statusCode).toBe(400);
  expect(response.json().errors).toEqual({ entityType: copy.server.pickRecordTypeError });
  expect((await inject("GET", "/api/custom-fields?entityType=blocks")).json()).toEqual([]);
});

test("a field made with a list that does not exist is refused at the list", async () => {
  const response = await inject("POST", "/api/custom-fields", { entityType: "organizations", label: "Mode", kind: "list", list: randomUUID() });
  expect(response.statusCode).toBe(400);
  expect(response.json()).toEqual({ message: copy.server.fields.pickListError, errors: { list: copy.server.fields.pickListError } });
});

const filled = async (entityType: string) => {
  const response = await inject("GET", `/api/custom-fields/filled?entityType=${entityType}`);
  expect(response.statusCode, response.body).toBe(200);
  return response.json() as Record<string, number>;
};

test("GET lists all fields or one type's, as definitions only", async () => {
  const size = await create("organizations", "Headcount");
  await create("contacts", "Nickname");
  await addOrganization("A", { [size.id]: "big" });
  const all = (await inject("GET", "/api/custom-fields")).json();
  expect(all).toHaveLength(2);
  const mine = (await inject("GET", "/api/custom-fields?entityType=organizations")).json();
  expect(mine).toMatchObject([{ id: size.id, label: "Headcount" }]);
  expect(mine[0]).not.toHaveProperty("filled");
});

test("GET definitions takes the same statements and reads no record, however many records there are", async () => {
  await create("organizations", "Headcount");
  const read = () => inject("GET", "/api/custom-fields?entityType=organizations");
  const few = await countStatements(read);
  for (let n = 0; n < 30; n++) await addOrganization(`Org ${n}`, {});
  expect(await countStatements(read)).toBe(few);
  expect(few).toBe(1);
});

test("filled counts each field's records with a value, one type at a time", async () => {
  const size = await create("organizations", "Headcount");
  const nickname = await create("contacts", "Nickname");
  await addOrganization("A", { [size.id]: "big" });
  await addOrganization("B", { [size.id]: "" });
  await addOrganization("C", {});
  expect(await filled("organizations")).toEqual({ [size.id]: 1 });
  expect(await filled("contacts")).toEqual({ [nickname.id]: 0 });
  expect((await inject("GET", "/api/custom-fields/filled")).statusCode).toBe(400);
  expect((await inject("GET", "/api/custom-fields/filled?entityType=nope")).statusCode).toBe(400);
});

test("a checkbox counts as filled only when checked", async () => {
  const remote = await create("organizations", "Remote", { kind: "checkbox" });
  await addOrganization("A", { [remote.id]: true });
  await addOrganization("B", { [remote.id]: false });
  expect(await filled("organizations")).toEqual({ [remote.id]: 1 });
});

test("list and relation values count only when they name an option or record that exists, in either shape", async () => {
  const location = async (name: string): Promise<string> => (await inject("POST", "/api/option-lists/locations", { name })).json().data.id;
  const haifa = await location("Haifa");
  const acre = await location("Acre");
  const city = await create("organizations", "City", { kind: "list", list: "locations" });
  const cities = await create("organizations", "Cities", { kind: "list", list: "locations", several: true });
  const parent = await create("organizations", "Parent", { kind: "relation", target: "organizations" });
  const parents = await create("organizations", "Parents", { kind: "relation", target: "organizations", several: true });
  const gone = "0190a1b2-0000-7000-8000-000000000001";
  const owner = await addOrganization("Owner", {});
  await addOrganization("Both live", { [city.id]: haifa, [cities.id]: [acre, haifa], [parent.id]: owner.id, [parents.id]: [owner.id] });
  await addOrganization("Gone", { [city.id]: gone, [cities.id]: [gone], [parent.id]: gone, [parents.id]: [gone] });
  await addOrganization("Mixed", { [city.id]: [gone, acre], [cities.id]: haifa, [parent.id]: [gone, owner.id], [parents.id]: owner.id });
  await addOrganization("Empty", { [city.id]: [], [cities.id]: "not an id", [parent.id]: null, [parents.id]: [42, "Owner"] });
  expect(await filled("organizations")).toEqual({ [city.id]: 2, [cities.id]: 2, [parent.id]: 2, [parents.id]: 2 });
});

test("patch changes label, settings, showInTable and showOnCards", async () => {
  const field = await create("organizations", "Score", { kind: "number" });
  const patched = await inject("PATCH", `/api/custom-fields/${field.id}`, { label: "Rating", max: 5, showInTable: true, showOnCards: true });
  expect(patched.statusCode).toBe(200);
  expect(patched.json().data).toMatchObject({ label: "Rating", max: 5, showInTable: true, showOnCards: true, kind: "number" });
  expect((await inject("PATCH", `/api/custom-fields/${field.id}`, { showOnCards: "on" })).json().errors).toEqual({ showOnCards: copy.fields.errors.showOnCardsOnOff });
  expect((await inject("PATCH", `/api/custom-fields/${field.id}`, { label: "" })).statusCode).toBe(400);
  expect((await inject("PATCH", "/api/custom-fields/nope", { label: "x" })).statusCode).toBe(404);
});

test("preview lists the values a kind change would drop, by title, and writes nothing", async () => {
  const size = await create("organizations", "Headcount");
  const b = await addOrganization("Beta", { [size.id]: "about 40" });
  await addOrganization("Gamma", { [size.id]: "12" });
  const a = await addOrganization("Alpha", { [size.id]: "lots" });
  const response = await inject("POST", `/api/custom-fields/${size.id}/preview`, { kind: "number" });
  expect(response.statusCode).toBe(200);
  expect(response.json()).toEqual({
    lost: [
      { id: a.id, title: "Alpha", value: "lots" },
      { id: b.id, title: "Beta", value: "about 40" },
    ],
  });
  expect((await customOf(a.id)).custom).toEqual({ [size.id]: "lots" });
  expect((await inject("GET", "/api/custom-fields")).json()[0]).toMatchObject({ kind: "text" });
  expect((await inject("POST", `/api/custom-fields/${size.id}/preview`, { kind: "nope" })).statusCode).toBe(400);
  expect((await inject("POST", `/api/custom-fields/${size.id}/preview`, { kind: "number", timeZone: "Mars/Base" })).statusCode).toBe(400);
});

test("a kind change converts every value in one change without touching updatedAt, and undo restores them", async () => {
  const size = await create("organizations", "Headcount");
  const keep = await create("organizations", "Keep");
  const one = await addOrganization("A", { [size.id]: "12", [keep.id]: "x" });
  const two = await addOrganization("B", { [size.id]: "lots" });

  const patched = await patchAsPreviewed(size.id, { kind: "number", min: 0 });
  expect(patched.statusCode).toBe(200);
  expect(patched.json().data).toMatchObject({ kind: "number", min: 0, max: null });
  expect(await filled("organizations")).toMatchObject({ [size.id]: 1 });
  expect(await customOf(one.id)).toMatchObject({ custom: { [size.id]: 12, [keep.id]: "x" }, updatedAt: one.updatedAt });
  expect(await customOf(two.id)).toMatchObject({ custom: {}, updatedAt: two.updatedAt });

  const undo = await inject("POST", `/api/changes/${patched.json().change.id}/undo`);
  expect(undo.statusCode).toBe(200);
  expect((await customOf(one.id)).custom).toEqual({ [size.id]: "12", [keep.id]: "x" });
  expect((await customOf(two.id)).custom).toEqual({ [size.id]: "lots" });
  expect((await inject("GET", "/api/custom-fields")).json()[0]).toMatchObject({ kind: "text" });
});

test("a kind change takes the same statements however many records hold a value", async () => {
  const convert = async (count: number) => {
    const size = await create("organizations", `Headcount ${count}`);
    for (let n = 0; n < count; n++) await addOrganization(`Org ${count} ${n}`, { [size.id]: String(n) });
    return countStatements(() => inject("PATCH", `/api/custom-fields/${size.id}`, { kind: "number" }));
  };
  const few = await convert(2);
  expect(await convert(30)).toBe(few);
});

test("a kind change to a new list reads the stored values once", async () => {
  const mode = await create("organizations", "Mode");
  await addOrganization("A", { [mode.id]: "Remote" });
  const spy = vi.spyOn(pg.Client.prototype, "query");
  try {
    const response = await inject("PATCH", `/api/custom-fields/${mode.id}`, { kind: "list", list: { new: "Office Plans" } });
    expect(response.statusCode, response.body).toBe(200);
    const reads = spy.mock.calls.map(([query]) => textOf(query)).filter((text) => /^select\b/i.test(text) && text.includes("custom ?"));
    expect(reads).toHaveLength(1);
  } finally {
    spy.mockRestore();
  }
});

test("a salary field stores an amount and period in custom, and converts to and from a number", async () => {
  const pay = await create("organizations", "Pay", { kind: "salary" });
  const created = await inject("POST", "/api/entities/organizations", { name: "Acme", [pay.id]: { amount: 7000, period: "month" } });
  expect(created.statusCode).toBe(200);
  const { id } = created.json().data;
  expect((await customOf(id)).custom).toEqual({ [pay.id]: { amount: 7000, period: "month" } });
  expect((await inject("GET", `/api/entities/organizations/${id}`)).json().values[pay.id]).toEqual({ amount: 7000, period: "month" });
  expect((await inject("PATCH", `/api/entities/organizations/${id}`, { [pay.id]: { amount: 7000, period: "week" } })).statusCode).toBe(400);

  const preview = await inject("POST", `/api/custom-fields/${pay.id}/preview`, { kind: "number" });
  expect(preview.json().lost).toEqual([{ id, title: "Acme", value: copy.optionLists.fixed.salaryPeriods.month.toLowerCase() }]);
  expect((await patchAsPreviewed(pay.id, { kind: "number" })).statusCode).toBe(200);
  expect((await customOf(id)).custom).toEqual({ [pay.id]: 7000 });
  expect((await patchAsPreviewed(pay.id, { kind: "salary" })).statusCode).toBe(200);
  expect((await customOf(id)).custom).toEqual({ [pay.id]: { amount: 7000, period: "year" } });
});

test("a narrower number range drops values outside it", async () => {
  const score = await create("organizations", "Score", { kind: "number" });
  const low = await addOrganization("Low", { [score.id]: 2 });
  const high = await addOrganization("High", { [score.id]: 9 });
  const preview = await inject("POST", `/api/custom-fields/${score.id}/preview`, { max: 5 });
  expect(preview.json().lost).toEqual([{ id: high.id, title: "High", value: "9" }]);
  expect((await inject("PATCH", `/api/custom-fields/${score.id}`, { max: 5, lost: preview.json().lost })).statusCode).toBe(200);
  expect((await customOf(low.id)).custom).toEqual({ [score.id]: 2 });
  expect((await customOf(high.id)).custom).toEqual({});
});

test("text becomes a list by option name, and Several off keeps the first option", async () => {
  const addOption = async (name: string) =>
    (await inject("POST", "/api/option-lists/locations", { name })).json().data as { id: string };
  const remote = await addOption("Remote");
  const hybrid = await addOption("Hybrid");
  const mode = await create("organizations", "Mode");
  const one = await addOrganization("A", { [mode.id]: "remote, HYBRID" });
  const two = await addOrganization("B", { [mode.id]: "Mars" });

  const preview = await inject("POST", `/api/custom-fields/${mode.id}/preview`, { kind: "list", list: "locations", several: true });
  expect(preview.json().lost).toEqual([{ id: two.id, title: "B", value: "Mars" }]);
  expect((await patchAsPreviewed(mode.id, { kind: "list", list: "locations", several: true })).statusCode).toBe(200);
  expect((await customOf(one.id)).custom).toEqual({ [mode.id]: [remote.id, hybrid.id] });

  const single = await inject("POST", `/api/custom-fields/${mode.id}/preview`, { several: false });
  expect(single.json().lost).toEqual([{ id: one.id, title: "A", value: "Hybrid" }]);
  expect((await patchAsPreviewed(mode.id, { several: false })).statusCode).toBe(200);
  expect((await customOf(one.id)).custom).toEqual({ [mode.id]: remote.id });
});

test("reorder sets positions for one type and refuses a stale id set", async () => {
  const a = await create("organizations", "A");
  const b = await create("organizations", "B");
  const c = await create("organizations", "C");
  const response = await inject("PUT", "/api/custom-fields/order", { entityType: "organizations", ids: [c.id, a.id, b.id] });
  expect(response.statusCode).toBe(200);
  expect(response.json().data.map((field: { id: string }) => field.id)).toEqual([c.id, a.id, b.id]);
  const stale = await inject("PUT", "/api/custom-fields/order", { entityType: "organizations", ids: [a.id, b.id] });
  expect(stale.statusCode).toBe(409);
});

test("delete strips the key from every record without touching updatedAt, and undo restores the values", async () => {
  const size = await create("organizations", "Headcount");
  const keep = await create("organizations", "Keep");
  const one = await addOrganization("A", { [size.id]: "big", [keep.id]: "x" });
  const two = await addOrganization("B", { [keep.id]: "y" });

  const deleted = await inject("DELETE", `/api/custom-fields/${size.id}`);
  expect(deleted.statusCode).toBe(200);
  expect(await customOf(one.id)).toMatchObject({ custom: { [keep.id]: "x" }, updatedAt: one.updatedAt });
  expect((await customOf(two.id)).custom).toEqual({ [keep.id]: "y" });
  expect((await inject("GET", "/api/custom-fields")).json()).toHaveLength(1);

  const undo = await inject("POST", `/api/changes/${deleted.json().change.id}/undo`);
  expect(undo.statusCode).toBe(200);
  expect(await customOf(one.id)).toMatchObject({ custom: { [size.id]: "big", [keep.id]: "x" }, updatedAt: one.updatedAt });
  expect((await inject("GET", "/api/custom-fields")).json()).toHaveLength(2);
  expect((await inject("DELETE", "/api/custom-fields/nope")).statusCode).toBe(404);
});

test("a PATCH that would clear other values than the preview showed is refused and writes nothing", async () => {
  const size = await create("organizations", "Headcount");
  const a = await addOrganization("A", { [size.id]: "lots" });
  const preview = (await inject("POST", `/api/custom-fields/${size.id}/preview`, { kind: "number" })).json().lost;
  expect(preview).toEqual([{ id: a.id, title: "A", value: "lots" }]);
  await addOrganization("B", { [size.id]: "many" });

  const stale = await inject("PATCH", `/api/custom-fields/${size.id}`, { kind: "number", lost: preview });
  expect(stale.statusCode).toBe(409);
  expect(stale.json().message).toBe(copy.server.fields.lossesChangedError(2));
  expect((await inject("PATCH", `/api/custom-fields/${size.id}`, { kind: "number" })).statusCode).toBe(409);
  expect((await inject("PATCH", `/api/custom-fields/${size.id}`, { kind: "number", lost: "all" })).statusCode).toBe(400);
  expect((await inject("GET", "/api/custom-fields")).json()[0]).toMatchObject({ kind: "text" });
  expect((await customOf(a.id)).custom).toEqual({ [size.id]: "lots" });

  expect((await patchAsPreviewed(size.id, { kind: "number" })).statusCode).toBe(200);
  expect((await customOf(a.id)).custom).toEqual({});
});

test("a rename of a field whose saved settings came back from jsonb converts nothing", async () => {
  const score = await create("organizations", "Score", { kind: "number", min: 0, max: 10 });
  const odd = await addOrganization("Odd", { [score.id]: 50 });
  const renamed = await inject("PATCH", `/api/custom-fields/${score.id}`, { label: "Rating" });
  expect(renamed.statusCode).toBe(200);
  expect((await customOf(odd.id)).custom).toEqual({ [score.id]: 50 });
});

test("Show on Cards turns on as one change named for it, and undo turns it off", async () => {
  const score = await create("organizations", "Score");
  const patched = await inject("PATCH", `/api/custom-fields/${score.id}`, { showOnCards: true });
  expect(patched.statusCode).toBe(200);
  expect(patched.json().change.label).toBe(copy.changes.set(copy.fields.settings.showOnCards, "Score", copy.changes.settingValue.on));
  expect((await inject("GET", "/api/custom-fields?entityType=organizations")).json()[0]).toMatchObject({ showOnCards: true, showInTable: false });
  expect((await inject("POST", `/api/changes/${patched.json().change.id}/undo`)).statusCode).toBe(200);
  expect((await inject("GET", "/api/custom-fields?entityType=organizations")).json()[0]).toMatchObject({ showOnCards: false });
  expect((await inject("PATCH", `/api/custom-fields/${score.id}`, { showOnCards: false })).json().change).toBeNull();
});

test("a PATCH that changes nothing writes no change", async () => {
  const score = await create("organizations", "Score", { kind: "number", min: 0, max: 10 });

  for (const patch of [{}, { label: "Score", min: 0 }]) {
    const response = await inject("PATCH", `/api/custom-fields/${score.id}`, patch);
    expect(response.statusCode, response.body).toBe(200);
    expect(response.json().change).toBeNull();
  }
});

test("a PATCH that overlaps a kind change applies on top of it instead of undoing it", async () => {
  const size = await create("organizations", "Headcount");
  const response = (await whileKindChanges(size.id, { kind: "number", min: null, max: null }, () =>
    inject("PATCH", `/api/custom-fields/${size.id}`, { label: "Headcount" }),
  )) as Awaited<ReturnType<typeof inject>>;
  expect(response.statusCode).toBe(200);
  expect(response.json().data).toMatchObject({ label: "Headcount", kind: "number" });
});

test("a record write still holding the old kind's value when the kind changes is refused", async () => {
  const size = await create("organizations", "Headcount");
  const a = await addOrganization("A", {});
  const response = (await whileKindChanges(size.id, { kind: "number", min: null, max: null }, () =>
    inject("PATCH", `/api/entities/organizations/${a.id}`, { [size.id]: "lots" }),
  )) as Awaited<ReturnType<typeof inject>>;
  expect(response.statusCode).toBe(409);
  expect((await customOf(a.id)).custom).toEqual({});
});

test("date and time to date and back read the day and hour in the user's zone", async () => {
  const met = await create("organizations", "Met", { kind: "date", time: true });
  const a = await addOrganization("A", { [met.id]: "2026-03-04T23:30:00.000Z" });

  const preview = await inject("POST", `/api/custom-fields/${met.id}/preview`, { time: false, timeZone: "America/New_York" });
  expect(preview.json().lost).toEqual([{ id: a.id, title: "A", value: "18:30" }]);
  expect((await patchAsPreviewed(met.id, { time: false, timeZone: "America/New_York" })).statusCode).toBe(200);
  expect((await customOf(a.id)).custom).toEqual({ [met.id]: "2026-03-04" });

  expect((await patchAsPreviewed(met.id, { time: true, timeZone: "Asia/Tokyo" })).statusCode).toBe(200);
  expect((await customOf(a.id)).custom).toEqual({ [met.id]: "2026-03-03T15:00:00.000Z" });
});

test("the database keeps field names unique per type ignoring case", async () => {
  await create("organizations", "Headcount");
  await create("contacts", "headcount");
  const duplicate = withoutJournal(testApp.database.db, (tx) =>
    tx.insert(customFieldDefinitions).values({ entityType: "organizations", label: "HEADCOUNT", position: 1, kind: "text" }),
  );
  expect(pgErrorCode(await duplicate.catch((error: unknown) => error))).toBe(pgErrors.uniqueViolation);
});

test("creates for one type at once take positions one after another", async () => {
  const [a, b, c] = await Promise.all(["A", "B", "C"].map((label) => create("organizations", label)));
  expect([a.position, b.position, c.position].sort()).toEqual([0, 1, 2]);
});

test("a field created while another of the same name is being saved is refused", async () => {
  const response = await whileHeld(
    testApp.database.db,
    (tx) => tx.insert(customFieldDefinitions).values({ entityType: "organizations", label: "Headcount", position: 0, kind: "text" }),
    () => inject("POST", "/api/custom-fields", { entityType: "organizations", label: "headcount", kind: "text" }),
  );

  expect(response.statusCode).toBe(409);
  expect(response.json().message).toEqual(expect.any(String));
  expect(await testApp.database.db.select().from(customFieldDefinitions)).toHaveLength(1);
});

test("a field made with a new list whose title another save takes meanwhile is refused on the list", async () => {
  try {
    const response = await whileHeld(
      testApp.database.db,
      (tx) => tx.insert(userLists).values({ title: "Modes" }),
      () => inject("POST", "/api/custom-fields", { entityType: "organizations", label: "Mode", kind: "list", list: { new: "modes" } }),
    );

    expect(response.statusCode).toBe(409);
    expect(response.json().errors.list).toEqual(expect.any(String));
    expect(await testApp.database.db.select().from(customFieldDefinitions)).toEqual([]);
  } finally {
    await withoutJournal(testApp.database.db, (tx) => tx.delete(userLists));
  }
});

test("a field create waiting on another create of its type holds nothing yet, so its list can be renamed meanwhile", async () => {
  try {
    const modes = (await inject("POST", "/api/option-lists", { title: "Modes" })).json().data.id as string;
    let renamed: { statusCode: number } | undefined;
    const created = await whileHeld(
      testApp.database.db,
      (tx) => tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext('custom_field_definitions:organizations'))`),
      () => inject("POST", "/api/custom-fields", { entityType: "organizations", label: "Mode", kind: "list", list: modes }),
      async () => {
        renamed = await inject("PATCH", `/api/option-lists/${modes}`, { title: "Mode list" });
      },
    );

    expect(renamed?.statusCode).toBe(200);
    expect(created.statusCode, created.body).toBe(200);
  } finally {
    await withoutJournal(testApp.database.db, async (tx) => {
      await tx.delete(customFieldDefinitions);
      await tx.delete(userLists);
    });
  }
});

test("reordering fields while a record write holds them waits its turn instead of deadlocking", async () => {
  const [first, second] = [await create("organizations", "A"), await create("organizations", "B")].sort((a, b) => (a.id < b.id ? -1 : 1));
  expect((await inject("PATCH", `/api/custom-fields/${first.id}`, { label: "A2" })).statusCode).toBe(200);

  const response = await whileHeld(
    testApp.database.db,
    async (tx) => {
      await tx.execute(sql`SET LOCAL deadlock_timeout = '10s'`);
      await tx.select().from(customFieldDefinitions).where(eq(customFieldDefinitions.id, first.id)).for("share");
    },
    () => inject("PUT", "/api/custom-fields/order", { entityType: "organizations", ids: [second.id, first.id] }),
    (tx) => tx.select().from(customFieldDefinitions).where(eq(customFieldDefinitions.id, second.id)).for("share"),
  );

  expect(response.statusCode, response.body).toBe(200);
});

test("deleting a field while a write holds one of its records waits its turn instead of deadlocking", async () => {
  const motto = await create("organizations", "Motto");
  const a = await addOrganization("A", { [motto.id]: "a" });
  const b = await addOrganization("B", { [motto.id]: "b" });
  const [first, second] = a.id < b.id ? [a, b] : [b, a];
  await withoutJournal(testApp.database.db, (tx) => tx.update(organizations).set({ name: "A2" }).where(eq(organizations.id, first.id)));

  const response = await whileHeld(
    testApp.database.db,
    async (tx) => {
      await tx.execute(sql`SET LOCAL deadlock_timeout = '10s'`);
      await tx.select({ id: organizations.id }).from(organizations).where(eq(organizations.id, first.id)).for("no key update");
    },
    () => inject("DELETE", `/api/custom-fields/${motto.id}`),
    (tx) => tx.select({ id: organizations.id }).from(organizations).where(eq(organizations.id, second.id)).for("no key update"),
  );

  expect(response.statusCode, response.body).toBe(200);
});

test("preview, delete and patch of a field that is not there are not found", async () => {
  const missing = "0190a1b2-0000-7000-8000-000000000001";

  expect((await inject("POST", `/api/custom-fields/${missing}/preview`, { label: "x" })).statusCode).toBe(404);
  expect((await inject("DELETE", `/api/custom-fields/${missing}`)).statusCode).toBe(404);
  expect((await inject("DELETE", "/api/custom-fields/nope")).statusCode).toBe(404);
  expect((await inject("PATCH", `/api/custom-fields/${missing}`, { label: "x" })).statusCode).toBe(404);
});

test("a patch or preview with an unknown time zone, a malformed lost list or bad settings is refused and changes nothing", async () => {
  const field = await create("organizations", "Score", { kind: "number" });

  for (const body of [{ max: 5, timeZone: "Mars/Olympus" }, { max: 5, lost: "all" }, { max: 5, lost: [{ id: 1 }] }, { max: "five" }]) {
    for (const url of [`/api/custom-fields/${field.id}`, `/api/custom-fields/${field.id}/preview`]) {
      const response = await inject(url.endsWith("preview") ? "POST" : "PATCH", url, body);
      expect(response.statusCode, JSON.stringify(body)).toBe(400);
      expect(response.json().errors).toEqual(expect.any(Object));
    }
  }
  expect((await inject("GET", "/api/custom-fields?entityType=organizations")).json()).toMatchObject([{ id: field.id, max: null }]);
});

test("reorder needs a record type and a list of field ids", async () => {
  const field = await create("organizations", "Score");

  for (const body of [{ ids: [field.id] }, { entityType: "nope", ids: [field.id] }, { entityType: "organizations" }, { entityType: "organizations", ids: ["nope"] }]) {
    expect((await inject("PUT", "/api/custom-fields/order", body)).statusCode, JSON.stringify(body)).toBe(400);
  }
});

test("listing fields of an unknown record type is a bad request, like creating one", async () => {
  expect((await inject("GET", "/api/custom-fields?entityType=nope")).statusCode).toBe(400);
});

test("the database refuses a field naming a record type or kind the registry lacks", async () => {
  for (const row of [{ entityType: "moods", kind: "text" }, { entityType: "organizations", kind: "mood" }]) {
    const insert = withoutJournal(testApp.database.db, (tx) => tx.insert(customFieldDefinitions).values({ ...row, label: "Odd", position: 0 }));
    await expect(insert).rejects.toMatchObject({ cause: { code: "23514" } });
  }
});

test("the app refuses a new field named Notes on Contacts or Organizations and a new list titled Colors, and still saves one made before", async () => {
  const notes = copy.terms.notes.title;
  const colors = copy.terms.palette.title;

  for (const entityType of ["contacts", "organizations"]) {
    const refused = await inject("POST", "/api/custom-fields", { entityType, label: notes.toUpperCase(), kind: "text" });
    expect(refused.statusCode).toBe(400);
    expect(refused.json().errors.label).toBe(copy.fields.errors.nameTaken);
  }
  const list = await inject("POST", "/api/option-lists", { title: colors.toLowerCase() });
  expect(list.statusCode).toBe(400);
  expect(list.json().message).toBe(listTitleTaken);

  const [field] = (
    await withoutJournal(testApp.database.db, (tx) =>
      tx.execute(sql`INSERT INTO custom_field_definitions (entity_type, label, position, kind) VALUES ('contacts', ${notes}, 99, 'text') RETURNING id`),
    )
  ).rows;
  const [own] = (await withoutJournal(testApp.database.db, (tx) => tx.execute(sql`INSERT INTO user_lists (title) VALUES (${colors}) RETURNING id`))).rows;
  expect((await inject("PATCH", `/api/custom-fields/${field?.id}`, { showInTable: true })).statusCode).toBe(200);
  expect((await inject("POST", `/api/option-lists/${own?.id}`, { name: "Navy" })).statusCode).toBe(200);
});
