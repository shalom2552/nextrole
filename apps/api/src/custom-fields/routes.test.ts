import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import { pgErrorCode, pgErrors } from "../db/errors.js";
import { customFieldDefinitions, locations, organizations } from "../db/schema.js";
import { withoutJournal } from "../journal/journal.js";
import { createTestApp, type TestApp } from "../test-app.js";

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

// Previews a patch and sends it with the losses the preview showed, as the web does.
async function patchAsPreviewed(id: string, patch: object) {
  const preview = await inject("POST", `/api/custom-fields/${id}/preview`, patch);
  expect(preview.statusCode).toBe(200);
  return inject("PATCH", `/api/custom-fields/${id}`, { ...patch, lost: preview.json().lost });
}

// Runs `racing` while another transaction holds the field's row with `kind` changed but not yet committed, and lets
// that transaction commit only once `racing` waits on its lock.
async function whileKindChanges(fieldId: string, settings: { kind: string } & Record<string, unknown>, racing: () => Promise<unknown>) {
  let pending: Promise<unknown> | undefined;
  await withoutJournal(testApp.database.db, async (tx) => {
    const { kind, ...rest } = settings;
    await tx.update(customFieldDefinitions).set({ kind, settings: rest }).where(eq(customFieldDefinitions.id, fieldId));
    pending = racing();
    for (let tries = 0; ; tries++) {
      const result = await testApp.database.db.execute(
        sql`SELECT count(*)::int AS waiting FROM pg_stat_activity WHERE datname = current_database() AND wait_event_type = 'Lock'`,
      );
      if ((result.rows[0] as { waiting: number }).waiting > 0) break;
      if (tries > 200) throw new Error("the racing request never waited on the lock");
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
  });
  return pending;
}

async function customOf(id: string) {
  const [row] = await testApp.database.db.select().from(organizations).where(eq(organizations.id, id));
  return row as unknown as { custom: Record<string, unknown>; updatedAt: Date };
}

test("create puts a field last in its type and returns it with a zero filled count", async () => {
  const first = await create("organizations", "Headcount");
  const second = await create("organizations", "Stage", { kind: "number", min: 1 });
  const other = await create("contacts", "Nickname");
  expect([first.position, second.position, other.position]).toEqual([0, 1, 0]);
  expect(second).toMatchObject({ entityType: "organizations", kind: "number", min: 1, max: null, showInTable: false, filled: 0 });
});

test("create is refused with errors by key", async () => {
  const response = await inject("POST", "/api/custom-fields", { entityType: "organizations", label: "", kind: "text" });
  expect(response.statusCode).toBe(400);
  expect(response.json().errors.label).toBeTruthy();
  expect((await inject("POST", "/api/custom-fields", { entityType: "nope", label: "A", kind: "text" })).statusCode).toBe(400);
});

test("GET lists all fields or one type's, with filled counts", async () => {
  const size = await create("organizations", "Headcount");
  await create("contacts", "Nickname");
  await addOrganization("A", { [size.id]: "big" });
  await addOrganization("B", { [size.id]: "" });
  await addOrganization("C", {});
  const all = (await inject("GET", "/api/custom-fields")).json();
  expect(all).toHaveLength(2);
  const mine = (await inject("GET", "/api/custom-fields?entityType=organizations")).json();
  expect(mine).toMatchObject([{ id: size.id, filled: 1 }]);
  expect((await inject("GET", "/api/custom-fields?entityType=nope")).statusCode).toBe(404);
});

test("a checkbox counts as filled only when checked", async () => {
  const remote = await create("organizations", "Remote", { kind: "checkbox" });
  await addOrganization("A", { [remote.id]: true });
  await addOrganization("B", { [remote.id]: false });
  const [field] = (await inject("GET", "/api/custom-fields?entityType=organizations")).json();
  expect(field).toMatchObject({ id: remote.id, filled: 1 });
});

test("patch changes label, settings and showInTable", async () => {
  const field = await create("organizations", "Score", { kind: "number" });
  const patched = await inject("PATCH", `/api/custom-fields/${field.id}`, { label: "Rating", max: 5, showInTable: true });
  expect(patched.statusCode).toBe(200);
  expect(patched.json().data).toMatchObject({ label: "Rating", max: 5, showInTable: true, kind: "number" });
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
  expect(patched.json().data).toMatchObject({ kind: "number", min: 0, max: null, filled: 1 });
  expect(await customOf(one.id)).toMatchObject({ custom: { [size.id]: 12, [keep.id]: "x" }, updatedAt: one.updatedAt });
  expect(await customOf(two.id)).toMatchObject({ custom: {}, updatedAt: two.updatedAt });

  const undo = await inject("POST", `/api/changes/${patched.json().change.id}/undo`);
  expect(undo.statusCode).toBe(200);
  expect((await customOf(one.id)).custom).toEqual({ [size.id]: "12", [keep.id]: "x" });
  expect((await customOf(two.id)).custom).toEqual({ [size.id]: "lots" });
  expect((await inject("GET", "/api/custom-fields")).json()[0]).toMatchObject({ kind: "text" });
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
  expect(stale.json().message).toContain("clear 2 values");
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
