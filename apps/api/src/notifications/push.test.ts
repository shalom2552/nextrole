import { copy, dayMs, dayOnlyAt, type EntityRecord, exportPath, importPath, type PushMessage, pushBundleTag, pushInboxUrl, zonedInstant } from "@nextrole/shared";
import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import { contacts, notes, notificationStates, pushConfig, pushDeliveries, pushSubscriptions, settings } from "../db/schema.js";
import { withoutJournal } from "../journal/journal.js";
import { countStatements, createTestApp, type TestApp } from "../test-app.js";
import type { PushSender, PushSendResult, PushTarget, VapidKeys } from "./push-sender.js";

const validP256dh = Buffer.alloc(65, 7).toString("base64url");
const validAuth = Buffer.alloc(16, 9).toString("base64url");
const phoneEndpoint = "https://push.example.test/devices/phone";
const desktopEndpoint = "https://push.example.test/devices/desktop";
const zone = "Europe/Berlin";

let testApp: TestApp;
let clock: Date;
let sent: { target: PushTarget; message: PushMessage; vapid: VapidKeys }[] = [];
let beforeSend: ((target: PushTarget) => Promise<void>) | null = null;
let nextResult: ((target: PushTarget, message: PushMessage) => PushSendResult) | null = null;

const fakeSender: PushSender = {
  generateKeys: () => ({
    publicKey: Buffer.alloc(65, 1).toString("base64url"),
    privateKey: Buffer.alloc(32, 2).toString("base64url"),
    subject: "mailto:notifications@nextrole.local",
  }),
  async send(target, message, vapid) {
    await beforeSend?.(target);
    const result = nextResult ? nextResult(target, message) : ({ ok: true } as const);
    if (result.ok) sent.push({ target, message, vapid });
    return result;
  },
};

beforeAll(async () => {
  testApp = await createTestApp({ now: () => clock, pushSender: fakeSender });
});

afterAll(async () => {
  await testApp.close();
});

beforeEach(async () => {
  clock = new Date(zonedInstant("2026-11-24", "07:00", zone));
  sent = [];
  nextResult = null;
  beforeSend = null;
  await withoutJournal(testApp.database.db, async (tx) => {
    await tx.delete(contacts);
    await tx.delete(notes);
    await tx.delete(settings);
    await tx.delete(notificationStates);
    await tx.delete(pushDeliveries);
    await tx.delete(pushSubscriptions);
    await tx.delete(pushConfig);
    await tx.insert(settings).values({ notifyDigest: false });
  });
});

function request(method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE", url: string, payload?: object) {
  return testApp.app.inject({ method, url, payload });
}

async function create(slug: string, values: object): Promise<EntityRecord> {
  const response = await request("POST", `/api/entities/${slug}`, values);
  expect(response.statusCode, response.body).toBe(200);
  return response.json().data;
}

function subscribe(endpoint = phoneEndpoint, timeZone = zone) {
  return request("PUT", "/api/push/subscriptions", {
    endpoint,
    keys: { p256dh: validP256dh, auth: validAuth },
    timeZone,
  });
}

const dispatch = () => testApp.app.pushDispatcher.dispatch();

test("generates and reuses one VAPID public key", async () => {
  const first = await request("GET", "/api/push/key");
  const second = await request("GET", "/api/push/key");
  expect(first.statusCode).toBe(200);
  expect(second.statusCode).toBe(200);
  expect(first.json().publicKey).toBe(second.json().publicKey);
  expect(first.json().publicKey.length).toBeGreaterThan(20);
});

test("validates subscription endpoint, keys, and timeZone", async () => {
  const cases: [object, string][] = [
    [{ endpoint: "http://push.example.test/insecure", keys: { p256dh: validP256dh, auth: validAuth }, timeZone: zone }, copy.server.push.endpointError],
    [{ endpoint: "https://localhost/sub", keys: { p256dh: validP256dh, auth: validAuth }, timeZone: zone }, copy.server.push.endpointError],
    [{ endpoint: "https://127.0.0.1/sub", keys: { p256dh: validP256dh, auth: validAuth }, timeZone: zone }, copy.server.push.endpointError],
    [{ endpoint: `https://push.example.test/${"a".repeat(2050)}`, keys: { p256dh: validP256dh, auth: validAuth }, timeZone: zone }, copy.server.push.endpointTooLongError],
    [{ endpoint: phoneEndpoint, keys: "bad", timeZone: zone }, copy.server.push.keysError],
    [{ endpoint: phoneEndpoint, keys: { p256dh: "short", auth: validAuth }, timeZone: zone }, copy.server.push.p256dhError],
    [{ endpoint: phoneEndpoint, keys: { p256dh: validP256dh, auth: "short" }, timeZone: zone }, copy.server.push.authError],
    [{ endpoint: phoneEndpoint, keys: { p256dh: validP256dh, auth: validAuth }, timeZone: "Mars/Phobos" }, copy.server.fields.timeZoneError("Mars/Phobos")],
  ];

  for (const [payload, message] of cases) {
    const response = await request("PUT", "/api/push/subscriptions", payload);
    expect(response.statusCode).toBe(400);
    expect(response.json().message).toBe(message);
  }
});

test("subscribing and unsubscribing one device leaves other devices subscribed", async () => {
  expect((await request("POST", "/api/push/status", { endpoint: phoneEndpoint })).json()).toEqual({ subscribed: false });

  expect((await subscribe(phoneEndpoint)).statusCode).toBe(200);
  expect((await subscribe(desktopEndpoint)).statusCode).toBe(200);
  expect((await request("POST", "/api/push/status", { endpoint: phoneEndpoint })).json()).toEqual({ subscribed: true });
  expect((await request("POST", "/api/push/status", { endpoint: desktopEndpoint })).json()).toEqual({ subscribed: true });

  expect((await request("DELETE", "/api/push/subscriptions", { endpoint: phoneEndpoint })).json()).toEqual({ subscribed: false });
  expect((await request("POST", "/api/push/status", { endpoint: phoneEndpoint })).json()).toEqual({ subscribed: false });
  expect((await request("POST", "/api/push/status", { endpoint: desktopEndpoint })).json()).toEqual({ subscribed: true });
});

test("enabling push on a device does not flood already-due notifications", async () => {
  const past = zonedInstant("2026-11-24", "06:30", zone);
  await create("contacts", { name: "Ada", followUp: { at: past, timed: true, note: null } });

  expect((await subscribe(phoneEndpoint)).statusCode).toBe(200);
  const result = await dispatch();
  expect(result.sent).toBe(0);
  expect(sent).toHaveLength(0);
});

test("timed notifications push once at due time; day-only notifications wait until Digest Time", async () => {
  expect((await subscribe(phoneEndpoint)).statusCode).toBe(200);

  const timedAt = zonedInstant("2026-11-24", "07:30", zone);
  const timedContact = await create("contacts", { name: "Grace", followUp: { at: timedAt, timed: true, note: "Send portfolio" } });
  const dayOnlyContact = await create("contacts", { name: "Linus", followUp: { at: dayOnlyAt("2026-11-24"), timed: false, note: null } });

  expect((await dispatch()).sent).toBe(0);

  clock = new Date(timedAt);
  const first = await dispatch();
  expect(first.sent).toBe(1);
  expect(sent).toHaveLength(1);
  expect(sent[0]?.message).toMatchObject({
    title: copy.app.notifications.followUpDue.title("Grace"),
    url: `/contacts/${timedContact.id}`,
    tag: `followUpDue:contacts:${timedContact.id}`,
    unread: 2,
  });
  expect(first.next).toBe(zonedInstant("2026-11-24", "08:30", zone));

  expect((await dispatch()).sent).toBe(0);

  clock = new Date(zonedInstant("2026-11-24", "08:30", zone));
  const second = await dispatch();
  expect(second.sent).toBe(1);
  expect(sent).toHaveLength(2);
  expect(sent[1]?.message).toMatchObject({
    title: copy.app.notifications.followUpDue.title("Linus"),
    url: `/contacts/${dayOnlyContact.id}`,
  });
});

test("kinds turned off in settings and read or dismissed notifications send nothing", async () => {
  expect((await subscribe(phoneEndpoint)).statusCode).toBe(200);
  const due = zonedInstant("2026-11-24", "07:15", zone);
  const readContact = await create("contacts", { name: "Read One", followUp: { at: due, timed: true, note: null } });
  await create("notes", { title: "Disabled Reminder", reminder: { at: due, timed: true } });

  expect((await request("PATCH", "/api/settings", { notifyReminderDue: false })).statusCode).toBe(200);

  clock = new Date(due);
  expect(
    (
      await request("POST", "/api/notifications/state", {
        timeZone: zone,
        items: [{ key: `followUpDue:contacts:${readContact.id}`, cause: due }],
        read: true,
      })
    ).statusCode,
  ).toBe(200);

  expect((await dispatch()).sent).toBe(0);
  expect(sent).toHaveLength(0);
});

test("more than three notifications due at once bundle into one summary opening the inbox", async () => {
  expect((await subscribe(phoneEndpoint)).statusCode).toBe(200);
  const due = zonedInstant("2026-11-24", "07:30", zone);
  for (let i = 1; i <= 4; i++) await create("contacts", { name: `Person ${i}`, followUp: { at: due, timed: true, note: null } });

  clock = new Date(due);
  const result = await dispatch();
  expect(result.sent).toBe(1);
  expect(sent).toHaveLength(1);
  expect(sent[0]?.message).toMatchObject({
    title: copy.app.notifications.push.bundleTitle(4),
    tag: pushBundleTag,
    url: pushInboxUrl,
    unread: 4,
  });

  expect((await dispatch()).sent).toBe(0);
});

test("removes stale subscriptions on 410 Gone and retries transient failures without marking delivered", async () => {
  expect((await subscribe(phoneEndpoint)).statusCode).toBe(200);
  expect((await subscribe(desktopEndpoint)).statusCode).toBe(200);
  const due = zonedInstant("2026-11-24", "07:30", zone);
  await create("contacts", { name: "Ada", followUp: { at: due, timed: true, note: null } });

  clock = new Date(due);
  nextResult = (target) => (target.endpoint === phoneEndpoint ? { ok: false, gone: true, error: new Error("gone") } : { ok: false, gone: false, error: new Error("busy") });
  expect((await dispatch()).sent).toBe(0);

  expect((await request("POST", "/api/push/status", { endpoint: phoneEndpoint })).json()).toEqual({ subscribed: false });
  expect((await request("POST", "/api/push/status", { endpoint: desktopEndpoint })).json()).toEqual({ subscribed: true });

  nextResult = null;
  expect((await dispatch()).sent).toBe(0);
  clock = new Date(clock.getTime() + 60_000);
  expect((await dispatch()).sent).toBe(1);
  expect(sent).toHaveLength(1);
  expect(sent[0]?.target.endpoint).toBe(desktopEndpoint);
});

test("a long outage keeps every device, tries less often, and sends once it is over", async () => {
  expect((await subscribe(phoneEndpoint)).statusCode).toBe(200);
  const due = zonedInstant("2026-11-24", "07:30", zone);
  await create("contacts", { name: "Ada", followUp: { at: due, timed: true, note: null } });

  let tries = 0;
  nextResult = () => {
    tries++;
    return { ok: false, gone: false, error: new Error("unreachable") };
  };
  clock = new Date(due);
  for (let minute = 0; minute < 180; minute++) {
    await dispatch();
    clock = new Date(clock.getTime() + 60_000);
  }
  expect(tries).toBeLessThan(12);
  expect((await request("POST", "/api/push/status", { endpoint: phoneEndpoint })).json()).toEqual({ subscribed: true });

  nextResult = null;
  clock = new Date(clock.getTime() + 60 * 60_000);
  expect((await dispatch()).sent).toBe(1);
});

test("waits as long as the push service asks", async () => {
  expect((await subscribe(phoneEndpoint)).statusCode).toBe(200);
  const due = zonedInstant("2026-11-24", "07:30", zone);
  await create("contacts", { name: "Ada", followUp: { at: due, timed: true, note: null } });
  clock = new Date(due);
  nextResult = () => ({ ok: false, gone: false, retryAfterMs: 10 * 60_000, error: new Error("busy") });
  await dispatch();
  nextResult = null;
  clock = new Date(clock.getTime() + 9 * 60_000);
  expect((await dispatch()).sent).toBe(0);
  clock = new Date(clock.getTime() + 60_000);
  expect((await dispatch()).sent).toBe(1);
});

test("a device removed while it is being sent to does not make the others ring twice", async () => {
  expect((await subscribe(phoneEndpoint)).statusCode).toBe(200);
  expect((await subscribe(desktopEndpoint)).statusCode).toBe(200);
  const due = zonedInstant("2026-11-24", "07:30", zone);
  await create("contacts", { name: "Ada", followUp: { at: due, timed: true, note: null } });
  clock = new Date(due);
  beforeSend = async (target) => {
    if (target.endpoint === phoneEndpoint) await request("DELETE", "/api/push/subscriptions", { endpoint: phoneEndpoint });
  };
  await dispatch();
  expect(sent.filter(({ target }) => target.endpoint === desktopEndpoint)).toHaveLength(1);
  expect((await dispatch()).sent).toBe(0);
});

test("two servers on one database send each notification once", async () => {
  expect((await subscribe(phoneEndpoint)).statusCode).toBe(200);
  const due = zonedInstant("2026-11-24", "07:30", zone);
  await create("contacts", { name: "Ada", followUp: { at: due, timed: true, note: null } });
  clock = new Date(due);
  beforeSend = async () => {
    beforeSend = null;
    await dispatch();
  };
  await dispatch();
  expect(sent).toHaveLength(1);
});

test("still-due unread notifications do not re-push after 30 days", async () => {
  expect((await subscribe(phoneEndpoint)).statusCode).toBe(200);
  const due = zonedInstant("2026-11-24", "07:30", zone);
  await create("contacts", { name: "Ada", followUp: { at: due, timed: true, note: null } });

  clock = new Date(due);
  expect((await dispatch()).sent).toBe(1);

  clock = new Date(Date.parse(due) + 35 * dayMs);
  expect((await dispatch()).sent).toBe(0);
});

test("importing data does not flood existing subscribed devices with old due items", async () => {
  const past = zonedInstant("2026-11-24", "06:30", zone);
  await create("contacts", { name: "Ada", followUp: { at: past, timed: true, note: null } });
  const exported = (await request("GET", exportPath)).json();

  expect((await subscribe(phoneEndpoint)).statusCode).toBe(200);
  expect((await request("POST", importPath, exported)).statusCode).toBe(200);

  expect((await dispatch()).sent).toBe(0);
  expect(sent).toHaveLength(0);
});

test("a dispatch runs as many statements for thirty due records as for five", async () => {
  expect((await subscribe(phoneEndpoint)).statusCode).toBe(200);
  const due = zonedInstant("2026-11-24", "07:30", zone);
  const dispatchWith = async (records: number) => {
    for (let index = 0; index < records; index++) await create("contacts", { name: `${clock.toISOString()} ${index}`, followUp: { at: due, timed: true, note: null } });
    clock = new Date(due);
    return countStatements(async () => {
      await dispatch();
      return { statusCode: 200 };
    });
  };
  await dispatchWith(1);
  const few = await dispatchWith(5);
  expect(await dispatchWith(30)).toBe(few);
});
