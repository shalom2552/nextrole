import {
  blockValues,
  copy,
  dayMs,
  type EntityRecord,
  isDoneReminder,
  type Notification,
  type NotificationList,
  type NotificationMarked,
  occurrencePath,
  reminderOf,
  routineBlockPath,
  routinePath,
} from "@nextrole/shared";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import { blocks, changes, contacts, interactions, notes, notificationStates, organizations, settings, tasks } from "../db/schema.js";
import { withoutJournal } from "../journal/journal.js";
import { countStatements, createTestApp, type TestApp } from "../test-app.js";

let testApp: TestApp;
let clock: Date;

const start = new Date("2026-11-23T12:00:00.000Z");
const iso = (day: number, hour = 12) => new Date(Date.UTC(2026, 10, day, hour)).toISOString();
const zone = "Europe/Berlin";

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
    await tx.delete(notes);
    await tx.delete(tasks);
    await tx.delete(blocks);
    await tx.delete(settings);
    await tx.delete(notificationStates);
    await tx.insert(settings).values({ notifyDigest: false });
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

const contact = async (name: string, values: object = {}) => (await create("contacts", { name, ...values })).id;

async function application(name = "Halcyon") {
  const organization = await create("organizations", { name });
  return (await create("applications", { organization: organization.id })).id;
}

const log = (direction: "outgoing" | "incoming", occurredAt: string, links: object) => create("interactions", { kind: "message", direction, occurredAt, ...links });

const followUp = (at: string, note: string | null = null) => ({ followUp: { at, timed: true, note } });

const call = (id: string, occurredAt: string) => create("interactions", { kind: "call", direction: "outgoing", occurredAt, contacts: [id] });

const minute = 60_000;

const lastWritten = (id: string, at: string) =>
  withoutJournal(testApp.database.db, async (tx) => {
    await tx
      .update(interactions)
      .set({ createdAt: new Date(at), updatedAt: new Date(at) })
      .where(eq(interactions.id, id));
  });

async function plannedCall(occurredAt: string) {
  const planned = await call(await contact("Lena Hartmann"), occurredAt);
  await lastWritten(planned.id, iso(20));
  return planned;
}

const at = (iso: string, ms = 0) => new Date(Date.parse(iso) + ms);

async function list(filter = ""): Promise<NotificationList> {
  const response = await request("GET", `/api/notifications?timeZone=${encodeURIComponent(zone)}${filter}`);
  expect(response.statusCode, response.body).toBe(200);
  return response.json();
}

const listed = async () => (await list()).notifications;

async function only(): Promise<Notification> {
  const notifications = await listed();
  expect(notifications).toHaveLength(1);
  return notifications[0] as Notification;
}

async function post(notifications: readonly Pick<Notification, "key" | "cause">[] | "all", change: { read?: boolean; dismissed?: boolean }): Promise<NotificationMarked> {
  const target = notifications === "all" ? { all: true } : { items: notifications.map(({ key, cause }) => ({ key, cause })) };
  const response = await request("POST", "/api/notifications/state", { timeZone: zone, ...target, ...change });
  expect(response.statusCode, response.body).toBe(200);
  const written = response.json();
  expect(written.change).toBeNull();
  return written;
}

test("a Follow-Up shows once it comes due, with its note, and the answer says when to look again", async () => {
  const lena = await contact("Lena Hartmann", followUp(iso(23, 15), "Ask about the offer"));
  expect(await list()).toEqual({ notifications: [], total: 0, unread: 0, next: iso(23, 15) });

  clock = new Date(iso(23, 15));
  expect(await only()).toEqual({
    key: `followUpDue:contacts:${lena}`,
    kind: "followUpDue",
    cause: iso(23, 15),
    at: iso(23, 15),
    record: { type: "contacts", id: lena },
    facts: { name: "Lena Hartmann", note: "Ask about the offer", timed: true },
    read: false,
  });
});

test("a dismissed Follow-Up stays gone until its date changes", async () => {
  const lena = await contact("Lena Hartmann", followUp(iso(22)));
  expect((await post([await only()], { dismissed: true })).data.notifications).toEqual([]);
  expect(await listed()).toEqual([]);

  expect((await request("PATCH", `/api/entities/contacts/${lena}`, followUp(iso(23, 9)))).statusCode).toBe(200);
  expect(await only()).toMatchObject({ cause: iso(23, 9), read: false });
});

test("a Quiet Application is one Notification and a Contact on the same message none, and it returns after a new touch goes Quiet", async () => {
  const mia = await contact("Mia Schröder");
  const halcyon = await application();
  await log("outgoing", iso(10), { contacts: [mia], applications: [halcyon] });
  expect(await only()).toMatchObject({ kind: "quiet", cause: iso(10), at: iso(17), record: { type: "applications", id: halcyon }, facts: { names: ["Halcyon"] } });
  await post(await listed(), { dismissed: true });

  const touch = await log("incoming", iso(23, 11), { contacts: [mia], applications: [halcyon] });
  expect(await listed()).toEqual([]);
  expect((await list()).next).toBe(new Date(Date.parse(iso(30, 11)) + 1).toISOString());

  clock = new Date(iso(30, 12));
  expect(await only()).toMatchObject({ key: `quiet:${touch.id}`, record: { type: "applications", id: halcyon }, read: false });
});

test("read and unread are kept on the server for the cause they were set on", async () => {
  await contact("Lena Hartmann", followUp(iso(22)));
  const due = await only();

  expect((await post([due], { read: true })).data.notifications).toEqual([{ ...due, read: true }]);
  expect(await only()).toMatchObject({ read: true });
  expect((await post([due], { read: false })).data.notifications).toEqual([{ ...due, read: false }]);
  await post([due], { read: true });
  await post([due], { dismissed: true });
  expect((await post([due], { dismissed: false })).data).toEqual({ notifications: [{ ...due, read: true }], total: 1, unread: 0, next: null });
});

test("a change sent for a cause that has changed since is skipped", async () => {
  const lena = await contact("Lena Hartmann", followUp(iso(22)));
  const stale = await only();
  await request("PATCH", `/api/entities/contacts/${lena}`, followUp(iso(23, 9)));

  const answer = await post([stale], { dismissed: true });
  expect(answer.data.notifications).toMatchObject([{ cause: iso(23, 9), read: false }]);
  expect(answer.marked).toEqual([]);
  expect(await only()).toMatchObject({ cause: iso(23, 9), read: false });
});

test("a kind turned off in Settings derives nothing", async () => {
  await contact("Lena Hartmann", followUp(iso(22)));
  expect((await request("PATCH", "/api/settings", { notifyFollowUpDue: false })).statusCode).toBe(200);
  expect(await listed()).toEqual([]);
});

test("an unknown or missing time zone, a bad item list or no change to make is refused", async () => {
  const unknown = await request("GET", "/api/notifications?timeZone=Mars%2FBase");
  expect(unknown.statusCode).toBe(400);
  expect(unknown.json().message).toBe(copy.server.fields.timeZoneError("Mars/Base"));
  expect((await request("GET", "/api/notifications")).json()).toEqual({ message: copy.server.noTimeZoneError });
  expect((await request("GET", `/api/notifications?timeZone=${zone}&unread=yes`)).json()).toEqual({ message: copy.server.notifications.filterError });

  const send = (body: object) => request("POST", "/api/notifications/state", body);
  expect((await send({ timeZone: "Mars/Base", items: [], read: true })).statusCode).toBe(400);
  expect((await send({ timeZone: zone, items: [{ key: 1 }], read: true })).json()).toEqual({ message: copy.server.notifications.itemsError });
  expect((await send({ timeZone: zone, all: "yes", read: true })).json()).toEqual({ message: copy.server.notifications.itemsError });
  expect((await send({ timeZone: zone, all: true, items: [], read: true })).json()).toEqual({ message: copy.server.notifications.itemsError });
  expect((await send({ timeZone: zone, items: [] })).json()).toEqual({ message: copy.server.notifications.noChangeError });
  expect((await send({ timeZone: zone, items: [], read: "yes" })).json()).toEqual({ message: copy.server.notifications.noChangeError });
});

const storedKeys = async () => (await testApp.database.db.select({ key: notificationStates.key }).from(notificationStates)).map(({ key }) => key).toSorted();

test("a write sweeps the stored state of a Notification gone and never read or dismissed, or last read or dismissed over 30 days ago", async () => {
  const mia = await contact("Mia Schröder", followUp(iso(21)));
  await post([await only()], { read: true });
  const noah = await contact("Noah Weber", followUp(iso(20)));
  const unread = (await listed()).filter((notification) => notification.key !== `followUpDue:contacts:${mia}`);
  await post(unread, { read: true });
  await post(unread, { read: false });
  const lena = await contact("Lena Hartmann", followUp(iso(22)));
  expect((await request("DELETE", `/api/entities/contacts/${mia}`)).statusCode).toBe(200);
  expect((await request("DELETE", `/api/entities/contacts/${noah}`)).statusCode).toBe(200);

  await post(await listed(), { read: true });
  expect(await storedKeys()).toEqual([`followUpDue:contacts:${lena}`, `followUpDue:contacts:${mia}`].toSorted());

  clock = at(start.toISOString(), 30 * dayMs);
  await post(await listed(), { read: true });
  expect(await storedKeys()).toEqual([`followUpDue:contacts:${lena}`, `followUpDue:contacts:${mia}`].toSorted());

  clock = at(start.toISOString(), 30 * dayMs + 1);
  await post(await listed(), { read: true });
  expect(await storedKeys()).toEqual([`followUpDue:contacts:${lena}`]);
});

test("undoing a dismiss keeps the digest dismissed that day", async () => {
  await digestOn();
  await contact("Lena Hartmann", followUp(iso(22)));
  const [digest, due] = (await listed()) as [Notification, Notification];
  await post([digest], { dismissed: true });
  await post([due], { dismissed: true });
  await post([due], { dismissed: false });
  expect((await listed()).map((notification) => notification.kind)).toEqual(["followUpDue"]);
});

test("a dismissed Quiet Application stays dismissed while a Follow-Up hides it for a while", async () => {
  const halcyon = await application();
  await log("outgoing", iso(10), { applications: [halcyon] });
  await post([await only()], { dismissed: true });
  expect((await request("PATCH", `/api/entities/applications/${halcyon}`, followUp(iso(28)))).statusCode).toBe(200);
  await contact("Lena Hartmann", followUp(iso(22)));
  await post([await only()], { read: true });

  expect((await request("PATCH", `/api/entities/applications/${halcyon}`, { followUp: null })).statusCode).toBe(200);
  expect(await only()).toMatchObject({ kind: "followUpDue", read: true });
});

test("read and dismiss write no change, so undo still takes back the last edit", async () => {
  const lena = await contact("Lena Hartmann", followUp(iso(22)));
  expect((await request("PATCH", `/api/entities/contacts/${lena}`, { name: "Lena H." })).statusCode).toBe(200);
  const before = await testApp.database.db.select({ id: changes.id }).from(changes);

  await post([await only()], { dismissed: true });
  expect(await testApp.database.db.select({ id: changes.id }).from(changes)).toEqual(before);

  expect((await request("POST", "/api/changes/undo-latest")).statusCode).toBe(200);
  expect((await request("GET", `/api/entities/contacts/${lena}`)).json().values.name).toBe("Lena Hartmann");
  expect(await listed()).toEqual([]);
});

test("reading and marking take the same statements for one record of each kind as for several", async () => {
  const add = async (n: number) => {
    const mia = await contact(`Mia ${n}`);
    const halcyon = await application(`Halcyon ${n}`);
    await log("incoming", iso(21), { contacts: [mia], applications: [halcyon] });
    await log("outgoing", iso(1), { contacts: [await contact(`Quiet ${n}`)] });
    await contact(`Due ${n}`, followUp(iso(22)));
    await contact(`Later ${n}`, followUp(iso(28)));
    await call(await contact(`Planned ${n}`), new Date(Date.parse(iso(23, 12)) + 30 * minute).toISOString());
    await lastWritten((await call(await contact(`Passed ${n}`), iso(22))).id, iso(20));
    await call(await contact(`Later call ${n}`), iso(24));
    await note(`Due note ${n}`, { at: iso(22), timed: false });
    await note(`Later note ${n}`, { at: iso(28), timed: true });
    await task(`Due task ${n}`, { at: iso(22, 9), timed: true });
    await task(`Later task ${n}`, { at: iso(28, 9), timed: true });
  };
  expect((await request("PATCH", "/api/settings", { notifyDigest: true })).statusCode).toBe(200);
  const count = async () => {
    const items = (await listed()).map(({ key, cause }) => ({ key, cause }));
    return {
      read: await countStatements(() => request("GET", `/api/notifications?timeZone=${zone}`)),
      mark: await countStatements(() => request("POST", "/api/notifications/state", { timeZone: zone, items, read: true })),
      markAll: await countStatements(() => request("POST", "/api/notifications/state", { timeZone: zone, all: true, read: false })),
    };
  };
  await add(1);
  const one = await count();
  for (const n of [2, 3, 4]) await add(n);
  expect(await count()).toEqual(one);
});

const note = (title: string, reminder: { at: string; timed: boolean; repeat?: string; until?: string } | null = null, values: object = {}) => create("notes", { title, reminder, ...values });

test("a Note's reminder shows once its date arrives, opening the Note, and the answer says when to look again", async () => {
  const cv = await note("Update CV", { at: iso(23, 15), timed: true });
  await note("Ideas");
  await note("Sent the CV", { at: iso(22), timed: false }, { state: "done" });
  expect(await list()).toEqual({ notifications: [], total: 0, unread: 0, next: iso(23, 15) });

  clock = new Date(iso(23, 15));
  expect(await only()).toEqual({
    key: `reminderDue:${cv.id}`,
    kind: "reminderDue",
    cause: iso(23, 15),
    at: iso(23, 15),
    record: { type: "notes", id: cv.id },
    facts: { title: "Update CV", timed: true, repeat: "never", days: [], anchor: null },
    read: false,
  });
});

test("marking a Reminder done drops it, and undo brings it back", async () => {
  const cv = await note("Update CV", { at: iso(22), timed: false });
  expect(await only()).toMatchObject({ key: `reminderDue:${cv.id}` });
  expect((await request("PATCH", `/api/entities/notes/${cv.id}`, { state: "done" })).statusCode).toBe(200);
  expect(await listed()).toEqual([]);
  expect((await request("POST", "/api/changes/undo-latest", {})).statusCode).toBe(200);
  expect(await only()).toMatchObject({ key: `reminderDue:${cv.id}` });
});

test("a dismissed Reminder stays gone until its date changes, as a repeat moves it", async () => {
  const standUp = await note("Stand-up notes", { at: iso(22, 9), timed: true, repeat: "daily" });
  await post([await only()], { dismissed: true });
  expect(await listed()).toEqual([]);

  expect((await request("PATCH", `/api/entities/notes/${standUp.id}`, { reminder: { at: iso(23, 9), timed: true, repeat: "daily" } })).statusCode).toBe(200);
  expect(await only()).toMatchObject({ cause: iso(23, 9), read: false });
});

test("a repeating Reminder rings on its date until the end day of its repeat, and not once that day has passed in the browser's zone", async () => {
  await note("Stretch", { at: iso(20, 9), timed: true, repeat: "daily", until: "2026-11-22" });
  clock = new Date("2026-11-22T22:30:00.000Z");
  expect(await only()).toMatchObject({ cause: iso(20, 9), facts: { title: "Stretch", repeat: "daily" } });
  clock = new Date("2026-11-22T23:30:00.000Z");
  expect(await list()).toMatchObject({ notifications: [], total: 0 });
});

test("the loader's open Reminders are exactly the dated ones isDoneReminder calls not done, a stored Done on a repeating one left out", async () => {
  const rows = ["never", "daily", "weekly", "monthly"].flatMap((repeat) =>
    ["open", "done"].flatMap((state) => [true, false].map((dated) => ({ title: `${repeat} ${state} ${dated}`, repeat, state, dated }))),
  );
  await withoutJournal(testApp.database.db, (tx) =>
    tx
      .insert(notes)
      .values(
        rows.map(({ title, repeat, state, dated }) => ({ title, state, reminderAt: dated ? new Date(iso(22)) : null, reminderTimed: dated ? false : null, reminderRepeat: dated ? repeat : null })),
      ),
  );
  const shown = (await listed()).map((found) => (found.facts as { title: string }).title).toSorted();
  const expected = rows.filter(({ dated, repeat, state }) => dated && !isDoneReminder({ reminder: { at: iso(22), timed: false, repeat }, state })).map(({ title }) => title);
  expect(shown).toEqual(expected.toSorted());
  expect(shown).toContain("weekly open true");
  expect(shown).not.toContain("weekly done true");
});

const task = (title: string, day: { at: string; timed: boolean } | null = null) => create("tasks", { title, day });

test("an open Task with a time rings at that time, opening the Task; a day-only, done or archived one never rings", async () => {
  const portfolio = await task("Send the portfolio", { at: iso(23, 9), timed: true });
  await task("Call back Nora", { at: iso(23, 15), timed: true });
  await task("Read the brief", { at: iso(22), timed: false });
  await task("No day");
  const done = await task("Book the room", { at: iso(22, 9), timed: true });
  expect((await request("PATCH", `/api/entities/tasks/${done.id}`, { state: "done" })).statusCode).toBe(200);
  const archived = await task("Old errand", { at: iso(22, 9), timed: true });
  expect((await request("POST", `/api/entities/tasks/${archived.id}/archive`, {})).statusCode).toBe(200);

  expect(await list()).toEqual({
    notifications: [
      {
        key: `reminderDue:${portfolio.id}`,
        kind: "reminderDue",
        cause: iso(23, 9),
        at: iso(23, 9),
        record: { type: "tasks", id: portfolio.id },
        facts: { title: "Send the portfolio", timed: true, repeat: "never", days: [], anchor: null },
        read: false,
      },
    ],
    total: 1,
    unread: 1,
    next: iso(23, 15),
  });

  expect((await request("PATCH", `/api/entities/tasks/${portfolio.id}`, { state: "done" })).statusCode).toBe(200);
  expect(await listed()).toEqual([]);
});

test("Note Reminders turned off in Settings derive nothing, and the digest counts the due ones", async () => {
  await note("Update CV", { at: iso(22), timed: false });
  await note("Pay rent", { at: iso(23, 9), timed: true });
  expect((await request("PATCH", "/api/settings", { notifyDigest: true, digestTime: "08:00" })).statusCode).toBe(200);
  const digest = (await listed()).find((found) => found.kind === "digest");
  expect(digest?.facts).toEqual({ counts: { reminderDue: 2 } });

  expect((await request("PATCH", "/api/settings", { notifyReminderDue: false, notifyDigest: false })).statusCode).toBe(200);
  expect(await listed()).toEqual([]);
});

test("a planned Interaction shows from Remind Me Before ahead of its start, until it starts", async () => {
  const planned = await plannedCall(iso(23, 14));
  expect(await list()).toEqual({ notifications: [], total: 0, unread: 0, next: iso(23, 13) });

  clock = at(iso(23, 13), -1);
  expect(await listed()).toEqual([]);

  clock = at(iso(23, 13));
  expect(await list()).toEqual({
    notifications: [
      {
        key: `planned:${planned.id}`,
        kind: "planned",
        cause: iso(23, 14),
        at: iso(23, 13),
        record: { type: "interactions", id: planned.id },
        facts: { name: planned.values.title, startsAt: iso(23, 14), passed: false },
        read: false,
      },
    ],
    total: 1,
    unread: 1,
    next: at(iso(23, 14), -minute).toISOString(),
  });

  clock = at(iso(23, 14), -minute - 1);
  expect(await listed()).toMatchObject([{ cause: iso(23, 14), facts: { passed: false } }]);
});

test("once its time passes a planned Interaction asks whether it happened, unread again, for 7 days", async () => {
  const planned = await plannedCall(iso(23, 14));
  clock = at(iso(23, 13));
  await post([await only()], { read: true, dismissed: true });
  expect(await list()).toMatchObject({ notifications: [], next: at(iso(23, 14), -minute).toISOString() });

  clock = at(iso(23, 14), -minute);
  const asks = at(iso(23, 14), -minute).toISOString();
  expect(await list()).toEqual({
    notifications: [
      {
        key: `planned:${planned.id}`,
        kind: "planned",
        cause: asks,
        at: iso(23, 14),
        record: { type: "interactions", id: planned.id },
        facts: { name: planned.values.title, startsAt: iso(23, 14), passed: true },
        read: false,
      },
    ],
    total: 1,
    unread: 1,
    next: iso(30, 14),
  });

  clock = at(iso(30, 14), -1);
  expect(await listed()).toHaveLength(1);
  clock = at(iso(30, 14));
  expect(await list()).toMatchObject({ notifications: [], total: 0 });
});

test("a planned Interaction stops asking once dismissed, edited after its time, moved or deleted", async () => {
  const dismissed = await plannedCall(iso(23, 9));
  const edited = await plannedCall(iso(23, 10));
  const moved = await plannedCall(iso(23, 11));
  const deleted = await plannedCall(iso(23, 11));
  const kept = await plannedCall(iso(22, 18));
  const keys = async () => (await listed()).map((notification) => notification.key).toSorted();
  expect(await keys()).toEqual([dismissed, edited, moved, deleted, kept].map(({ id }) => `planned:${id}`).toSorted());

  await post(
    (await listed()).filter((notification) => notification.key === `planned:${dismissed.id}`),
    { dismissed: true },
  );
  expect((await request("PATCH", `/api/entities/interactions/${edited.id}`, { contacts: [await contact("Mia Schröder")] })).statusCode).toBe(200);
  expect((await request("PATCH", `/api/entities/interactions/${moved.id}`, { occurredAt: iso(23, 8) })).statusCode).toBe(200);
  expect((await request("DELETE", `/api/entities/interactions/${deleted.id}`)).statusCode).toBe(200);
  expect(await keys()).toEqual([`planned:${kept.id}`]);
});

test("dismissing a planned Interaction before it starts does not hide the question once it passes", async () => {
  const planned = await plannedCall(iso(23, 14));
  clock = at(iso(23, 13));
  await post([await only()], { dismissed: true });
  expect(await listed()).toEqual([]);

  clock = at(iso(23, 14), -minute);
  expect(await only()).toMatchObject({ key: `planned:${planned.id}`, facts: { passed: true }, read: false });
});

test("an Interaction logged after its time never asks whether it happened", async () => {
  await call(await contact("Lena Hartmann"), iso(23, 11));
  expect(await list()).toMatchObject({ notifications: [], total: 0 });
});

test("a shorter Remind Me Before holds a planned Interaction back, and moving a dismissed one brings it back", async () => {
  const planned = await call(await contact("Lena Hartmann"), iso(23, 14));
  clock = at(iso(23, 13), 30 * minute);
  expect((await request("PATCH", "/api/settings", { reminderLead: 15 })).statusCode).toBe(200);
  expect(await list()).toMatchObject({ notifications: [], next: at(iso(23, 14), -15 * minute).toISOString() });

  expect((await request("PATCH", "/api/settings", { reminderLead: 60 })).statusCode).toBe(200);
  await post([await only()], { dismissed: true });
  expect(await listed()).toEqual([]);

  expect((await request("PATCH", `/api/entities/interactions/${planned.id}`, { occurredAt: at(iso(23, 14), 15 * minute).toISOString() })).statusCode).toBe(200);
  expect(await only()).toMatchObject({ key: `planned:${planned.id}`, cause: "2026-11-23T14:15:00.000Z", read: false });
});

const digestOn = async () => expect((await request("PATCH", "/api/settings", { notifyDigest: true })).statusCode).toBe(200);

test("the digest shows from Digest Time in the browser's zone until its midnight, counting the other kinds", async () => {
  await digestOn();
  await contact("Lena Hartmann", followUp(iso(22)));

  clock = new Date("2026-11-23T07:29:59.999Z");
  expect(await list()).toMatchObject({ notifications: [{ kind: "followUpDue" }], next: "2026-11-23T07:30:00.000Z" });

  clock = new Date("2026-11-23T07:30:00.000Z");
  const { notifications, next } = await list();
  expect(notifications.map((notification) => notification.kind)).toEqual(["digest", "followUpDue"]);
  expect(notifications[0]).toEqual({
    key: "digest",
    kind: "digest",
    cause: "2026-11-23",
    at: "2026-11-23T07:30:00.000Z",
    record: null,
    facts: { counts: { followUpDue: 1 } },
    read: false,
  });
  expect(next).toBe("2026-11-23T23:00:00.000Z");

  clock = new Date("2026-11-23T23:00:00.000Z");
  expect((await listed()).map((notification) => notification.kind)).toEqual(["followUpDue"]);
});

test("the digest is left out with nothing to report, or with its switch off", async () => {
  await digestOn();
  expect(await list()).toEqual({ notifications: [], total: 0, unread: 0, next: "2026-11-23T23:00:00.000Z" });

  await contact("Lena Hartmann", followUp(iso(22)));
  expect((await listed()).map((notification) => notification.kind)).toEqual(["digest", "followUpDue"]);
  expect((await request("PATCH", "/api/settings", { notifyDigest: false })).statusCode).toBe(200);
  expect((await listed()).map((notification) => notification.kind)).toEqual(["followUpDue"]);
});

test("the digest counts only what is not dismissed, so it matches the inbox", async () => {
  await digestOn();
  await contact("Lena Hartmann", followUp(iso(22)));
  await contact("Mia Schröder", followUp(iso(21)));
  const [digest, first, second] = await listed();
  expect(digest).toMatchObject({ kind: "digest", facts: { counts: { followUpDue: 2 } } });

  expect((await post([first as Notification], { dismissed: true })).data.notifications).toMatchObject([{ kind: "digest", facts: { counts: { followUpDue: 1 } } }, { key: second?.key }]);
  expect(await listed()).toMatchObject([{ kind: "digest", facts: { counts: { followUpDue: 1 } } }, { key: second?.key }]);
  expect((await post([second as Notification], { dismissed: true })).data).toMatchObject({ notifications: [], total: 0 });
});

test("a dismissed digest stays gone that day and comes back the next", async () => {
  await digestOn();
  await contact("Lena Hartmann", followUp(iso(22)));
  const [digest] = await listed();
  await post([digest as Notification], { dismissed: true });
  expect((await listed()).map((notification) => notification.kind)).toEqual(["followUpDue"]);

  clock = new Date("2026-11-24T07:29:00.000Z");
  expect((await listed()).map((notification) => notification.kind)).toEqual(["followUpDue"]);
  clock = new Date("2026-11-24T07:30:00.000Z");
  expect((await listed())[0]).toMatchObject({ kind: "digest", cause: "2026-11-24", read: false });
});

test("the list answers the newest hundred with counts over all, and all marks every one on the server", async () => {
  const hour = (n: number) => new Date(Date.UTC(2026, 10, 1, n)).toISOString();
  for (let n = 0; n <= 100; n++) await contact(`Contact ${n}`, followUp(hour(n)));

  const first = await list();
  expect(first.notifications).toHaveLength(100);
  expect(first.notifications.at(-1)?.cause).toBe(hour(1));
  expect({ total: first.total, unread: first.unread }).toEqual({ total: 101, unread: 101 });

  const read = (await post("all", { read: true })).data;
  expect({ total: read.total, unread: read.unread }).toEqual({ total: 101, unread: 0 });
  expect(read.notifications.every((notification) => notification.read)).toBe(true);
  expect(await list()).toMatchObject({ total: 101, unread: 0 });

  await post(first.notifications.slice(0, 1), { dismissed: true });
  expect(await list()).toMatchObject({ total: 100, unread: 0 });
  expect((await list()).notifications.at(-1)).toMatchObject({ cause: hour(0), read: true });

  expect((await post("all", { dismissed: true })).data).toEqual({ notifications: [], total: 0, unread: 0, next: null });
});

test("unread lists the newest hundred unread ones, older than the newest hundred, with counts over all", async () => {
  const hour = (n: number) => new Date(Date.UTC(2026, 10, 1, n)).toISOString();
  const ids: string[] = [];
  for (let n = 0; n <= 101; n++) ids.push(await contact(`Contact ${n}`, followUp(hour(n))));
  await post("all", { read: true });
  await post(
    [0, 1].map((n) => ({ key: `followUpDue:contacts:${ids[n]}`, cause: hour(n) })),
    { read: false },
  );

  const all = await list();
  expect(all).toMatchObject({ total: 102, unread: 2, next: null });
  expect(all.notifications.every((notification) => notification.read)).toBe(true);
  const unread = await list("&unread=true");
  expect(unread).toMatchObject({ total: 102, unread: 2, next: null });
  expect(unread.notifications.map(({ key, read }) => ({ key, read }))).toEqual([1, 0].map((n) => ({ key: `followUpDue:contacts:${ids[n]}`, read: false })));
});

test("Dismiss All dismisses every Notification, listed or not, and names them, so sending those back restores exactly them", async () => {
  const hour = (n: number) => new Date(Date.UTC(2026, 10, 1, n)).toISOString();
  for (let n = 0; n <= 101; n++) await contact(`Contact ${n}`, followUp(hour(n)));
  const [earlier, read] = (await list()).notifications;
  await post([earlier as Notification], { dismissed: true });
  await post([read as Notification], { read: true });

  const all = await post("all", { dismissed: true });
  expect(all.data).toEqual({ notifications: [], total: 0, unread: 0, next: null });
  expect(all.marked).toHaveLength(101);
  expect(all.marked).toContainEqual({ key: read?.key, cause: read?.cause });
  expect(all.marked.map(({ key }) => key)).not.toContain(earlier?.key);
  expect(all.marked).toContainEqual({ key: expect.stringContaining("followUpDue:contacts:"), cause: hour(0) });

  const undone = await post(all.marked, { dismissed: false });
  expect(undone.marked).toHaveLength(101);
  expect(undone.data).toMatchObject({ total: 101, unread: 100 });
  expect(undone.data.notifications.map(({ key }) => key)).not.toContain(earlier?.key);
  expect(undone.data.notifications.find(({ key }) => key === read?.key)).toMatchObject({ read: true });
  expect(undone.marked).toContainEqual({ key: expect.stringContaining("followUpDue:contacts:"), cause: hour(0) });
});

test("Undo of Dismiss All brings every Notification back, the digest too, and names exactly what was sent", async () => {
  await digestOn();
  await contact("Lena Hartmann", followUp(iso(22)));
  await contact("Mia Schröder", followUp(iso(21)));
  const before = await listed();
  expect(before.map(({ kind }) => kind)).toEqual(["digest", "followUpDue", "followUpDue"]);

  const all = await post("all", { dismissed: true });
  expect(all.marked).toHaveLength(3);
  expect(all.data.notifications).toEqual([]);

  const undone = await post(all.marked, { dismissed: false });
  expect(undone.marked).toEqual(all.marked);
  expect(undone.data.notifications).toEqual(before);
});

test("marked names only what a call changed, so Undo of Mark All Read makes the same ones unread again", async () => {
  const names = ["Ada", "Ben", "Cleo", "Dan", "Eva"];
  for (const [n, name] of names.entries()) await contact(name, followUp(iso(18 + n)));
  const [first, second] = await listed();
  const read = [first, second] as Notification[];
  expect((await post(read, { read: true })).marked).toHaveLength(2);
  expect((await post(read, { read: true })).marked).toEqual([]);
  expect((await post(read, { dismissed: false })).marked).toEqual([]);

  const unreadKeys = (await listed()).filter(({ read }) => !read).map(({ key }) => key);
  const all = await post("all", { read: true });
  expect(all.marked.map(({ key }) => key).toSorted()).toEqual(unreadKeys.toSorted());

  const undone = await post(all.marked, { read: false });
  expect(undone.marked).toEqual(all.marked);
  expect(
    undone.data.notifications
      .filter(({ read }) => !read)
      .map(({ key }) => key)
      .toSorted(),
  ).toEqual(unreadKeys.toSorted());
});

const reminded = (from: string, to: string, repeat: "never" | "daily" = "never") => blockValues({ start: from, end: to }, reminderOf({ at: from, timed: true }, repeat));

const blockStarts = async () => (await listed()).filter((found) => found.kind === "blockStart");

test("a Block with Remind rings before it starts; its read mark holds until its next day", async () => {
  await create("blocks", { name: "Quiet", ...reminded(iso(23, 13), iso(23, 14)) });
  const series = await create("blocks", { name: "Outreach", remind: 90, ...reminded(iso(20, 13), iso(20, 14), "daily") });
  const found = await only();
  expect(found).toMatchObject({
    kind: "blockStart",
    at: "2026-11-23T11:30:00.000Z",
    record: { type: "blocks", id: series.id },
    facts: { name: "Outreach", started: false, on: "2026-11-23" },
    read: false,
  });

  expect((await request("POST", "/api/notifications/state", { timeZone: zone, items: [{ key: found.key, cause: found.cause }], read: true })).statusCode).toBe(200);
  expect((await only()).read).toBe(true);
  clock = new Date("2026-11-24T11:30:00.000Z");
  expect(await only()).toMatchObject({ cause: iso(24, 13), read: false });
});

test("Remind is set once for every day of a repeating Block; a changed day follows it at its own time and a deleted day stays quiet", async () => {
  const series = await create("blocks", { name: "Outreach", ...reminded(iso(20, 13), iso(20, 14), "daily") });
  const day = (date: string) => occurrencePath("blocks", series.id, date);
  expect((await request("PATCH", day("2026-11-23"), { scope: "day", values: { remind: 60 }, timeZone: zone })).json().message).toBe(copy.server.occurrences.wholeError(copy.records.blocks.remind));
  expect((await request("PATCH", day("2026-11-23"), { scope: "day", values: reminded(iso(23, 17), iso(23, 18)), whole: { remind: 60 }, timeZone: zone })).statusCode).toBe(200);
  expect((await request("DELETE", `${day("2026-11-24")}?scope=day&timeZone=UTC&weekStart=monday`)).statusCode).toBe(200);

  clock = new Date(iso(23, 13));
  expect(await blockStarts()).toEqual([]);
  clock = new Date(iso(23, 16));
  expect(await blockStarts()).toMatchObject([{ cause: iso(23, 17), facts: { on: "2026-11-23" } }]);
  clock = new Date(iso(24, 13));
  expect(await blockStarts()).toEqual([]);
  clock = new Date(iso(25, 12));
  expect(await blockStarts()).toMatchObject([{ cause: iso(25, 13) }]);
});

test("a Routine Block rings too, set with one Planner change that leaves its past days in place", async () => {
  const values = { name: "Outreach", color: null, start: "14:00", end: "15:00", days: [1, 2, 3, 4, 5] };
  const made = await request("POST", routinePath, { values, timeZone: zone });
  const { id, remind } = made.json().data;
  expect(remind).toBeNull();
  expect(await blockStarts()).toEqual([]);

  const changed = await request("PATCH", routineBlockPath(id), { values: { remind: 60 }, timeZone: zone });
  expect(changed.json()).toMatchObject({ data: { id, remind: 60 }, change: { label: "Remind of “Outreach” changed" } });
  expect(await blockStarts()).toMatchObject([{ cause: iso(23, 13), facts: { name: "Outreach" } }]);
});
