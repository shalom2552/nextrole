import { copy, type EntityRecord } from "@nextrole/shared";
import { sql } from "drizzle-orm";
import pg from "pg";
import { afterAll, beforeAll, beforeEach, expect, test, vi } from "vitest";
import { contacts, customFieldDefinitions, interactions, mentions, organizations } from "../db/schema.js";
import { withoutJournal } from "../journal/journal.js";
import { createTestApp, type TestApp, whileHeld } from "../test-app.js";

let testApp: TestApp;
let clock: Date;

const start = new Date("2026-11-20T14:30:00.000Z");
const linkRequired = copy.records.interactions.linkRequired;
const named = copy.records.interactions.name;

beforeAll(async () => {
  testApp = await createTestApp({ now: () => clock });
});

afterAll(async () => {
  await testApp.close();
});

beforeEach(async () => {
  clock = start;
  await withoutJournal(testApp.database.db, async (tx) => {
    await tx.delete(interactions);
    await tx.delete(organizations);
    await tx.delete(contacts);
    await tx.delete(mentions);
    await tx.delete(customFieldDefinitions);
  });
});

function request(method: "GET" | "POST" | "PATCH" | "DELETE", url: string, payload?: object) {
  return testApp.app.inject({ method, url, payload });
}

async function create(slug: string, values: object): Promise<EntityRecord> {
  const response = await request("POST", `/api/entities/${slug}`, values);
  expect(response.statusCode, response.body).toBe(200);
  return response.json().data;
}

const contact = async (name: string) => (await create("contacts", { name })).id;
const organization = async (name: string) => (await create("organizations", { name })).id;
const interaction = (values: object) => create("interactions", values);
const get = (id: string) => request("GET", `/api/entities/interactions/${id}`);
const undo = (id: string) => request("POST", `/api/changes/${id}/undo`);
const mentioning = (doc: { id: string; label: string }) => ({
  type: "doc",
  content: [{ type: "paragraph", content: [{ type: "mention", attrs: { type: "contacts", ...doc } }] }],
});

test("a create with one Contact fills the date, Type and Direction, and is named from them", async () => {
  const lena = await contact("Lena Hartmann");

  const response = await request("POST", "/api/entities/interactions", { contacts: [lena] });

  expect(response.statusCode, response.body).toBe(200);
  const { data, change } = response.json();
  expect(change.label).toBe(copy.changes.added(copy.terms.interaction, named("message", "outgoing", ["Lena Hartmann"])));
  expect(data.values).toMatchObject({
    title: named("message", "outgoing", ["Lena Hartmann"]),
    occurredAt: start.toISOString(),
    kind: "message",
    direction: "outgoing",
    medium: null,
    contacts: [lena],
    applications: [],
    organizations: [],
  });
  expect(data.related).toEqual({ [lena]: { id: lena, title: "Lena Hartmann", oneLine: "Lena Hartmann" } });
  expect((await get(data.id)).json()).toEqual(data);
});

test("a create needs a link to a record that exists", async () => {
  const none = await request("POST", "/api/entities/interactions", { kind: "call" });
  expect(none.statusCode).toBe(400);
  expect(none.json().errors).toEqual({ contacts: linkRequired });

  const gone = await request("POST", "/api/entities/interactions", { contacts: ["0190a1b2-0000-7000-8000-000000000001"] });
  expect(gone.statusCode).toBe(409);
  expect(gone.json().message).toBe(copy.server.records.relationGoneError);
});

test("an Interaction is named by its Contacts first, then its Applications, then its Organizations", async () => {
  const acme = await organization("Acme");
  const application = await create("applications", { organization: acme });
  const [zoe, amy, ben] = [await contact("Zoe Park"), await contact("Amy Chen"), await contact("Ben Ode")];

  const three = await interaction({ kind: "call", contacts: [zoe, amy, ben], organizations: [acme] });
  const applied = await interaction({ kind: "meeting", applications: [application.id], organizations: [acme] });
  const replied = await interaction({ direction: "incoming", organizations: [acme] });

  expect(three.values.title).toBe(named("call", "outgoing", ["Amy Chen", "Ben Ode", "Zoe Park"]));
  expect(three.values.contacts).toEqual([amy, ben, zoe]);
  expect(applied.values.title).toBe(named("meeting", "outgoing", ["Acme"]));
  expect(replied.values.title).toBe(named("message", "incoming", ["Acme"]));
});

test("the list holds the made names, newest first", async () => {
  const lena = await contact("Lena Hartmann");
  const older = await interaction({ contacts: [lena], occurredAt: "2026-11-01T09:00:00.000Z" });
  const newer = await interaction({ kind: "call", contacts: [lena], occurredAt: "2026-11-10T09:00:00.000Z" });

  const listed: EntityRecord[] = (await request("GET", "/api/entities/interactions")).json();

  expect(listed.map((record) => record.id)).toEqual([newer.id, older.id]);
  expect(listed.map((record) => record.values.title)).toEqual([named("call", "outgoing", ["Lena Hartmann"]), named("message", "outgoing", ["Lena Hartmann"])]);
});

test("Last Contact leaves out Interactions planned after the app's clock, the same clock a create stamps", async () => {
  const lena = await contact("Lena Hartmann");
  const logged = await interaction({ contacts: [lena] });
  await interaction({ contacts: [lena], occurredAt: new Date(start.getTime() + 60 * 60 * 1000).toISOString() });
  const lastContact = async () => (await request("GET", `/api/entities/contacts/${lena}`)).json().values.lastContact;

  expect(await lastContact()).toBe(logged.values.occurredAt);

  clock = new Date(start.getTime() + 2 * 60 * 60 * 1000);
  expect(await lastContact()).toBe(new Date(start.getTime() + 60 * 60 * 1000).toISOString());
});

test("editing the links or the Type is a change of that field, not a rename, and undo takes it back in one step", async () => {
  const [lena, amit] = [await contact("Lena Hartmann"), await contact("Amit Levi")];
  const record = await interaction({ contacts: [lena] });

  const moved = await request("PATCH", `/api/entities/interactions/${record.id}`, { contacts: [amit] });
  expect(moved.statusCode, moved.body).toBe(200);
  expect(moved.json().change.label).toBe(copy.changes.changed(copy.terms.contact.title.many, named("message", "outgoing", ["Amit Levi"])));
  expect(moved.json().data.values).toMatchObject({ title: named("message", "outgoing", ["Amit Levi"]), contacts: [amit] });
  expect(moved.json().data.related).toEqual({ [amit]: { id: amit, title: "Amit Levi", oneLine: "Amit Levi" } });

  const called = await request("PATCH", `/api/entities/interactions/${record.id}`, { kind: "call" });
  expect(called.json().change.label).toBe(copy.changes.changed(copy.records.interactions.kind, named("call", "outgoing", ["Amit Levi"])));

  expect((await undo(called.json().change.id)).statusCode).toBe(200);
  expect((await undo(moved.json().change.id)).statusCode).toBe(200);
  expect((await get(record.id)).json()).toEqual(record);
});

test("an edit that leaves no link is refused at the emptied fields and writes nothing", async () => {
  const lena = await contact("Lena Hartmann");
  const acme = await organization("Acme");
  const record = await interaction({ contacts: [lena], organizations: [acme] });

  const one = await request("PATCH", `/api/entities/interactions/${record.id}`, { organizations: [] });
  expect(one.statusCode, one.body).toBe(200);

  const last = await request("PATCH", `/api/entities/interactions/${record.id}`, { contacts: [], kind: "call" });
  expect(last.statusCode).toBe(400);
  expect(last.json().errors).toEqual({ contacts: linkRequired });

  const bulk = await request("PATCH", "/api/entities/interactions", { ids: [record.id], values: { contacts: [], applications: [] } });
  expect(bulk.statusCode).toBe(400);
  expect(bulk.json().errors).toEqual({ contacts: linkRequired, applications: linkRequired });

  expect((await get(record.id)).json()).toEqual(one.json().data);
});

test("undo of a create takes the Interaction and its links back in one step", async () => {
  const lena = await contact("Lena Hartmann");
  const response = await request("POST", "/api/entities/interactions", { contacts: [lena] });

  expect((await undo(response.json().change.id)).statusCode).toBe(200);

  expect((await get(response.json().data.id)).statusCode).toBe(404);
  expect((await testApp.database.db.execute(sql`SELECT 1 FROM interactions_contacts_links`)).rows).toEqual([]);
});

test("deleting a Contact deletes the Interactions only it was linked to, and one undo brings all back", async () => {
  const [lena, amit] = [await contact("Lena Hartmann"), await contact("Amit Levi")];
  const alone = await interaction({ contacts: [lena], notes: mentioning({ id: amit, label: "Amit Levi" }) });
  const shared = await interaction({ kind: "call", contacts: [lena, amit] });
  const mentionsOfAmit = async () => (await request("GET", `/api/mentions?to=${amit}`)).json().map((found: { title: string }) => found.title);
  expect(await mentionsOfAmit()).toEqual([named("message", "outgoing", ["Lena Hartmann"])]);

  const references = await request("GET", `/api/entities/contacts/${lena}/references`);
  expect(references.json()).toEqual({ removedFrom: 1, deleted: [{ type: "interactions", count: 1 }] });

  const deleted = await request("DELETE", `/api/entities/contacts/${lena}`);
  expect(deleted.statusCode, deleted.body).toBe(200);
  expect((await get(alone.id)).statusCode).toBe(404);
  expect((await get(shared.id)).json().values).toMatchObject({ title: named("call", "outgoing", ["Amit Levi"]), contacts: [amit] });
  expect(await mentionsOfAmit()).toEqual([]);

  expect((await undo(deleted.json().change.id)).statusCode).toBe(200);
  expect((await get(alone.id)).json()).toEqual(alone);
  expect((await get(shared.id)).json()).toEqual(shared);
  expect(await mentionsOfAmit()).toEqual([named("message", "outgoing", ["Lena Hartmann"])]);
});

test("deleting an Organization deletes an Interaction linked only to it and its Applications, and one undo brings all back", async () => {
  const acme = await organization("Acme");
  const application = await create("applications", { organization: acme });
  const dana = await contact("Dana Wu");
  const gone = await interaction({ kind: "meeting", organizations: [acme], applications: [application.id] });
  const kept = await interaction({ applications: [application.id], contacts: [dana] });

  const references = await request("GET", `/api/entities/organizations/${acme}/references`);
  expect(references.json()).toEqual({
    removedFrom: 0,
    deleted: [
      { type: "applications", count: 1 },
      { type: "interactions", count: 1 },
    ],
  });

  const deleted = await request("DELETE", `/api/entities/organizations/${acme}`);
  expect(deleted.statusCode, deleted.body).toBe(200);
  expect((await get(gone.id)).statusCode).toBe(404);
  expect((await get(kept.id)).json().values).toMatchObject({ contacts: [dana], applications: [] });

  expect((await undo(deleted.json().change.id)).statusCode).toBe(200);
  expect((await get(gone.id)).json()).toEqual(gone);
  expect((await get(kept.id)).json()).toEqual(kept);
});

test("a bulk delete of two Contacts sharing an Interaction deletes it once", async () => {
  const [lena, amit] = [await contact("Lena Hartmann"), await contact("Amit Levi")];
  const record = await interaction({ contacts: [lena, amit] });

  const references = await request("POST", "/api/entities/contacts/references", { ids: [lena, amit] });
  expect(references.json()).toEqual({ removedFrom: 0, deleted: [{ type: "interactions", count: 1 }] });

  const deleted = await request("POST", "/api/entities/contacts/delete", { ids: [lena, amit] });
  expect(deleted.statusCode, deleted.body).toBe(200);
  expect((await get(record.id)).statusCode).toBe(404);

  expect((await request("POST", "/api/changes/undo-latest", {})).statusCode).toBe(200);
  expect((await get(record.id)).json()).toEqual(record);
});

test("an Interaction's own links do not count in its references", async () => {
  const record = await interaction({ contacts: [await contact("Lena Hartmann")] });

  expect((await request("GET", `/api/entities/interactions/${record.id}/references`)).json()).toEqual({ removedFrom: 0, deleted: [] });
});

test("a Contact delete waits for a write holding its only Interaction, and keeps it when that write links it elsewhere", async () => {
  const [lena, amit] = [await contact("Lena Hartmann"), await contact("Amit Levi")];
  const record = await interaction({ contacts: [lena] });

  const response = await whileHeld(
    testApp.database.db,
    async (tx) => {
      await tx.execute(sql`SET LOCAL deadlock_timeout = '10s'`);
      await tx.execute(sql`SELECT id FROM contacts WHERE id = ${amit} FOR KEY SHARE`);
      await tx.execute(sql`SELECT id FROM interactions WHERE id = ${record.id} FOR NO KEY UPDATE`);
    },
    () => request("DELETE", `/api/entities/contacts/${lena}`),
    async (tx) => {
      await tx.execute(sql`INSERT INTO interactions_contacts_links (record_id, target_id) VALUES (${record.id}, ${amit})`);
      await tx.execute(sql`UPDATE interactions SET updated_at = now() WHERE id = ${record.id}`);
    },
  );

  expect(response.statusCode, response.body).toBe(200);
  expect((await get(record.id)).json().values.contacts).toEqual([amit]);
});

test("a Contact delete waits for a write holding its Interaction, and deletes it when that write drops its other link", async () => {
  const lena = await contact("Lena Hartmann");
  const acme = await organization("Acme");
  const record = await interaction({ contacts: [lena], organizations: [acme] });

  const response = await whileHeld(
    testApp.database.db,
    async (tx) => {
      await tx.execute(sql`SET LOCAL deadlock_timeout = '10s'`);
      await tx.execute(sql`SELECT id FROM interactions WHERE id = ${record.id} FOR NO KEY UPDATE`);
    },
    () => request("DELETE", `/api/entities/contacts/${lena}`),
    (tx) => tx.execute(sql`DELETE FROM interactions_organizations_links WHERE record_id = ${record.id}`),
  );

  expect(response.statusCode, response.body).toBe(200);
  expect((await get(record.id)).statusCode).toBe(404);
});

test("an edit linking a Contact that a delete holds is refused, not a server error", async () => {
  const [lena, amit] = [await contact("Lena Hartmann"), await contact("Amit Levi")];
  const record = await interaction({ contacts: [amit] });

  const response = await whileHeld(
    testApp.database.db,
    async (tx) => {
      await tx.execute(sql`SET LOCAL deadlock_timeout = '10s'`);
      await tx.execute(sql`SELECT id FROM contacts WHERE id = ${lena} FOR UPDATE`);
    },
    () => request("PATCH", `/api/entities/interactions/${record.id}`, { contacts: [amit, lena] }),
    (tx) => tx.execute(sql`DELETE FROM contacts WHERE id = ${lena}`),
  );

  expect(response.statusCode, response.body).toBe(409);
  expect((await get(record.id)).json()).toEqual(record);
});

async function heldByOrganizationDelete(acme: string, application: string, racing: () => ReturnType<typeof request>) {
  return whileHeld(
    testApp.database.db,
    async (tx) => {
      await tx.execute(sql`SET LOCAL deadlock_timeout = '10s'`);
      await tx.execute(sql`SELECT id FROM organizations WHERE id = ${acme} FOR UPDATE`);
    },
    racing,
    async (tx) => {
      await tx.execute(sql`SELECT id FROM applications WHERE id = ${application} FOR UPDATE`);
      await tx.execute(sql`DELETE FROM organizations WHERE id = ${acme}`);
    },
  );
}

test("a create linking an Application and its Organization waits for that Organization's delete and is refused, not busy", async () => {
  const acme = await organization("Acme");
  const application = await create("applications", { organization: acme });

  const response = await heldByOrganizationDelete(acme, application.id, () =>
    request("POST", "/api/entities/interactions", { applications: [application.id], organizations: [acme] }),
  );

  expect(response.statusCode, response.body).toBe(409);
});

test("an edit linking an Application and its Organization waits for that Organization's delete and is refused, not busy", async () => {
  const acme = await organization("Acme");
  const application = await create("applications", { organization: acme });
  const record = await interaction({ contacts: [await contact("Lena Hartmann")] });

  const response = await heldByOrganizationDelete(acme, application.id, () =>
    request("PATCH", `/api/entities/interactions/${record.id}`, { applications: [application.id], organizations: [acme] }),
  );

  expect(response.statusCode, response.body).toBe(409);
  expect((await get(record.id)).json()).toEqual(record);
});

test("a redo of an Interaction linking an Application and its Organization waits for that Organization's delete and is refused, not busy", async () => {
  const acme = await organization("Acme");
  const application = await create("applications", { organization: acme });
  const created = await request("POST", "/api/entities/interactions", { applications: [application.id], organizations: [acme] });
  expect((await undo(created.json().change.id)).statusCode).toBe(200);

  const response = await heldByOrganizationDelete(acme, application.id, () => request("POST", "/api/changes/redo-latest", {}));

  expect(response.statusCode, response.body).toBe(409);
});

test("the database refuses a Type or Direction outside its fixed list", async () => {
  const insert = (kind: string, direction: string) =>
    withoutJournal(testApp.database.db, (tx) => tx.execute(sql`INSERT INTO interactions (occurred_at, kind, direction) VALUES (now(), ${kind}, ${direction})`));

  await expect(insert("letter", "outgoing")).rejects.toMatchObject({ cause: { constraint: "interactions_kind_known" } });
  await expect(insert("call", "sideways")).rejects.toMatchObject({ cause: { constraint: "interactions_direction_known" } });
});

async function statements(run: () => Promise<unknown>): Promise<number> {
  const spy = vi.spyOn(pg.Client.prototype, "query");
  try {
    await run();
    return spy.mock.calls.length;
  } finally {
    spy.mockRestore();
  }
}

test("listing Interactions and deleting a Contact take the same statements for one record as for several", async () => {
  const lena = await contact("Lena Hartmann");
  const acme = await organization("Acme");
  await interaction({ contacts: [lena], organizations: [acme] });
  const list = () => request("GET", "/api/entities/interactions");
  const deleteLena = () => request("DELETE", `/api/entities/contacts/${lena}`);
  const one = { list: await statements(list), delete: await statements(deleteLena) };
  expect(Math.min(one.list, one.delete)).toBeGreaterThan(0);

  expect((await request("POST", "/api/changes/undo-latest", {})).statusCode).toBe(200);
  for (const kind of ["call", "meeting", "message"]) await interaction({ kind, contacts: [lena] });
  await interaction({ contacts: [lena, await contact("Amit Levi")], organizations: [acme] });

  expect({ list: await statements(list), delete: await statements(deleteLena) }).toEqual(one);
});
