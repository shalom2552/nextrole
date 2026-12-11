import {
  applicationType,
  blockType,
  blockValues,
  contactType,
  copy,
  type DatedAnswer,
  datedQuery,
  dayMs,
  emptyEntityValues,
  type EntityRecord,
  type FollowUpWritten,
  followUpsPath,
  interactionType,
  noteType,
  occurrenceDeletePath,
  occurrencePath,
  organizationType,
  reminderOf,
} from "@nextrole/shared";
import { expect, test } from "vitest";
import { testId } from "../option-lists/fake-api";
import { fakeEntitiesApi, testRecord } from "./fake-api";

const lena = testRecord(1, { ...emptyEntityValues(contactType), name: "Lena Hartmann" });
const amit = testRecord(2, { ...emptyEntityValues(contactType), name: "Amit Levi" });
const acme = testRecord(3, { ...emptyEntityValues(organizationType), name: "Acme" });
const halcyon = testRecord(4, { ...emptyEntityValues(applicationType), organization: acme.id });
const interaction = (n: number, values: EntityRecord["values"]) =>
  testRecord(n, { ...emptyEntityValues(interactionType), occurredAt: "2026-11-09T14:40:00.000Z", kind: "message", direction: "outgoing", ...values });
const alone = interaction(10, { contacts: [lena.id] });
const shared = interaction(11, { kind: "call", contacts: [lena.id, amit.id] });
const viaApplication = interaction(12, { applications: [halcyon.id] });

function world() {
  return fakeEntitiesApi({
    records: structuredClone({ contacts: [lena, amit], organizations: [acme], applications: [halcyon], interactions: [alone, shared, viaApplication] }),
    fallback: async () => Response.json({}, { status: 404 }),
  });
}

async function send(api: ReturnType<typeof world>, method: string, url: string, body?: object) {
  const response = await api.fetch(url, { method, ...(body && { body: JSON.stringify(body) }) });
  return { status: response.status, body: await response.json() };
}

const idsOf = (records: readonly EntityRecord[] | undefined) => (records ?? []).map((record) => record.id);

test("a computed value or a Type outside its list is refused at its field, as the api's parser refuses it", async () => {
  const api = world();

  const named = await send(api, "POST", "/api/entities/interactions", { contacts: [lena.id], title: "Coffee" });
  const letter = await send(api, "PATCH", `/api/entities/interactions/${alone.id}`, { kind: "letter" });
  const sideways = await send(api, "PATCH", "/api/entities/interactions", { ids: [alone.id], values: { direction: "sideways" } });
  const contacted = await send(api, "PATCH", `/api/entities/contacts/${lena.id}`, { lastContact: "2026-11-01T10:00:00.000Z" });

  expect([named, letter, sideways, contacted].map(({ status, body }) => [status, Object.keys(body.errors ?? {})])).toEqual([
    [400, ["title"]],
    [400, ["kind"]],
    [400, ["direction"]],
    [400, ["lastContact"]],
  ]);
  expect(api.records.interactions).toEqual([alone, shared, viaApplication]);
});

test("a bulk edit that leaves an Interaction no link is refused at the emptied fields and writes nothing", async () => {
  const api = world();

  const response = await send(api, "PATCH", "/api/entities/interactions", { ids: [alone.id, shared.id], values: { contacts: [] } });

  expect([response.status, Object.keys(response.body.errors)]).toEqual([400, ["contacts"]]);
  expect(api.records.interactions).toEqual([alone, shared, viaApplication]);
});

test("deleting a Contact deletes the Interactions only it was linked to and drops it from the rest", async () => {
  const api = world();

  expect((await send(api, "DELETE", `/api/entities/contacts/${lena.id}`)).status).toBe(200);

  expect(idsOf(api.records.interactions)).toEqual([shared.id, viaApplication.id]);
  expect(api.records.interactions?.[0]?.values.contacts).toEqual([amit.id]);
});

test("a bulk delete of an Organization takes its Applications and the Interactions linked only to them", async () => {
  const api = world();

  expect((await send(api, "POST", "/api/entities/organizations/delete", { ids: [acme.id] })).status).toBe(200);

  expect(idsOf(api.records.applications)).toEqual([]);
  expect(idsOf(api.records.interactions)).toEqual([alone.id, shared.id]);
});

test("a type no Interaction links to has no timeline route", async () => {
  const api = world();

  expect((await send(api, "GET", `/api/entities/interactions/${alone.id}/interactions`)).body).toEqual({});
});

test("an Application's Applied is read from its history: when it first left an open Stage after the latest open one", async () => {
  const wishlist = testId(90);
  const applied = testId(91);
  const stages = [
    { id: wishlist, name: "Wishlist", position: 0, color: "gray", extras: { category: "open" } },
    { id: applied, name: "Applied", position: 1, color: "gray", extras: { category: "active" } },
  ];
  const api = fakeEntitiesApi({
    records: structuredClone({ organizations: [acme], applications: [{ ...halcyon, values: { ...halcyon.values, stage: applied } }] }),
    fallback: async () => Response.json({}, { status: 404 }),
    lists: { stages },
    stageHistory: {
      [halcyon.id]: [
        { id: "e2", stageId: applied, enteredAt: "2026-11-04T09:00:00.000Z" },
        { id: "e1", stageId: wishlist, enteredAt: "2026-11-01T09:00:00.000Z" },
      ],
    },
  });

  expect((await send(api, "GET", `/api/entities/applications/${halcyon.id}`)).body.values.applied).toBe("2026-11-04T09:00:00.000Z");
  const moved = await send(api, "PATCH", `/api/entities/applications/${halcyon.id}`, { stage: wishlist });
  expect(moved.body.data.values.applied).toBeNull();
  const bulk = await send(api, "PATCH", "/api/entities/applications", { ids: [halcyon.id], values: { stage: applied } });
  expect(bulk.body.data[0].values.applied).toEqual(expect.any(String));
});

test("a Follow-Up is answered as the api stores it, and one with a note but no date is refused at its field", async () => {
  const api = world();

  const set = await send(api, "PATCH", `/api/entities/contacts/${lena.id}`, { followUp: { at: "2026-11-26T15:30:00+01:00", timed: true, note: " Ask " } });
  const refused = await send(api, "PATCH", `/api/entities/contacts/${lena.id}`, { followUp: { at: null, timed: false, note: "Ask" } });

  expect(set.body.data.values.followUp).toEqual({ at: "2026-11-26T14:30:00.000Z", timed: true, note: "Ask" });
  expect([refused.status, Object.keys(refused.body.errors)]).toEqual([400, ["followUp"]]);
  expect((await send(api, "GET", `/api/entities/contacts/${lena.id}`)).body.values.followUp).toEqual(set.body.data.values.followUp);
});

test("Follow-Ups set on a Contact and an Application at once are one change, and a bad set is refused as the api refuses it", async () => {
  const api = world();
  const followUp = { at: "2026-11-26T14:30:00.000Z", timed: true, note: "Ask" };
  const records = [
    { type: "applications", id: halcyon.id },
    { type: "contacts", id: lena.id },
  ];

  const set = await send(api, "PATCH", followUpsPath, { records, followUp });
  const again = await send(api, "PATCH", followUpsPath, { records, followUp });
  const refused = await send(api, "PATCH", followUpsPath, { records: [{ type: "organizations", id: acme.id }], followUp: null });
  const badFollowUp = await send(api, "PATCH", followUpsPath, { records, followUp: { at: "soon", timed: false, note: null } });

  expect(set.body.data.map(({ type, record }: FollowUpWritten) => [type, record.id, record.values.followUp])).toEqual([
    ["contacts", lena.id, followUp],
    ["applications", halcyon.id, followUp],
  ]);
  expect(set.body.change.label).toBe(copy.changes.followUpWith(["Acme", "Lena Hartmann"], 0, "set"));
  expect(again.body.change).toBeNull();
  expect([refused.status, refused.body]).toEqual([400, { message: copy.server.followUps.noFollowUpError(copy.terms.organization) }]);
  expect([badFollowUp.status, Object.keys(badFollowUp.body)]).toEqual([400, ["message", "errors"]]);
  expect(Object.keys(badFollowUp.body.errors)).toEqual(["followUp"]);
  expect((await send(api, "GET", `/api/entities/applications/${halcyon.id}`)).body.values.followUp).toEqual(followUp);
});

test("Needs You is worked out by the shared rule, and a log clears the Follow-Ups of its records as the api does", async () => {
  const wishlist = testId(90);
  const daysAgo = (days: number) => new Date(Date.now() - days * dayMs).toISOString();
  const due = { at: daysAgo(1), timed: false, note: "Ask" };
  const api = fakeEntitiesApi({
    records: structuredClone({
      contacts: [{ ...lena, values: { ...lena.values, followUp: due } }, amit],
      organizations: [acme],
      applications: [{ ...halcyon, values: { ...halcyon.values, stage: wishlist } }],
      interactions: [interaction(13, { direction: "incoming", contacts: [amit.id], occurredAt: daysAgo(30) })],
    }),
    fallback: async () => Response.json({}, { status: 404 }),
    lists: { stages: [{ id: wishlist, name: "Wishlist", position: 0, color: "gray", extras: { category: "open" } }] },
  });
  const waiting = async (slug: string, id: string) => (await send(api, "GET", `/api/entities/${slug}/${id}`)).body.values.waiting;
  expect(Object.hasOwn((await send(api, "GET", `/api/entities/contacts/${lena.id}`)).body.values, "waiting")).toBe(false);
  expect(await waiting("applications", halcyon.id)).toBeNull();

  const planned = await send(api, "POST", "/api/entities/interactions", { contacts: [lena.id], occurredAt: daysAgo(-2) });
  expect(planned.body.clearedFollowUps).toEqual([]);

  const logged = await send(api, "POST", "/api/entities/interactions", { contacts: [lena.id, amit.id], applications: [halcyon.id] });
  expect(logged.body.clearedFollowUps).toEqual([{ type: "contacts", id: lena.id, followUp: due }]);
  expect(await waiting("applications", halcyon.id)).toBeNull();
});

test("Quiet in the fake reads its Quiet After setting, a planned Interaction holds it off, and a clear moves Updated", async () => {
  const daysAgo = (days: number) => new Date(Date.now() - days * dayMs).toISOString();
  const settings: Record<string, unknown> = {};
  const api = fakeEntitiesApi({
    records: structuredClone({
      contacts: [{ ...lena, values: { ...lena.values, followUp: { at: daysAgo(1), timed: false, note: null } } }],
      organizations: [acme],
      applications: [halcyon],
      interactions: [interaction(13, { direction: "outgoing", applications: [halcyon.id], occurredAt: daysAgo(10) })],
    }),
    fallback: async () => Response.json({}, { status: 404 }),
    settings,
  });
  const read = async (slug: string, id: string) => (await send(api, "GET", `/api/entities/${slug}/${id}`)).body;
  expect((await read("applications", halcyon.id)).values.waiting).toBe("quiet");

  settings.quietDays = 14;
  expect((await read("applications", halcyon.id)).values.waiting).toBeNull();

  settings.quietDays = 7;
  await send(api, "POST", "/api/entities/interactions", { applications: [halcyon.id], occurredAt: daysAgo(-2) });
  expect((await read("applications", halcyon.id)).values.waiting).toBeNull();

  await send(api, "POST", "/api/entities/interactions", { contacts: [lena.id] });
  expect((await read("contacts", lena.id)).updatedAt > lena.updatedAt).toBe(true);
});

test("the fake's Note Reminders follow the shared rules: a stored Done on a repeating one still notifies, and a written Reminder writes State Open", async () => {
  const on = (repeat: string) => ({ at: "2026-11-01T00:00:00.000Z", timed: false, repeat, days: [], anchor: null });
  const api = fakeEntitiesApi({
    records: structuredClone({
      notes: [
        testRecord(20, { ...emptyEntityValues(noteType), reminder: on("weekly"), title: "Weekly review", state: "done" }),
        testRecord(21, { ...emptyEntityValues(noteType), reminder: on("never"), title: "Booked", state: "done" }),
      ],
    }),
    fallback: async () => Response.json({}, { status: 404 }),
  });
  const titles = async () =>
    ((await send(api, "GET", "/api/notifications?timeZone=UTC")).body.notifications as { kind: string; facts: { title: string } }[]).flatMap((found) =>
      found.kind === "reminderDue" ? [found.facts.title] : [],
    );
  expect(await titles()).toEqual(["Weekly review"]);

  const repeated = await send(api, "PATCH", `/api/entities/notes/${testId(21)}`, { reminder: on("daily") });
  expect(repeated.body.data.values).toMatchObject({ reminder: on("daily"), state: "open" });
  expect((await titles()).toSorted()).toEqual(["Booked", "Weekly review"]);
});

test("one day of a series changes and the days after it go as the api does it, and the dated read shows both", async () => {
  const at = (day: string, time: string) => `${day}T${time}:00.000Z`;
  const rule = reminderOf({ at: at("2030-01-07", "09:00"), timed: true }, "weekly", { days: [1, 2, 3, 4, 5] });
  const series = testRecord(20, { ...emptyEntityValues(blockType), name: "Outreach", ...blockValues({ start: at("2030-01-07", "09:00"), end: at("2030-01-07", "10:00") }, rule) });
  const api = fakeEntitiesApi({ records: structuredClone({ blocks: [series] }), fallback: async () => Response.json({}, { status: 404 }) });
  const week = async () => {
    const answer: DatedAnswer = await (await api.fetch(datedQuery({ from: "2030-01-07", to: "2030-01-13", timeZone: "UTC", weekStart: "monday" }))).json();
    return answer.items.map((item) => `${item.day} ${item.at?.slice(11, 16)} ${item.title}`);
  };

  const moved = await send(api, "PATCH", occurrencePath("blocks", series.id, "2030-01-08"), {
    scope: "day",
    values: blockValues({ start: at("2030-01-08", "11:00"), end: at("2030-01-08", "12:00") }),
    timeZone: "UTC",
  });
  expect(moved.body.change.label).toBe("Block “Outreach” on Jan 8 changed");
  const ended = await send(api, "DELETE", occurrenceDeletePath("blocks", series.id, "2030-01-10", "after", "UTC", "monday"));
  expect(ended.body.data.values.start.until).toBe("2030-01-09");
  expect(await week()).toEqual(["2030-01-07 09:00 Outreach", "2030-01-08 11:00 Outreach", "2030-01-09 09:00 Outreach"]);

  const sunday = await send(api, "PATCH", occurrencePath("blocks", series.id, "2030-01-06"), { scope: "day", values: { name: "Calls" }, timeZone: "UTC" });
  expect(sunday).toEqual({ status: 400, body: { message: copy.server.occurrences.notOccurrenceError } });
});
