import type { ClearedFollowUp, EntityRecord, FollowUp } from "@nextrole/shared";
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import { contacts, interactions, organizations } from "../db/schema.js";
import { withoutJournal } from "../journal/journal.js";
import { countStatements, createTestApp, type TestApp, whileHeld } from "../test-app.js";

let testApp: TestApp;
let clock: Date;

const start = new Date("2026-11-23T12:00:00.000Z");
const iso = (day: number, hour = 12) => new Date(Date.UTC(2026, 10, day, hour)).toISOString();
const due: FollowUp = { at: iso(23, 5), timed: false, note: "Ask about the take-home" };
const later: FollowUp = { at: iso(26, 15), timed: true, note: null };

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

const contact = async (name: string, followUp: FollowUp | null = null) => (await create("contacts", { name, followUp })).id;

async function application(followUp: FollowUp | null = null) {
  const acme = await create("organizations", { name: "Acme" });
  return (await create("applications", { organization: acme.id, followUp })).id;
}

async function log(links: object) {
  const response = await request("POST", "/api/entities/interactions", links);
  expect(response.statusCode, response.body).toBe(200);
  return response.json() as { data: EntityRecord; change: { id: string }; clearedFollowUps: ClearedFollowUp[] };
}

const followUpOf = async (slug: string, id: string) => (await request("GET", `/api/entities/${slug}/${id}`)).json().values.followUp;

test("logging an Interaction clears the Follow-Up of every record it is with, and the answer names each with its old value", async () => {
  const [lena, amit, noa] = [await contact("Lena Hartmann", due), await contact("Amit Levi"), await contact("Noa Peretz", later)];
  const backend = await application(later);

  const logged = await log({ contacts: [lena, amit], applications: [backend] });

  expect(logged.clearedFollowUps).toEqual([
    { type: "contacts", id: lena, followUp: due },
    { type: "applications", id: backend, followUp: later },
  ]);
  expect(await followUpOf("contacts", lena)).toBeNull();
  expect(await followUpOf("applications", backend)).toBeNull();
  expect(await followUpOf("contacts", noa)).toEqual(later);
});

test("a log that clears nothing answers an empty list", async () => {
  const acme = await create("organizations", { name: "Acme" });
  expect((await log({ contacts: [await contact("Lena Hartmann")] })).clearedFollowUps).toEqual([]);
  expect((await log({ organizations: [acme.id] })).clearedFollowUps).toEqual([]);
});

test("a planned Interaction clears nothing", async () => {
  const lena = await contact("Lena Hartmann", later);

  expect((await log({ contacts: [lena], occurredAt: iso(25) })).clearedFollowUps).toEqual([]);
  expect(await followUpOf("contacts", lena)).toEqual(later);
});

test("a log stamped up to a minute ahead, by a browser clock that runs fast, clears as one made now", async () => {
  const lena = await contact("Lena Hartmann", later);
  const amit = await contact("Amit Levi", later);

  expect((await log({ contacts: [lena], occurredAt: new Date(start.getTime() + 30_000).toISOString() })).clearedFollowUps).toEqual([{ type: "contacts", id: lena, followUp: later }]);
  expect((await log({ contacts: [amit], occurredAt: new Date(start.getTime() + 61_000).toISOString() })).clearedFollowUps).toEqual([]);
});

test("editing an Interaction never clears a Follow-Up, not when it moves into the past nor when it gains a record", async () => {
  const lena = await contact("Lena Hartmann", later);
  const amit = await contact("Amit Levi", due);
  const planned = await log({ contacts: [lena], occurredAt: iso(25) });

  const moved = await request("PATCH", `/api/entities/interactions/${planned.data.id}`, { occurredAt: iso(22), contacts: [lena, amit] });

  expect(moved.statusCode, moved.body).toBe(200);
  expect(moved.json().clearedFollowUps).toBeUndefined();
  expect(await followUpOf("contacts", lena)).toEqual(later);
  expect(await followUpOf("contacts", amit)).toEqual(due);
});

test("deleting the Interaction that cleared a Follow-Up does not put it back", async () => {
  const lena = await contact("Lena Hartmann", due);
  const logged = await log({ contacts: [lena] });

  expect((await request("DELETE", `/api/entities/interactions/${logged.data.id}`, {})).statusCode).toBe(200);
  expect(await followUpOf("contacts", lena)).toBeNull();
});

test("a backdated Interaction clears only the records with nothing logged after it", async () => {
  const lena = await contact("Lena Hartmann");
  const backend = await application(later);
  await log({ contacts: [lena], occurredAt: iso(20) });
  await log({ contacts: [lena], occurredAt: iso(30) });
  expect((await request("PATCH", `/api/entities/contacts/${lena}`, { followUp: due })).statusCode).toBe(200);

  const backdated = await log({ contacts: [lena], applications: [backend], occurredAt: iso(18) });

  expect(backdated.clearedFollowUps).toEqual([{ type: "applications", id: backend, followUp: later }]);
  expect(await followUpOf("contacts", lena)).toEqual(due);

  expect((await log({ contacts: [lena], occurredAt: iso(20) })).clearedFollowUps).toEqual([{ type: "contacts", id: lena, followUp: due }]);
});

test("one undo of the log removes it and puts the Follow-Ups back, and redo clears them again", async () => {
  const lena = await contact("Lena Hartmann", due);
  const backend = await application(later);
  const logged = await log({ contacts: [lena], applications: [backend] });

  expect((await request("POST", `/api/changes/${logged.change.id}/undo`, {})).statusCode).toBe(200);
  expect((await request("GET", `/api/entities/interactions/${logged.data.id}`)).statusCode).toBe(404);
  expect(await followUpOf("contacts", lena)).toEqual(due);
  expect(await followUpOf("applications", backend)).toEqual(later);

  expect((await request("POST", "/api/changes/redo-latest", {})).statusCode).toBe(200);
  expect(await followUpOf("contacts", lena)).toBeNull();
  expect(await followUpOf("applications", backend)).toBeNull();
});

test("a log that has taken its Contact waits out that Contact's delete without a deadlock, then the delete goes", async () => {
  const lena = await contact("Lena Hartmann", due);
  const backend = await application(later);
  const racing: { delete?: ReturnType<typeof request> } = {};

  const logged = await whileHeld(
    testApp.database.db,
    async (tx) => {
      await tx.execute(sql`SET LOCAL deadlock_timeout = '10s'`);
      await tx.execute(sql`SELECT id FROM applications WHERE id = ${backend} FOR UPDATE`);
    },
    () => request("POST", "/api/entities/interactions", { contacts: [lena], applications: [backend] }),
    async () => {
      racing.delete = request("DELETE", `/api/entities/contacts/${lena}`);
      for (let tries = 0; ; tries++) {
        const result = await testApp.database.db.execute(sql`SELECT count(*)::int AS waiting FROM pg_stat_activity WHERE datname = current_database() AND wait_event_type = 'Lock'`);
        if ((result.rows[0] as { waiting: number }).waiting > 1) break;
        if (tries > 200) throw new Error("the delete never waited on the log");
        await new Promise((resolve) => setTimeout(resolve, 10));
      }
    },
  );

  expect(logged.statusCode, logged.body).toBe(200);
  expect(logged.json().clearedFollowUps.map((cleared: ClearedFollowUp) => cleared.id)).toEqual([lena, backend]);
  const deleted = await racing.delete;
  expect(deleted?.statusCode, deleted?.body).toBe(200);
  expect((await request("GET", `/api/entities/contacts/${lena}`)).statusCode).toBe(404);
  expect((await request("GET", `/api/entities/interactions/${logged.json().data.id}`)).json().values.applications).toEqual([backend]);
});

test("a log linking a Contact that a delete holds is refused, not a server error, and clears nothing", async () => {
  const lena = await contact("Lena Hartmann", due);
  const backend = await application(later);

  const response = await whileHeld(
    testApp.database.db,
    async (tx) => {
      await tx.execute(sql`SET LOCAL deadlock_timeout = '10s'`);
      await tx.execute(sql`SELECT id FROM contacts WHERE id = ${lena} FOR UPDATE`);
    },
    () => request("POST", "/api/entities/interactions", { contacts: [lena], applications: [backend] }),
    (tx) => tx.execute(sql`DELETE FROM contacts WHERE id = ${lena}`),
  );

  expect(response.statusCode, response.body).toBe(409);
  expect(await followUpOf("applications", backend)).toEqual(later);
});

test("a log takes the same statements for one record with a Follow-Up as for several", async () => {
  const single = { contacts: [await contact("Lena Hartmann", due)], applications: [await application(later)] };
  const one = await countStatements(() => request("POST", "/api/entities/interactions", single));
  const several = {
    contacts: [await contact("Amit Levi", due), await contact("Noa Peretz", later), await contact("Dana Cohen", due)],
    applications: [await application(later), await application(due)],
  };

  expect(await countStatements(() => request("POST", "/api/entities/interactions", several))).toBe(one);
});

test("a Follow-Up sent with a log goes on every linked Application, replacing theirs, and never on the Contacts with them", async () => {
  const [lena, amit] = [await contact("Lena Hartmann", due), await contact("Amit Levi")];
  const [backend, frontend] = [await application(due), await application()];

  const logged = await log({ contacts: [lena, amit], applications: [backend, frontend], followUp: later });

  expect(logged.clearedFollowUps).toEqual([{ type: "contacts", id: lena, followUp: due }]);
  expect(await followUpOf("applications", backend)).toEqual(later);
  expect(await followUpOf("applications", frontend)).toEqual(later);
  expect(await followUpOf("contacts", lena)).toBeNull();
  expect(await followUpOf("contacts", amit)).toBeNull();
});

test("with no Application linked the Follow-Up goes on the Contacts, and with only an Organization on nothing", async () => {
  const [lena, amit] = [await contact("Lena Hartmann"), await contact("Amit Levi")];
  const acme = await create("organizations", { name: "Globex" });

  await log({ contacts: [lena, amit], followUp: later });
  const alone = await log({ organizations: [acme.id], followUp: later });

  expect(await followUpOf("contacts", lena)).toEqual(later);
  expect(await followUpOf("contacts", amit)).toEqual(later);
  expect(alone.clearedFollowUps).toEqual([]);
});

test("a planned Interaction still sets the Follow-Up sent with it, and a null one sets nothing", async () => {
  const backend = await application(due);
  await log({ applications: [backend], occurredAt: iso(25), followUp: later });
  expect(await followUpOf("applications", backend)).toEqual(later);

  const other = await application(due);
  await log({ applications: [other], occurredAt: iso(25), followUp: null });
  expect(await followUpOf("applications", other)).toEqual(due);
});

test("one undo of a log with a Follow-Up removes the log and its Follow-Up and brings back the old ones", async () => {
  const lena = await contact("Lena Hartmann", later);
  const backend = await application(due);

  const logged = await log({ contacts: [lena], applications: [backend], followUp: later });
  expect((await request("POST", `/api/changes/${logged.change.id}/undo`, {})).statusCode).toBe(200);

  expect(await followUpOf("applications", backend)).toEqual(due);
  expect(await followUpOf("contacts", lena)).toEqual(later);
  expect((await request("GET", `/api/entities/interactions/${logged.data.id}`)).statusCode).toBe(404);
});

test("a log with a Follow-Up of the wrong shape is refused at the Follow-Up and saves nothing", async () => {
  const backend = await application();

  const response = await request("POST", "/api/entities/interactions", { applications: [backend], followUp: { at: "soon", timed: false, note: null } });

  expect(response.statusCode).toBe(400);
  expect(Object.keys(response.json().errors)).toEqual(["followUp"]);
  expect((await request("GET", "/api/entities/interactions")).json()).toEqual([]);
});

test("a log with a Follow-Up takes the same statements for one record as for several", async () => {
  const single = { contacts: [await contact("Lena Hartmann", due)], applications: [await application(later)], followUp: due };
  const one = await countStatements(() => request("POST", "/api/entities/interactions", single));
  const several = {
    contacts: [await contact("Amit Levi", due), await contact("Noa Peretz", later), await contact("Dana Cohen", due)],
    applications: [await application(later), await application(due)],
    followUp: due,
  };

  expect(await countStatements(() => request("POST", "/api/entities/interactions", several))).toBe(one);
});
