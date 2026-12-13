import { blockValues, copy, type CustomFieldDefinition, type DatedAnswer, type DatedRange, datedQuery, defineEntityType, type EntityRecord } from "@nextrole/shared";
import Fastify from "fastify";
import { afterAll, beforeAll, beforeEach, describe, expect, test } from "vitest";
import { applications, blocks, contacts, interactions, notes, organizations, recordLinks, tasks } from "../db/schema.js";
import { relatedRecords } from "../entities/registration.js";
import { entityTables } from "../entities/table.js";
import { withoutJournal } from "../journal/journal.js";
import { apiOptionListParts } from "../option-lists/parts.js";
import { countStatements, createTestApp, optionNamed, type TestApp } from "../test-app.js";
import { createRecordLinks } from "../record-links/store.js";
import { datedRoutes } from "./dated.js";

const shiftType = defineEntityType({
  slug: "desk-shifts",
  labels: { title: { one: "Shift", many: "Shifts" }, sentence: { one: "shift", many: "shifts" } },
  titleField: "name",
  fields: [
    { key: "name", label: "Name", kind: "text" },
    { key: "closes", label: "Closes", kind: "date", role: "due" },
  ],
  searchable: ["name"],
  recordPage: { facts: [] },
  capabilities: { taggable: false, linkable: false, inNav: false, savedViews: false },
});
const shifts = { type: shiftType, ...entityTables(shiftType, apiOptionListParts) };

let testApp: TestApp;
let deadline: CustomFieldDefinition;

const week: DatedRange = { from: "2026-12-07", to: "2026-12-13", timeZone: "UTC", weekStart: "monday" };
const at = (day: number, time = "12:00") => `2026-12-${String(day).padStart(2, "0")}T${time}:00.000Z`;

beforeAll(async () => {
  testApp = await createTestApp({ schema: { deskShifts: shifts.table }, now: () => new Date("2026-12-06T12:00:00.000Z") });
  const fields: CustomFieldDefinition[] = (await inject("GET", "/api/custom-fields?entityType=applications")).json();
  const found = fields.find((field) => field.label === "Deadline");
  if (!found) throw new Error("no starter Deadline");
  deadline = found;
});

afterAll(async () => {
  await testApp.close();
});

beforeEach(async () => {
  await withoutJournal(testApp.database.db, async (tx) => {
    await tx.delete(interactions);
    await tx.delete(applications);
    await tx.delete(organizations);
    await tx.delete(contacts);
    await tx.delete(notes);
    await tx.delete(blocks);
    await tx.delete(tasks);
    await tx.delete(recordLinks);
    await tx.delete(shifts.table);
  });
});

function inject(method: "GET" | "POST" | "PATCH" | "DELETE", url: string, payload?: object) {
  return testApp.app.inject({ method, url, payload });
}

async function create(slug: string, values: object): Promise<EntityRecord> {
  const response = await inject("POST", `/api/entities/${slug}`, values);
  expect(response.statusCode, response.body).toBe(200);
  return response.json().data;
}

async function dated(range: DatedRange = week): Promise<DatedAnswer> {
  const response = await inject("GET", datedQuery(range));
  expect(response.statusCode, response.body).toBe(200);
  return response.json();
}

const lines = async (range?: DatedRange) =>
  (await dated(range)).items.map((item) => `${item.day} ${item.at?.slice(11, 16) ?? "--:--"} ${item.type}.${item.field === deadline.id ? "deadline" : item.field} ${item.title}`);

const when = (on: string, timed: boolean, more: object = {}) => ({ at: on, timed, ...more });

async function application(name: string, values: object) {
  const { id } = await create("organizations", { name });
  return create("applications", { organization: id, ...values });
}

test("a week answers every dated value of every type with a role, in order, past and done ones too, and nothing the day before or after", async () => {
  await application("Acme", { followUp: when(at(8, "14:30"), true), [deadline.id]: "2026-12-10" });
  await application("Bolt", { followUp: when(at(6, "00:00"), false), [deadline.id]: "2026-12-14" });
  const dana = await create("contacts", { name: "Dana", followUp: when(at(11, "00:00"), false) });
  await create("notes", { title: "Rent", reminder: when(at(12, "00:00"), false) });
  await create("notes", { title: "Send CV", reminder: when(at(9, "09:00"), true), state: "done" });
  await create("notes", { title: "Standup", reminder: when("2026-11-02T09:15:00.000Z", true, { repeat: "daily" }) });
  await create("notes", { title: "Gym", reminder: when("2026-11-03T00:00:00.000Z", false, { repeat: "weekly", days: [2, 4] }) });
  await create("notes", { title: "Later", reminder: when(at(14, "00:00"), false) });
  await create("notes", { title: "Ideas" });
  const call = await create("interactions", { kind: "call", direction: "outgoing", occurredAt: at(7, "10:00"), contacts: [dana.id] });
  const meeting = await create("interactions", { kind: "meeting", direction: "outgoing", occurredAt: at(13, "23:59"), contacts: [dana.id] });
  await create("interactions", { kind: "message", direction: "incoming", occurredAt: "2026-12-06T23:59:00.000Z", contacts: [dana.id] });
  await create("interactions", { kind: "message", direction: "incoming", occurredAt: at(14, "00:00"), contacts: [dana.id] });

  expect(await lines()).toEqual([
    `2026-12-07 09:15 notes.reminder Standup`,
    `2026-12-07 10:00 interactions.occurredAt ${call.values.title}`,
    `2026-12-08 --:-- notes.reminder Gym`,
    `2026-12-08 09:15 notes.reminder Standup`,
    `2026-12-08 14:30 applications.followUp Acme`,
    `2026-12-09 09:00 notes.reminder Send CV`,
    `2026-12-09 09:15 notes.reminder Standup`,
    `2026-12-10 --:-- applications.deadline Acme`,
    `2026-12-10 --:-- notes.reminder Gym`,
    `2026-12-10 09:15 notes.reminder Standup`,
    `2026-12-11 --:-- contacts.followUp Dana`,
    `2026-12-11 09:15 notes.reminder Standup`,
    `2026-12-12 --:-- notes.reminder Rent`,
    `2026-12-12 09:15 notes.reminder Standup`,
    `2026-12-13 09:15 notes.reminder Standup`,
    `2026-12-13 23:59 interactions.occurredAt ${meeting.values.title}`,
  ]);
  expect((await dated()).more).toEqual({});
});

test("a Block answers its start, end and color, and a Note its color", async () => {
  const teal = await optionNamed(testApp, "palette", copy.starter.options.palette.teal);
  const outreach = await create("blocks", { name: "Outreach", ...blockValues({ start: at(8, "09:00"), end: at(8, "10:30") }), color: teal });
  await create("blocks", { name: "Calls", ...blockValues({ start: at(9, "23:00"), end: at(10, "01:00") }) });
  await create("notes", { title: "Rent", reminder: when(at(12, "08:00"), true), color: teal });

  expect((await dated()).items).toEqual([
    { type: "blocks", id: outreach.id, title: "Outreach", field: "start", day: "2026-12-08", at: at(8, "09:00"), end: at(8, "10:30"), color: teal, made: outreach.createdAt },
    expect.objectContaining({ title: "Calls", day: "2026-12-09", at: at(9, "23:00"), end: at(10, "01:00"), color: null }),
    expect.objectContaining({ type: "notes", title: "Rent", color: teal }),
  ]);
});

test("a Block crossing into the range from the day before answers on its first day, also cut per day over 7 days; one ending as the range starts or archived does not", async () => {
  const overnight = (name: string, end = at(7, "01:30")) => create("blocks", { name, ...blockValues({ start: at(6, "22:00"), end }) });
  await overnight("Late");
  await overnight("Done", at(7, "00:00"));
  await create("blocks", { name: "Before", ...blockValues({ start: at(5, "22:00"), end: at(6, "23:00") }) });
  const gone = await overnight("Gone");
  expect((await inject("POST", `/api/entities/blocks/${gone.id}/archive`)).statusCode).toBe(200);

  expect(await lines()).toEqual(["2026-12-07 22:00 blocks.start Late"]);

  for (const name of ["Late 2", "Late 3", "Late 4"]) await overnight(name);
  const month = await dated({ from: "2026-12-07", to: "2027-01-17", timeZone: "UTC", weekStart: "monday" });
  expect(month.items.map((item) => item.day)).toEqual(["2026-12-07", "2026-12-07", "2026-12-07"]);
  expect(month.more).toEqual({ "2026-12-07": 1 });
});

describe("a series", () => {
  const weekdays = { repeat: "weekly", days: [1, 2, 3, 4, 5] };
  const series = (name: string, start: string, end: string, rule: object = weekdays) => create("blocks", { name, start: when(start, true, rule), end });
  const part = (name: string, of: EntityRecord, seriesDay: string, start: string, end: string, skipped = false) =>
    create("blocks", { name, ...blockValues({ start, end }), series: of.id, seriesDay, skipped });
  const pieces = async (range?: DatedRange) => {
    const { items } = await dated(range);
    const names = new Map(items.map((item) => [item.id, item.title]));
    return items.map((item) => [item.day, item.at?.slice(11, 16), item.title, item.occurrence, item.series && `of ${names.get(item.series) ?? item.series}`].filter(Boolean).join(" "));
  };

  test("draws each of its days, a changed day in its place, nothing on a skipped day, and hides a day moved to another week", async () => {
    const outreach = await series("Outreach", "2026-11-02T09:00:00.000Z", "2026-11-02T10:00:00.000Z");
    await part("Outreach late", outreach, "2026-12-08", at(8, "11:00"), at(8, "12:00"));
    await part("Outreach", outreach, "2026-12-09", at(9, "09:00"), at(9, "10:00"), true);
    await part("Outreach moved", outreach, "2026-12-10", at(15, "11:00"), at(15, "12:00"));
    await part("Outreach early", outreach, "2026-12-14", at(11, "07:00"), at(11, "08:00"));

    expect(await pieces()).toEqual([
      "2026-12-07 09:00 Outreach 2026-12-07",
      "2026-12-08 11:00 Outreach late 2026-12-08 of Outreach",
      "2026-12-11 07:00 Outreach early 2026-12-14 of Outreach",
      "2026-12-11 09:00 Outreach 2026-12-11",
    ]);
    expect(await pieces({ ...week, from: "2026-12-14", to: "2026-12-15" })).toEqual(["2026-12-15 09:00 Outreach 2026-12-15", "2026-12-15 11:00 Outreach moved 2026-12-10 of Outreach"]);
  });

  test("an ended series stops after its end day, and its last piece over midnight still draws on the next day", async () => {
    await series("Ended", "2026-11-02T09:00:00.000Z", "2026-11-02T10:00:00.000Z", { ...weekdays, until: "2026-12-04" });
    await series("Ending", "2026-11-02T09:00:00.000Z", "2026-11-02T10:00:00.000Z", { ...weekdays, until: "2026-12-08" });
    await series("Night", "2026-11-01T23:00:00.000Z", "2026-11-02T00:30:00.000Z", { repeat: "daily", until: "2026-12-06" });

    expect(await pieces()).toEqual(["2026-12-07 23:00 Night 2026-12-06", "2026-12-07 09:00 Ending 2026-12-07", "2026-12-08 09:00 Ending 2026-12-08"]);
  });

  test("every 2 weeks counts weeks from the week start asked for", async () => {
    await series("Fortnight", "2026-11-29T09:00:00.000Z", "2026-11-29T10:00:00.000Z", { repeat: "weekly", days: [0, 1], every: 2 });
    const days = async (weekStart: DatedRange["weekStart"]) => (await dated({ ...week, from: "2026-12-13", to: "2026-12-14", weekStart })).items.map((item) => item.day);

    expect(await days("sunday")).toEqual(["2026-12-13", "2026-12-14"]);
    expect(await days("monday")).toEqual(["2026-12-13"]);
  });

  test("a week with series and their parts takes as many statements as one with one-time Blocks", async () => {
    const read = () => inject("GET", datedQuery(week));
    await create("blocks", { name: "Once", ...blockValues({ start: at(8, "09:00"), end: at(8, "10:00") }) });
    const plain = await countStatements(read);

    for (let n = 0; n < 5; n++) {
      const each = await series(`Series ${n}`, "2026-11-02T09:00:00.000Z", "2026-11-02T10:00:00.000Z");
      for (const day of [8, 9, 10]) await part(`Part ${n}`, each, `2026-12-${String(day).padStart(2, "0")}`, at(day, "11:00"), at(day, "12:00"), day === 9);
    }
    expect(await countStatements(read)).toBe(plain);
    expect((await dated()).items).toHaveLength(1 + 5 * 4);
  });
});

test("an item names its record as one line, so two Applications at one Organization read apart", async () => {
  const { id } = await create("organizations", { name: "Acme" });
  await create("applications", { organization: id, role: await optionNamed(testApp, "roles", "Engineer"), [deadline.id]: "2026-12-08" });
  await create("applications", { organization: id, role: await optionNamed(testApp, "roles", "Designer"), [deadline.id]: "2026-12-08" });

  expect((await dated()).items.map((item) => item.title).toSorted()).toEqual([`Acme${copy.common.separator}Designer`, `Acme${copy.common.separator}Engineer`]);
});

test("archived records are left out", async () => {
  const acme = await application("Acme", { followUp: when(at(8, "14:30"), true), [deadline.id]: "2026-12-10" });
  const rent = await create("notes", { title: "Rent", reminder: when(at(12, "00:00"), false, { repeat: "daily" }) });
  await create("notes", { title: "Gym", reminder: when(at(12, "00:00"), false) });

  for (const [slug, id] of [
    ["applications", acme.id],
    ["notes", rent.id],
  ])
    expect((await inject("POST", `/api/entities/${slug}/${id}/archive`)).statusCode).toBe(200);

  expect(await lines()).toEqual(["2026-12-12 --:-- notes.reminder Gym"]);
});

test("a Deadline switched off the Calendar is left out", async () => {
  await application("Acme", { followUp: when(at(8, "14:30"), true), [deadline.id]: "2026-12-10" });

  expect((await inject("PATCH", `/api/custom-fields/${deadline.id}`, { showOnCalendar: false })).statusCode).toBe(200);
  try {
    expect(await lines()).toEqual(["2026-12-08 14:30 applications.followUp Acme"]);
  } finally {
    expect((await inject("POST", "/api/changes/undo-latest", {})).statusCode).toBe(200);
  }
});

test("a custom date with a time answers on its day in the asked zone", async () => {
  const added = await inject("POST", "/api/custom-fields", { entityType: "contacts", label: "Interview", kind: "date", time: true, showOnCalendar: true });
  expect(added.statusCode, added.body).toBe(200);
  const interview: CustomFieldDefinition = added.json().data;
  try {
    await create("contacts", { name: "Dana", [interview.id]: at(13, "20:00") });
    await create("contacts", { name: "Eli", [interview.id]: "2026-12-06T23:30:00.000Z" });

    expect(await lines()).toEqual([`2026-12-13 20:00 contacts.${interview.id} Dana`]);
    expect(await lines({ ...week, timeZone: "Pacific/Auckland" })).toEqual([`2026-12-07 23:30 contacts.${interview.id} Eli`]);
  } finally {
    expect((await inject("DELETE", `/api/custom-fields/${interview.id}`)).statusCode).toBe(200);
  }
});

test("a day-only date is its own day in every zone, timed days are the asked zone's, and a daily Reminder keeps its local time across a DST change", async () => {
  const dana = await create("contacts", { name: "Dana", followUp: when("2026-12-08T00:00:00.000Z", false) });
  await create("interactions", { kind: "call", direction: "outgoing", occurredAt: at(13, "20:00"), contacts: [dana.id] });

  expect(await lines({ ...week, timeZone: "Pacific/Auckland" })).toEqual(["2026-12-08 --:-- contacts.followUp Dana"]);
  expect((await lines({ ...week, timeZone: "America/Los_Angeles" })).map((line) => line.slice(0, 16))).toEqual(["2026-12-08 --:--", "2026-12-13 20:00"]);

  await withoutJournal(testApp.database.db, (tx) => tx.delete(interactions));
  await create("notes", { title: "Standup", reminder: when("2027-11-01T13:15:00.000Z", true, { repeat: "daily" }) });
  const items = (await dated({ from: "2027-11-06", to: "2027-11-08", timeZone: "America/New_York", weekStart: "monday" })).items.filter((item) => item.type === "notes");
  expect(items.map((item) => [item.day, item.at])).toEqual([
    ["2027-11-06", "2027-11-06T13:15:00.000Z"],
    ["2027-11-07", "2027-11-07T14:15:00.000Z"],
    ["2027-11-08", "2027-11-08T14:15:00.000Z"],
  ]);
});

test.each<[string, Record<string, string | undefined>, string]>([
  ["no from", { from: undefined }, copy.server.dated.dayError],
  ["a to that is no day", { to: "2026-02-30" }, copy.server.dated.dayError],
  ["a from in words", { from: "today" }, copy.server.dated.dayError],
  ["a to before the from", { from: "2026-12-13", to: "2026-12-12" }, copy.server.dated.orderError],
  ["43 days", { from: "2026-12-01", to: "2027-01-12" }, copy.server.dated.lengthError(42)],
  ["no time zone", { timeZone: undefined }, copy.server.noTimeZoneError],
  ["an unknown time zone", { timeZone: "Mars/Base" }, copy.server.fields.timeZoneError("Mars/Base")],
  ["an unknown week start", { weekStart: "friday" }, copy.server.fields.weekStartError("friday")],
])("%s is a 400", async (_, query, message) => {
  const params = Object.fromEntries(Object.entries({ ...week, ...query }).filter((entry): entry is [string, string] => entry[1] !== undefined));
  const response = await inject("GET", `/api/dated?${new URLSearchParams(params)}`);
  expect(response.statusCode).toBe(400);
  expect(response.json().message).toBe(message);
});

test("42 days and one day are both answered", async () => {
  await create("notes", { title: "Rent", reminder: when(at(1, "00:00"), false) });

  expect((await dated({ from: "2026-12-01", to: "2027-01-11", timeZone: "UTC", weekStart: "monday" })).items.map((item) => item.day)).toEqual(["2026-12-01"]);
  expect((await dated({ from: "2026-12-01", to: "2026-12-01", timeZone: "UTC", weekStart: "monday" })).items).toHaveLength(1);
});

test("takes the same statements for two dated records of each type as for fifteen of each", async () => {
  const add = async (n: number) => {
    const dana = await create("contacts", { name: `Dana ${n}`, followUp: when(at(8, "09:00"), true) });
    await application(`Acme ${n}`, { followUp: when(at(9, "00:00"), false), [deadline.id]: "2026-12-10" });
    await create("notes", { title: `Standup ${n}`, reminder: when("2026-11-02T09:15:00.000Z", true, { repeat: "daily" }) });
    await create("interactions", { kind: "call", direction: "outgoing", occurredAt: at(11, "10:00"), contacts: [dana.id] });
    await create("blocks", { name: `Outreach ${n}`, ...blockValues({ start: at(12, "09:00"), end: at(12, "10:00") }) });
  };
  const read = () => inject("GET", datedQuery(week));
  for (let n = 0; n < 2; n++) await add(n);
  const few = await countStatements(read);

  for (let n = 2; n < 15; n++) await add(n);
  expect((await dated()).items).toHaveLength(15 * 12);
  expect(await countStatements(read)).toBe(few);
});

test("over 7 days a day answers its first 3 items and counts the rest; a week answers all", async () => {
  for (const [title, time] of [
    ["Rent", "00:00"],
    ["Late call", "18:00"],
    ["Standup", "09:00"],
    ["Lunch", "12:00"],
    ["Bills", "07:00"],
  ] as const)
    await create("notes", { title, reminder: when(at(9, time), time !== "00:00") });
  await create("notes", { title: "Gym", reminder: when(at(10, "07:00"), true) });
  const eight: DatedRange = { from: "2026-12-07", to: "2026-12-14", timeZone: "UTC", weekStart: "monday" };

  expect(await lines(eight)).toEqual([
    "2026-12-09 --:-- notes.reminder Rent",
    "2026-12-09 07:00 notes.reminder Bills",
    "2026-12-09 09:00 notes.reminder Standup",
    "2026-12-10 07:00 notes.reminder Gym",
  ]);
  expect((await dated(eight)).more).toEqual({ "2026-12-09": 2 });
  expect((await dated()).items).toHaveLength(6);
  expect((await dated()).more).toEqual({});
});

test("a 42-day range is cut on every day and takes the same statements as a week", async () => {
  const month: DatedRange = { from: "2026-12-07", to: "2027-01-17", timeZone: "UTC", weekStart: "monday" };
  const read = (range: DatedRange) => () => inject("GET", datedQuery(range));
  await create("notes", { title: "Standup 0", reminder: when(at(7, "09:15"), true, { repeat: "daily" }) });
  const few = await countStatements(read(month));

  for (let n = 1; n < 5; n++) await create("notes", { title: `Standup ${n}`, reminder: when(at(7, "09:15"), true, { repeat: "daily" }) });
  const answer = await dated(month);

  expect(answer.items).toHaveLength(42 * 3);
  expect(new Set(answer.items.map((item) => item.title)).size).toBe(3);
  expect(await dated(month)).toEqual(answer);
  expect(Object.values(answer.more)).toEqual(Array(42).fill(2));
  expect(await countStatements(read(month))).toBe(few);
  expect(await countStatements(read(week))).toBe(few);
});

const today = "2026-12-06";
const thisWeek: DatedRange = { from: "2026-11-30", to: today, timeZone: "UTC", weekStart: "monday" };
const task = (title: string, day: object | null, state = "open") => create("tasks", { title, day, state });
const strip = async (range: DatedRange) =>
  (await dated(range)).items
    .filter((item) => item.type === "tasks")
    .map((item) => [item.day, item.at?.slice(11, 16) ?? "--:--", item.title, item.done ? "done" : "", item.allDay ? "strip" : "", item.ahead ? "ahead" : ""].filter((part) => part !== "").join(" "));

test("a Task is drawn all day with its time on its own day, an open one before today too, and nothing is carried to today", async () => {
  await task("Call back", when(at(5, "15:00"), true));
  await task("Renew", when("2026-11-20T00:00:00.000Z", false));
  await task("Filed", when("2026-12-02T00:00:00.000Z", false), "done");
  await task("Send CV", when(at(6, "09:30"), true));
  await task("Tidy", when(at(6, "00:00"), false));
  await task("Next", when(at(8, "00:00"), false));
  await task("Someday", null);
  const gone = await task("Gone", when(at(3, "00:00"), false));
  expect((await inject("POST", `/api/entities/tasks/${gone.id}/archive`)).statusCode).toBe(200);

  expect(await strip(thisWeek)).toEqual(["2026-12-02 --:-- Filed done strip", "2026-12-05 15:00 Call back strip", "2026-12-06 --:-- Tidy strip", "2026-12-06 09:30 Send CV strip"]);
  expect(await strip(week)).toEqual(["2026-12-08 --:-- Next strip"]);
  expect(await strip({ from: "2026-11-16", to: "2026-11-22", timeZone: "UTC", weekStart: "monday" })).toEqual(["2026-11-20 --:-- Renew strip"]);
});

test("a timed Task falls on the asked zone's day", async () => {
  await task("Late last night", when(at(6, "01:00"), true));
  expect(await strip({ ...thisWeek, timeZone: "America/Los_Angeles" })).toEqual(["2026-12-05 01:00 Late last night strip"]);
  expect(await strip({ ...thisWeek, timeZone: "Asia/Jerusalem" })).toEqual(["2026-12-06 01:00 Late last night strip"]);
});

test("a repeating Task from before today is drawn on its own day with its rule; its later dates are drawn ahead, and its missed dates not at all", async () => {
  const stretch = when("2026-12-02T00:00:00.000Z", false, { repeat: "daily" });
  await task("Stretch", stretch);
  await task("Review", when(at(6, "17:00"), true, { repeat: "weekly", days: [0] }));

  expect(await strip(thisWeek)).toEqual(["2026-12-02 --:-- Stretch strip", "2026-12-06 17:00 Review strip"]);
  expect((await dated(thisWeek)).items.find((item) => item.title === "Stretch")?.rule).toMatchObject(stretch);
  expect(await strip(week)).toEqual([...[7, 8, 9, 10, 11, 12, 13].map((day) => `2026-12-${String(day).padStart(2, "0")} --:-- Stretch strip ahead`), "2026-12-13 17:00 Review strip ahead"]);
  expect((await dated(week)).items.some((item) => item.rule !== undefined)).toBe(false);
  expect(await strip({ from: "2026-11-23", to: "2026-11-29", timeZone: "UTC", weekStart: "monday" })).toEqual([]);
});

test("a Task names its first Link and how many more, in the same statements however many are linked", async () => {
  const read = () => inject("GET", datedQuery(week));
  const acme = await application("Acme", { role: await optionNamed(testApp, "roles", "Engineer") });
  const dana = await create("contacts", { name: "Dana" });
  const both = [
    { type: "applications", id: acme.id },
    { type: "contacts", id: dana.id },
  ];
  await create("tasks", { title: "Apply", day: when(at(8, "00:00"), false), links: both });
  await create("tasks", { title: "Call", day: when(at(8, "00:00"), false), links: [both[1]] });
  await create("tasks", { title: "Tidy", day: when(at(8, "00:00"), false) });
  const few = await countStatements(read);
  const named = async () => Object.fromEntries((await dated()).items.map((item) => [item.title, item.linked ?? null]));

  expect(await named()).toEqual({ Apply: { title: `Acme${copy.common.separator}Engineer`, more: 1 }, Call: { title: "Dana", more: 0 }, Tidy: null });
  for (let n = 0; n < 5; n++) await create("tasks", { title: `More ${n}`, day: when(at(9, "00:00"), false), links: both });
  expect(await countStatements(read)).toBe(few);
});

test("a Block names its series' first Link on each of its days, a changed day too, as a Task does", async () => {
  const acme = await application("Acme", { role: await optionNamed(testApp, "roles", "Engineer") });
  const dana = await create("contacts", { name: "Dana" });
  const prep = await create("blocks", {
    name: "Prep",
    links: [
      { type: "applications", id: acme.id },
      { type: "contacts", id: dana.id },
    ],
    start: when(at(8, "09:00"), true, { repeat: "daily" }),
    end: at(8, "10:00"),
  });
  await create("blocks", { name: "Call", links: [{ type: "contacts", id: dana.id }], ...blockValues({ start: at(9, "13:00"), end: at(9, "14:00") }) });
  const renamed = await inject("PATCH", `/api/entities/blocks/${prep.id}/days/2026-12-10`, { scope: "day", values: { name: "Prep, moved" }, timeZone: "UTC" });
  expect(renamed.statusCode, renamed.body).toBe(200);

  const linked = (await dated()).items
    .filter((item) => item.type === "blocks")
    .map((item) => `${item.day} ${item.title} ${item.linked ? copy.calendar.linked(item.linked.title, item.linked.more) : "-"}`);
  expect(linked).toContain(`2026-12-08 Prep Acme${copy.common.separator}Engineer +1`);
  expect(linked).toContain(`2026-12-10 Prep, moved Acme${copy.common.separator}Engineer +1`);
  expect(linked).toContain("2026-12-09 Call Dana");
});

test("a week holding today takes a fixed number of statements, however many Tasks are overdue", async () => {
  const read = () => inject("GET", datedQuery(thisWeek));
  const add = async (n: number) => {
    await task(`Old ${n}`, when("2026-11-02T00:00:00.000Z", false));
    await task(`Daily ${n}`, when("2026-11-02T00:00:00.000Z", false, { repeat: "daily" }));
    await task(`Now ${n}`, when(at(4, "09:00"), true));
    await create("notes", { title: `Note ${n}`, reminder: when(at(3, "00:00"), false) });
    await create("blocks", { name: `Block ${n}`, ...blockValues({ start: at(2, "09:00"), end: at(2, "10:00") }) });
  };
  for (let n = 0; n < 3; n++) await add(n);
  expect(await countStatements(read)).toBe(11);

  for (let n = 3; n < 15; n++) await add(n);
  expect(await countStatements(read)).toBe(11);
});

function shiftRoutes(asked: string[][]) {
  const app = Fastify();
  app.register(
    datedRoutes(testApp.database.db, {
      registrations: [shifts],
      links: createRecordLinks([shifts]),
      stores: [
        {
          type: shiftType,
          related: async (db, ids) => {
            asked.push([...ids]);
            return new Map((await relatedRecords(shifts, db, ids)).map((record) => [record.id, record]));
          },
        },
      ],
    }),
  );
  return app;
}

test("an item cut from a month range is never named", async () => {
  await withoutJournal(testApp.database.db, (tx) => tx.insert(shifts.table).values(["One", "Two", "Three", "Four", "Five"].map((name) => ({ name, closes: "2026-12-09" })) as never));
  const asked: string[][] = [];
  const app = shiftRoutes(asked);

  try {
    const response = await app.inject({ method: "GET", url: datedQuery({ from: "2026-12-01", to: "2026-12-31", timeZone: "UTC", weekStart: "monday" }) });
    expect(response.statusCode, response.body).toBe(200);
    const answer: DatedAnswer = response.json();
    expect(answer.more).toEqual({ "2026-12-09": 2 });
    expect(asked.flat().toSorted()).toEqual(answer.items.map((item) => item.id).toSorted());
    expect(asked.flat()).toHaveLength(3);
  } finally {
    await app.close();
  }
});

test("a type that gains a date role is answered with no change to the read", async () => {
  await withoutJournal(testApp.database.db, (tx) =>
    tx.insert(shifts.table).values([
      { name: "Late", closes: "2026-12-09" },
      { name: "Early", closes: "2026-12-07" },
      { name: "Next week", closes: "2026-12-14" },
      { name: "Gone", closes: "2026-12-10", archivedAt: new Date() },
    ] as never),
  );
  const app = shiftRoutes([]);

  try {
    const response = await app.inject({ method: "GET", url: datedQuery(week) });
    expect(response.statusCode, response.body).toBe(200);
    expect((response.json() as DatedAnswer).items.map(({ day, field, title }) => [day, field, title])).toEqual([
      ["2026-12-07", "closes", "Early"],
      ["2026-12-09", "closes", "Late"],
    ]);
  } finally {
    await app.close();
  }
});
