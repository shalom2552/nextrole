import { type ArchiveCounts, archiveCountsPath, archiveFinishedPath, bulkLimit, copy, type EntityRecord, type NotificationList, type Option, type RecordHit, remindersPath, type StageCounts, type WaitingRows, type Written } from "@nextrole/shared";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import { applications, contacts, interactions, notes, notificationStates, organizations, settings } from "../db/schema.js";
import { withoutJournal } from "../journal/journal.js";
import { createTestApp, type TestApp } from "../test-app.js";

let testApp: TestApp;
let stages: Option[];
let clock: Date;

const start = new Date("2026-11-23T12:00:00.000Z");
const iso = (day: number, hour = 12) => new Date(Date.UTC(2026, 10, day, hour)).toISOString();

beforeAll(async () => {
  testApp = await createTestApp({ now: () => clock });
  stages = (await request("GET", "/api/option-lists/stages")).json();
});

afterAll(async () => {
  await testApp.close();
});

beforeEach(async () => {
  clock = start;
  await withoutJournal(testApp.database.db, async (tx) => {
    await tx.delete(interactions);
    await tx.delete(applications);
    await tx.delete(organizations);
    await tx.delete(contacts);
    await tx.delete(notes);
    await tx.delete(settings);
    await tx.delete(notificationStates);
    await tx.insert(settings).values({ notifyDigest: false });
  });
});

function request(method: "GET" | "POST" | "PATCH", url: string, payload?: object) {
  return testApp.app.inject({ method, url, payload });
}

async function create(slug: string, values: object): Promise<EntityRecord> {
  const response = await request("POST", `/api/entities/${slug}`, values);
  expect(response.statusCode, response.body).toBe(200);
  return response.json().data;
}

async function answer<T>(method: "GET" | "POST", url: string, payload?: object): Promise<T> {
  const response = await request(method, url, payload);
  expect(response.statusCode, response.body).toBe(200);
  return response.json();
}

const organization = (name: string) => create("organizations", { name });
const contact = (name: string, values: object = {}) => create("contacts", { name, ...values });
const stage = (name: string) => {
  const found = stages.find((option) => option.name === name);
  if (!found) throw new Error(`no stage ${name}`);
  return found.id;
};

async function application(name: string, stageName?: string) {
  const { id } = await organization(name);
  return create("applications", { organization: id, ...(stageName && { stage: stage(stageName) }) });
}

const list = async (slug: string, query = "") => (await answer<EntityRecord[]>("GET", `/api/entities/${slug}${query}`)).map((record) => record.id);
const undoLatest = () => answer<unknown>("POST", "/api/changes/undo-latest", {});
const archived = (record: EntityRecord) => record.archivedAt !== null;

test("archiving one record hides it from the list, keeps it readable, and undo brings it back as it was", async () => {
  const acme = await organization("Acme");

  const { data, change } = await answer<{ data: EntityRecord; change: { label: string } }>("POST", `/api/entities/organizations/${acme.id}/archive`);

  expect(data.archivedAt).toBe(start.toISOString());
  expect(change.label).toBe(copy.changes.archived(copy.terms.organization, "Acme"));
  expect(await list("organizations")).toEqual([]);
  expect(await list("organizations", "?archived=true")).toEqual([acme.id]);
  expect(await answer("GET", `/api/entities/organizations/${acme.id}`)).toEqual(data);

  await undoLatest();
  expect(await answer("GET", `/api/entities/organizations/${acme.id}`)).toEqual(acme);
  expect(await list("organizations")).toEqual([acme.id]);
});

test("restoring one record lists it again, and undo archives it again", async () => {
  const acme = await organization("Acme");
  await answer("POST", `/api/entities/organizations/${acme.id}/archive`);

  const { data, change } = await answer<{ data: EntityRecord; change: { label: string } }>("POST", `/api/entities/organizations/${acme.id}/restore`);

  expect(data.archivedAt).toBeNull();
  expect(change.label).toBe(copy.changes.restored(copy.terms.organization, "Acme"));
  expect(await list("organizations")).toEqual([acme.id]);

  await undoLatest();
  expect(await list("organizations", "?archived=true")).toEqual([acme.id]);
});

test("archive and restore of several records are one change each, and undo takes back each whole", async () => {
  const [acme, beta, gamma] = [await organization("Acme"), await organization("Beta"), await organization("Gamma")];
  const ids = [acme.id, beta.id];

  const archiving = await answer<{ data: EntityRecord[]; change: { label: string } }>("POST", "/api/entities/organizations/archive", { ids });
  expect(archiving.change.label).toBe(copy.changes.archivedCount(2, copy.terms.organization));
  expect(archiving.data.every(archived)).toBe(true);
  expect(await list("organizations")).toEqual([gamma.id]);

  await undoLatest();
  expect(await list("organizations")).toEqual([acme.id, beta.id, gamma.id]);

  await answer("POST", "/api/entities/organizations/archive", { ids });
  const restoring = await answer<{ data: EntityRecord[]; change: { label: string } }>("POST", "/api/entities/organizations/restore", { ids: [...ids, gamma.id] });
  expect(restoring.change.label).toBe(copy.changes.restoredCount(2, copy.terms.organization));
  expect(restoring.data.map((record) => record.id).sort()).toEqual(ids.toSorted());
  expect(await list("organizations", "?archived=true")).toEqual([]);

  await undoLatest();
  expect(await list("organizations", "?archived=true")).toEqual([acme.id, beta.id]);
});

test("archiving what is already archived, or restoring what is live, makes no change", async () => {
  const acme = await organization("Acme");
  const first = await answer<{ data: EntityRecord }>("POST", `/api/entities/organizations/${acme.id}/archive`);
  clock = new Date(iso(24));

  const again = await answer<{ data: EntityRecord; change: unknown }>("POST", `/api/entities/organizations/${acme.id}/archive`);
  expect(again.change).toBeNull();
  expect(again.data).toEqual(first.data);
  expect((await answer<{ change: unknown }>("POST", "/api/entities/organizations/archive", { ids: [acme.id] })).change).toBeNull();

  const beta = await organization("Beta");
  expect((await answer<{ change: unknown }>("POST", `/api/entities/organizations/${beta.id}/restore`)).change).toBeNull();
  expect((await answer<{ change: unknown }>("POST", "/api/entities/organizations/restore", { ids: [beta.id] })).change).toBeNull();
});

test("the list refuses an archived value it cannot read, and a missing record cannot be archived", async () => {
  expect((await request("GET", "/api/entities/organizations?archived=yes")).statusCode).toBe(400);
  expect((await request("POST", "/api/entities/organizations/0190a000-0000-7000-8000-000000000000/archive")).statusCode).toBe(404);
});

test("Waiting and stage counts leave out archived Applications and Contacts", async () => {
  const dana = await contact("Dana Due", { followUp: { at: iso(22), timed: true, note: null } });
  const halcyon = await application("Halcyon");
  await request("PATCH", `/api/entities/applications/${halcyon.id}`, { followUp: { at: iso(22), timed: true, note: null } });
  expect((await answer<WaitingRows>("GET", "/api/waiting")).states.followUpDue.total).toBe(2);

  await answer("POST", `/api/entities/contacts/${dana.id}/archive`);
  await answer("POST", `/api/entities/applications/${halcyon.id}/archive`);

  expect((await answer<WaitingRows>("GET", "/api/waiting")).states.followUpDue.total).toBe(0);
  expect((await answer<StageCounts>("GET", "/api/entities/applications/stage-counts")).counts).toEqual({});
});

test("an archived Interaction still counts in its Contact's thread, Last Contact and timeline", async () => {
  const mia = await contact("Mia Owed");
  const message = await create("interactions", { kind: "message", direction: "incoming", occurredAt: iso(21), contacts: [mia.id] });

  await answer("POST", `/api/entities/interactions/${message.id}/archive`);

  expect((await answer<WaitingRows>("GET", "/api/waiting")).states.waitingOnMe.total).toBe(1);
  expect((await answer<EntityRecord>("GET", `/api/entities/contacts/${mia.id}`)).values.lastContact).toBe(iso(21));
  expect((await answer<EntityRecord[]>("GET", `/api/entities/contacts/${mia.id}/interactions`)).map((record) => record.id)).toEqual([message.id]);
});

test("Notifications leave out an archived planned Interaction and an archived Note's Reminder", async () => {
  const lena = await contact("Lena Hartmann");
  const planned = await create("interactions", { kind: "call", direction: "outgoing", occurredAt: iso(23, 14), contacts: [lena.id] });
  await withoutJournal(testApp.database.db, async (tx) => {
    await tx
      .update(interactions)
      .set({ createdAt: new Date(iso(20)), updatedAt: new Date(iso(20)) })
      .where(eq(interactions.id, planned.id));
  });
  const cv = await create("notes", { title: "Update CV", reminder: { at: iso(22), timed: false } });
  clock = new Date(iso(23, 13));
  const listed = async () => (await answer<NotificationList>("GET", "/api/notifications?timeZone=Europe%2FBerlin")).notifications.map((notification) => notification.kind);
  expect((await listed()).sort()).toEqual(["planned", "reminderDue"]);

  await answer("POST", `/api/entities/interactions/${planned.id}/archive`);
  await answer("POST", `/api/entities/notes/${cv.id}/archive`);

  expect(await listed()).toEqual([]);
  expect((await answer<{ total: number }>("GET", remindersPath)).total).toBe(0);
});

test("search finds archived records after every live one", async () => {
  const old = await organization("Acme");
  const live = await organization("Acme Labs");
  await answer("POST", `/api/entities/organizations/${old.id}/archive`);

  const hits = await answer<RecordHit[]>("GET", "/api/search?q=acme");

  expect(hits.map((hit) => [hit.record.id, archived(hit.record)])).toEqual([
    [live.id, false],
    [old.id, true],
  ]);
});

test("counts answer the archived records per type and the live Applications in a won or lost Stage", async () => {
  await application("Rejected Ltd", "Rejected");
  const accepted = await application("Accepted Inc", "Accepted");
  await application("Open Co");
  await answer("POST", `/api/entities/applications/${accepted.id}/archive`);
  await answer("POST", "/api/entities/organizations/archive", { ids: [accepted.values.organization] });

  expect(await answer<ArchiveCounts>("GET", archiveCountsPath)).toEqual({
    archived: { organizations: 1, contacts: 0, applications: 1, interactions: 0, notes: 0 },
    finished: 1,
  });
});

test("archiving all finished Applications past the bulk limit is one change, and its undo brings every one back", async () => {
  const open = await application("Open Co");
  const many = bulkLimit + 1;
  await withoutJournal(testApp.database.db, async (tx) => {
    const [owner] = await tx.insert(organizations).values({ name: "Many" }).returning();
    await tx.insert(applications).values(Array.from({ length: many }, () => ({ organization: owner?.id, stage: stage("Rejected") }) as never));
  });

  const { data, change } = await answer<Written<number>>("POST", archiveFinishedPath, {});

  expect(data).toBe(many);
  expect(change?.label).toBe(copy.changes.archivedCount(many, copy.terms.application));
  expect(await list("applications")).toEqual([open.id]);
  expect((await answer<ArchiveCounts>("GET", archiveCountsPath)).finished).toBe(0);

  await answer("POST", `/api/changes/${change?.id}/undo`, {});
  expect(await list("applications")).toHaveLength(many + 1);
  expect((await answer<ArchiveCounts>("GET", archiveCountsPath)).finished).toBe(many);
});
