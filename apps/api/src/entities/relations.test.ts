import { randomUUID } from "node:crypto";
import { copy, type EntityRecord } from "@nextrole/shared";
import { eq, sql } from "drizzle-orm";
import pg from "pg";
import { afterAll, beforeAll, beforeEach, expect, test, vi } from "vitest";
import { appParts } from "../app.js";
import { contacts, customFieldDefinitions, notes, organizations } from "../db/schema.js";
import { withoutJournal } from "../journal/journal.js";
import { createRelations } from "./relations.js";
import { createTestApp, optionNamed, type TestApp, whileHeld } from "../test-app.js";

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
    await tx.delete(contacts);
    await tx.delete(notes);
    await tx.delete(customFieldDefinitions);
  });
});

const inject = (method: "GET" | "POST" | "PATCH" | "PUT" | "DELETE", url: string, payload?: object) =>
  testApp.app.inject({ method, url, payload });

async function addField(entityType: string, field: object): Promise<string> {
  const response = await inject("POST", "/api/custom-fields", { entityType, kind: "relation", ...field });
  expect(response.statusCode).toBe(200);
  return response.json().data.id;
}

async function create(slug: string, values: object): Promise<EntityRecord> {
  const response = await inject("POST", `/api/entities/${slug}`, values);
  expect(response.statusCode).toBe(200);
  return response.json().data;
}

const get = async (slug: string, id: string): Promise<EntityRecord> => (await inject("GET", `/api/entities/${slug}/${id}`)).json();

async function stored(table: typeof organizations | typeof contacts, id: string) {
  const [row] = await testApp.database.db.select({ custom: table.custom, updatedAt: table.updatedAt }).from(table).where(eq(table.id, id));
  return row as { custom: Record<string, unknown>; updatedAt: Date };
}

test("a relation stores record ids and reads them back with the titles", async () => {
  const referrer = await addField("organizations", { label: "Referrer", target: "contacts" });
  const people = await addField("organizations", { label: "People", target: "contacts", several: true });
  const ada = await create("contacts", { name: "Ada" });
  const grace = await create("contacts", { name: "Grace" });

  const acme = await create("organizations", { name: "Acme", [referrer]: ada.id, [people]: [grace.id, ada.id] });

  expect(acme.values).toMatchObject({ [referrer]: ada.id, [people]: [grace.id, ada.id] });
  expect(acme.related).toEqual({ [ada.id]: { id: ada.id, title: "Ada", oneLine: "Ada", archived: false }, [grace.id]: { id: grace.id, title: "Grace", oneLine: "Grace", archived: false } });
  expect((await stored(organizations, acme.id)).custom).toEqual({ [referrer]: ada.id, [people]: [grace.id, ada.id] });
  expect(await get("organizations", acme.id)).toEqual(acme);
  expect((await inject("GET", "/api/entities/organizations")).json()).toEqual([acme]);
  const searched = (await inject("GET", "/api/search?types=organizations&q=acme")).json();
  expect(searched[0].record).toEqual(acme);
});

test("a relation can point at Notes, named by their title, and a Note is found by search; deleting the Note takes it off the record", async () => {
  const brief = await addField("organizations", { label: "Brief", target: "notes" });
  const prep = await create("notes", { title: "Prep questions", reminder: { at: "2026-12-03T09:30:00.000Z", timed: true, repeat: "never", days: [], anchor: null } });
  const acme = await create("organizations", { name: "Acme", [brief]: prep.id });

  expect(acme.related).toEqual({ [prep.id]: { id: prep.id, title: "Prep questions", oneLine: "Prep questions", archived: false } });
  const searched = (await inject("GET", "/api/search?types=notes&q=prep")).json();
  expect(searched.map((hit: { record: EntityRecord }) => hit.record.id)).toEqual([prep.id]);

  expect((await inject("DELETE", `/api/entities/notes/${prep.id}`, {})).statusCode).toBe(200);
  expect((await get("organizations", acme.id)).values[brief]).toBeNull();
});

test("a record with no relation values reads as empty and has no related", async () => {
  const referrer = await addField("organizations", { label: "Referrer", target: "contacts" });
  const people = await addField("organizations", { label: "People", target: "contacts", several: true });
  const acme = await create("organizations", { name: "Acme" });
  expect(acme.values).toMatchObject({ [referrer]: null, [people]: [] });
  expect(acme.related).toBeUndefined();
});

test("a relation can point at Organizations from a Contact", async () => {
  const employer = await addField("contacts", { label: "Employer", target: "organizations" });
  const acme = await create("organizations", { name: "Acme" });
  const ada = await create("contacts", { name: "Ada", [employer]: acme.id });
  expect(ada.values[employer]).toBe(acme.id);
  expect(ada.related).toEqual({ [acme.id]: { id: acme.id, title: "Acme", oneLine: "Acme", archived: false } });
});

test("a relation to an Application names it by its Organization, then its Role", async () => {
  const applied = await addField("contacts", { label: "Applied", target: "applications", several: true });
  const acme = await create("organizations", { name: "Acme" });
  const engineer = await create("applications", { organization: acme.id, role: await optionNamed(testApp, "roles", "Engineer") });
  const wishlist = await create("applications", { organization: acme.id });
  const ada = await create("contacts", { name: "Ada", [applied]: [engineer.id, wishlist.id] });
  expect(ada.related).toEqual({
    [engineer.id]: { id: engineer.id, title: "Acme", oneLine: "Acme · Engineer", archived: false },
    [wishlist.id]: { id: wishlist.id, title: "Acme", oneLine: "Acme", archived: false },
  });
});

test("a relation to a record that does not exist, or is of the other type, is refused", async () => {
  const referrer = await addField("organizations", { label: "Referrer", target: "contacts" });
  const people = await addField("organizations", { label: "People", target: "contacts", several: true });
  const acme = await create("organizations", { name: "Acme" });
  const ada = await create("contacts", { name: "Ada" });
  const missing = "0190a1b2-0000-7000-8000-000000000001";

  for (const values of [{ [referrer]: missing }, { [referrer]: acme.id }, { [people]: [ada.id, missing] }, { [people]: [acme.id] }]) {
    expect((await inject("PATCH", `/api/entities/organizations/${acme.id}`, values)).statusCode).toBe(409);
    expect((await inject("POST", "/api/entities/organizations", { name: "Other", ...values })).statusCode).toBe(409);
  }
  expect((await stored(organizations, acme.id)).custom).toEqual({});
  expect((await inject("GET", "/api/entities/organizations")).json()).toHaveLength(1);
});

test("clearing a relation removes its key", async () => {
  const referrer = await addField("organizations", { label: "Referrer", target: "contacts" });
  const people = await addField("organizations", { label: "People", target: "contacts", several: true });
  const ada = await create("contacts", { name: "Ada" });
  const acme = await create("organizations", { name: "Acme", [referrer]: ada.id, [people]: [ada.id] });

  const cleared = await inject("PATCH", `/api/entities/organizations/${acme.id}`, { [referrer]: null, [people]: [] });
  expect(cleared.json().data).toMatchObject({ values: { [referrer]: null, [people]: [] } });
  expect(cleared.json().data.related).toBeUndefined();
  expect((await stored(organizations, acme.id)).custom).toEqual({});
});

test("deleting a target clears single values and strips multiple ones, in one change that undo reverses", async () => {
  const referrer = await addField("organizations", { label: "Referrer", target: "contacts" });
  const people = await addField("organizations", { label: "People", target: "contacts", several: true });
  const ada = await create("contacts", { name: "Ada" });
  const grace = await create("contacts", { name: "Grace" });
  const acme = await create("organizations", { name: "Acme", [referrer]: ada.id, [people]: [grace.id, ada.id] });
  const solo = await create("organizations", { name: "Solo", [people]: [ada.id] });
  const other = await create("organizations", { name: "Other", [referrer]: grace.id });
  const before = await stored(organizations, acme.id);

  const deleted = await inject("DELETE", `/api/entities/contacts/${ada.id}`);
  expect(deleted.statusCode).toBe(200);

  expect(await stored(organizations, acme.id)).toEqual({ custom: { [people]: [grace.id] }, updatedAt: before.updatedAt });
  expect((await stored(organizations, solo.id)).custom).toEqual({});
  expect((await stored(organizations, other.id)).custom).toEqual({ [referrer]: grace.id });
  const read = await get("organizations", acme.id);
  expect(read.values).toMatchObject({ [referrer]: null, [people]: [grace.id] });
  expect(read.related).toEqual({ [grace.id]: { id: grace.id, title: "Grace", oneLine: "Grace", archived: false } });

  const undone = await inject("POST", `/api/changes/${deleted.json().change.id}/undo`);
  expect(undone.statusCode).toBe(200);
  expect(await stored(organizations, acme.id)).toEqual({ custom: { [referrer]: ada.id, [people]: [grace.id, ada.id] }, updatedAt: before.updatedAt });
  expect((await stored(organizations, solo.id)).custom).toEqual({ [people]: [ada.id] });
  expect((await get("contacts", ada.id)).values).toMatchObject({ name: "Ada" });
});

async function storeRaw(id: string, custom: Record<string, unknown>) {
  await withoutJournal(testApp.database.db, (tx) => tx.update(organizations).set({ custom }).where(eq(organizations.id, id)));
}

test("deleting a target strips it from a value whose shape is not the field's", async () => {
  const referrer = await addField("organizations", { label: "Referrer", target: "contacts" });
  const people = await addField("organizations", { label: "People", target: "contacts", several: true });
  const ada = await create("contacts", { name: "Ada" });
  const grace = await create("contacts", { name: "Grace" });
  const acme = await create("organizations", { name: "Acme" });
  await storeRaw(acme.id, { [referrer]: [grace.id, ada.id], [people]: ada.id });
  expect((await get("organizations", acme.id)).values).toMatchObject({ [referrer]: grace.id, [people]: [ada.id] });

  expect((await inject("DELETE", `/api/entities/contacts/${ada.id}`)).statusCode).toBe(200);

  expect((await stored(organizations, acme.id)).custom).toEqual({ [referrer]: [grace.id] });
});

test("deleting an Organization strips it from Contacts' relation values", async () => {
  const employer = await addField("contacts", { label: "Employer", target: "organizations" });
  const acme = await create("organizations", { name: "Acme" });
  const ada = await create("contacts", { name: "Ada", [employer]: acme.id });
  await inject("DELETE", `/api/entities/organizations/${acme.id}`);
  expect((await stored(contacts, ada.id)).custom).toEqual({});
});

test("deleting a record other types' relations do not point at touches nothing", async () => {
  const referrer = await addField("organizations", { label: "Referrer", target: "contacts" });
  const ada = await create("contacts", { name: "Ada" });
  const acme = await create("organizations", { name: "Acme", [referrer]: ada.id });
  const other = await create("organizations", { name: "Other" });
  expect((await inject("DELETE", `/api/entities/organizations/${other.id}`)).statusCode).toBe(200);
  expect((await stored(organizations, acme.id)).custom).toEqual({ [referrer]: ada.id });
});

test("references count the records whose relation values hold the record, not the record itself", async () => {
  const referrer = await addField("organizations", { label: "Referrer", target: "contacts" });
  const people = await addField("organizations", { label: "People", target: "contacts", several: true });
  const ada = await create("contacts", { name: "Ada" });
  await create("organizations", { name: "Acme", [referrer]: ada.id });
  await create("organizations", { name: "Beta", [people]: [ada.id] });
  await create("organizations", { name: "Gamma" });
  const count = async () => (await inject("GET", `/api/entities/contacts/${ada.id}/references`)).json();
  expect(await count()).toEqual({ removedFrom: 2, deleted: [] });
});

test("a value naming a record that is gone reads as empty", async () => {
  const referrer = await addField("organizations", { label: "Referrer", target: "contacts" });
  const people = await addField("organizations", { label: "People", target: "contacts", several: true });
  const ada = await create("contacts", { name: "Ada" });
  const gone = "0190a1b2-0000-7000-8000-000000000001";
  const acme = await create("organizations", { name: "Acme", [referrer]: ada.id, [people]: [ada.id] });
  await withoutJournal(testApp.database.db, (tx) =>
    tx.update(organizations).set({ custom: { [referrer]: gone, [people]: [gone, ada.id] } }).where(eq(organizations.id, acme.id)),
  );
  const read = await get("organizations", acme.id);
  expect(read.values).toMatchObject({ [referrer]: null, [people]: [ada.id] });
  expect(Object.keys(read.related ?? {})).toEqual([ada.id]);
  expect((await inject("GET", "/api/custom-fields/filled?entityType=organizations")).json()).toEqual({ [referrer]: 0, [people]: 1 });
});

test("an undo that would put back a value naming a record deleted since is refused, and says so", async () => {
  const referrer = await addField("organizations", { label: "Referrer", target: "contacts" });
  const ada = await create("contacts", { name: "Ada" });
  const grace = await create("contacts", { name: "Grace" });
  const acme = await create("organizations", { name: "Acme", [referrer]: ada.id });
  const moved = (await inject("PATCH", `/api/entities/organizations/${acme.id}`, { [referrer]: grace.id })).json().change;
  expect((await inject("DELETE", `/api/entities/contacts/${ada.id}`)).statusCode).toBe(200);

  const undo = await inject("POST", `/api/changes/${moved.id}/undo`);

  expect(undo.statusCode).toBe(409);
  expect(undo.json().message).toContain(copy.changes.undo.reasons.pointedAtGone);
  expect((await stored(organizations, acme.id)).custom).toEqual({ [referrer]: grace.id });
});

test("an undo holds the records its relation values name, so a delete waits and then strips the value", async () => {
  const referrer = await addField("organizations", { label: "Referrer", target: "contacts" });
  const ada = await create("contacts", { name: "Ada" });
  const acme = await create("organizations", { name: "Acme", [referrer]: ada.id });
  const cleared = (await inject("PATCH", `/api/entities/organizations/${acme.id}`, { [referrer]: null })).json().change;

  let deleting: Promise<{ statusCode: number }> | undefined;
  const undone = await whileHeld(
    testApp.database.db,
    (tx) => tx.execute(sql`SELECT 1 FROM organizations WHERE id = ${acme.id} FOR UPDATE`),
    () => inject("POST", `/api/changes/${cleared.id}/undo`),
    async () => {
      let settled = false;
      deleting = inject("DELETE", `/api/entities/contacts/${ada.id}`).finally(() => {
        settled = true;
      });
      while (!settled) {
        const result = await testApp.database.db.execute(
          sql`SELECT count(*)::int AS waiting FROM pg_stat_activity WHERE datname = current_database() AND wait_event_type = 'Lock'`,
        );
        if ((result.rows[0] as { waiting: number }).waiting > 1) break;
        await new Promise((resolve) => setTimeout(resolve, 10));
      }
    },
  );

  expect(undone.statusCode).toBe(200);
  expect((await deleting)?.statusCode).toBe(200);
  expect((await stored(organizations, acme.id)).custom).toEqual({});
});

test("a write naming a target that a delete holds is refused once the delete commits", async () => {
  const referrer = await addField("organizations", { label: "Referrer", target: "contacts" });
  const ada = await create("contacts", { name: "Ada" });
  const acme = await create("organizations", { name: "Acme" });

  const response = await whileHeld(
    testApp.database.db,
    (tx) => tx.delete(contacts).where(eq(contacts.id, ada.id)),
    () => inject("PATCH", `/api/entities/organizations/${acme.id}`, { [referrer]: ada.id }),
  );

  expect(response.statusCode).toBe(409);
  expect((await stored(organizations, acme.id)).custom).toEqual({});
});

test("a delete waiting on a write that holds its target strips the value that write stored", async () => {
  const referrer = await addField("organizations", { label: "Referrer", target: "contacts" });
  const people = await addField("organizations", { label: "People", target: "contacts", several: true });
  const ada = await create("contacts", { name: "Ada" });
  const acme = await create("organizations", { name: "Acme" });

  const response = await whileHeld(
    testApp.database.db,
    async (tx) => {
      await tx.execute(sql`SELECT 1 FROM contacts WHERE id = ${ada.id} FOR KEY SHARE`);
      await tx
        .update(organizations)
        .set({ custom: { [referrer]: ada.id, [people]: [ada.id] } })
        .where(eq(organizations.id, acme.id));
    },
    () => inject("DELETE", `/api/entities/contacts/${ada.id}`),
  );

  expect(response.statusCode).toBe(200);
  expect((await stored(organizations, acme.id)).custom).toEqual({});
  expect((await inject("GET", `/api/entities/contacts/${ada.id}`)).statusCode).toBe(404);
});

test("deleting a relation field removes its values and leaves the records", async () => {
  const referrer = await addField("organizations", { label: "Referrer", target: "contacts" });
  const ada = await create("contacts", { name: "Ada" });
  const acme = await create("organizations", { name: "Acme", [referrer]: ada.id });
  await inject("DELETE", `/api/custom-fields/${referrer}`);
  expect((await stored(organizations, acme.id)).custom).toEqual({});
  expect((await get("contacts", ada.id)).values).toMatchObject({ name: "Ada" });
});

test("changing a field into a relation clears its values, shown in the preview, and undo restores them", async () => {
  const note = (await inject("POST", "/api/custom-fields", { entityType: "organizations", label: "Referrer", kind: "text" })).json().data;
  const acme = await create("organizations", { name: "Acme", [note.id]: "Ada" });
  const empty = await create("organizations", { name: "Empty" });
  const patch = { kind: "relation", target: "contacts" };

  const preview = await inject("POST", `/api/custom-fields/${note.id}/preview`, patch);
  expect(preview.json().lost).toEqual([{ id: acme.id, title: "Acme", value: "Ada" }]);
  expect((await inject("PATCH", `/api/custom-fields/${note.id}`, patch)).statusCode).toBe(409);

  const changed = await inject("PATCH", `/api/custom-fields/${note.id}`, { ...patch, lost: preview.json().lost });
  expect(changed.statusCode).toBe(200);
  expect(changed.json().data).toMatchObject({ kind: "relation", target: "contacts", several: false });
  expect((await stored(organizations, acme.id)).custom).toEqual({});
  expect((await get("organizations", empty.id)).values[note.id]).toBeNull();

  await inject("POST", `/api/changes/${changed.json().change.id}/undo`);
  expect((await stored(organizations, acme.id)).custom).toEqual({ [note.id]: "Ada" });
});

test("changing a relation to text carries the titles over", async () => {
  const referrer = await addField("organizations", { label: "People", target: "contacts", several: true });
  const ada = await create("contacts", { name: "Ada" });
  const grace = await create("contacts", { name: "Grace" });
  const acme = await create("organizations", { name: "Acme", [referrer]: [grace.id, ada.id] });

  const preview = await inject("POST", `/api/custom-fields/${referrer}/preview`, { kind: "text" });
  expect(preview.json().lost).toEqual([]);
  expect((await inject("PATCH", `/api/custom-fields/${referrer}`, { kind: "text" })).statusCode).toBe(200);
  expect((await stored(organizations, acme.id)).custom).toEqual({ [referrer]: "Grace, Ada" });
});

test("changing a relation to Applications to text carries each one-line name over, so two at one Organization tell apart", async () => {
  const applied = await addField("contacts", { label: "Applied", target: "applications", several: true });
  const acme = await create("organizations", { name: "Acme" });
  const engineer = await create("applications", { organization: acme.id, role: await optionNamed(testApp, "roles", "Engineer") });
  const wishlist = await create("applications", { organization: acme.id });
  const ada = await create("contacts", { name: "Ada", [applied]: [engineer.id, wishlist.id] });

  expect((await inject("PATCH", `/api/custom-fields/${applied}`, { kind: "text" })).statusCode).toBe(200);
  expect((await stored(contacts, ada.id)).custom).toEqual({ [applied]: "Acme · Engineer, Acme" });
});

test("a relation to another type clears, and Allow multiple off keeps the first record with the rest in the preview", async () => {
  const people = await addField("organizations", { label: "People", target: "contacts", several: true });
  const ada = await create("contacts", { name: "Ada" });
  const grace = await create("contacts", { name: "Grace" });
  const acme = await create("organizations", { name: "Acme", [people]: [grace.id, ada.id] });
  const asPreviewed = async (patch: object) => {
    const preview = await inject("POST", `/api/custom-fields/${people}/preview`, patch);
    return { lost: preview.json().lost, response: await inject("PATCH", `/api/custom-fields/${people}`, { ...patch, lost: preview.json().lost }) };
  };

  const single = await asPreviewed({ several: false });
  expect(single.lost).toEqual([{ id: acme.id, title: "Acme", value: "Ada" }]);
  expect((await stored(organizations, acme.id)).custom).toEqual({ [people]: grace.id });

  const elsewhere = await asPreviewed({ target: "organizations" });
  expect(elsewhere.lost).toEqual([{ id: acme.id, title: "Acme", value: "Grace" }]);
  expect(elsewhere.response.statusCode).toBe(200);
  expect((await stored(organizations, acme.id)).custom).toEqual({});
});

test("naming more records than one statement takes parameters for is one read, in title order", async () => {
  const grace = await create("contacts", { name: "Grace" });
  const ada = await create("contacts", { name: "Ada" });
  const { related } = createRelations(appParts.entities);
  const read = async (ids: string[]) => {
    const spy = vi.spyOn(pg.Client.prototype, "query");
    try {
      return { named: [...(await related(testApp.database.db, "contacts", ids)).keys()], statements: spy.mock.calls.length };
    } finally {
      spy.mockRestore();
    }
  };

  const few = await read([grace.id, ada.id]);
  const many = await read([grace.id, ...Array.from({ length: 70_000 }, () => randomUUID()), ada.id]);

  expect(few.named).toEqual([ada.id, grace.id]);
  expect(many).toEqual(few);
});
