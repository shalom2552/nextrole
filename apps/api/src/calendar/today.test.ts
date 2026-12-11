import { blockValues, copy, type EntityRecord, type TodayAsked, type TodayCut, todayPath, todayQuery } from "@nextrole/shared";
import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import { blocks, tasks } from "../db/schema.js";
import { withoutJournal } from "../journal/journal.js";
import { countStatements, createTestApp, type TestApp } from "../test-app.js";

let testApp: TestApp;

const asked: TodayAsked = { show: 20, today: "2026-12-11", timeZone: "UTC", weekStart: "monday" };
const at = (day: number, time = "12:00") => `2026-12-${String(day).padStart(2, "0")}T${time}:00.000Z`;
const when = (on: string, timed: boolean, more: object = {}) => ({ at: on, timed, ...more });

beforeAll(async () => {
  testApp = await createTestApp();
});

afterAll(async () => {
  await testApp.close();
});

beforeEach(async () => {
  await withoutJournal(testApp.database.db, async (tx) => {
    await tx.delete(blocks);
    await tx.delete(tasks);
  });
});

function inject(method: "GET" | "POST", url: string, payload?: object) {
  return testApp.app.inject({ method, url, payload });
}

async function create(slug: string, values: object): Promise<EntityRecord> {
  const response = await inject("POST", `/api/entities/${slug}`, values);
  expect(response.statusCode, response.body).toBe(200);
  return response.json().data;
}

const task = (title: string, day: object | null, state = "open") => create("tasks", { title, day, state });
const block = (name: string, start: string, end: string) => create("blocks", { name, ...blockValues({ start, end }) });

async function today(ask: Partial<TodayAsked> = {}): Promise<TodayCut> {
  const response = await inject("GET", todayQuery({ ...asked, ...ask }));
  expect(response.statusCode, response.body).toBe(200);
  return response.json();
}

const lines = async (ask?: Partial<TodayAsked>) => (await today(ask)).items.map((item) => [item.at?.slice(11, 16), item.title, item.end?.slice(11, 16), item.overdue].filter(Boolean).join(" "));

test("answers overdue open Tasks first, then today's Tasks with no time, then Blocks and timed Tasks by time; done, archived and other days left out", async () => {
  await block("Deep work", at(11, "09:00"), at(11, "11:00"));
  await task("Call Nora", when(at(11, "08:30"), true));
  await task("Tidy", when(at(11, "00:00"), false));
  await task("Renew", when("2026-11-20T00:00:00.000Z", false));
  await task("Missed call", when(at(10, "15:00"), true));
  await task("Filed", when(at(11, "00:00"), false), "done");
  await task("Filed late", when(at(9, "00:00"), false), "done");
  await task("Tomorrow", when(at(12, "00:00"), false));
  await task("Someday", null);
  await block("Yesterday", at(10, "09:00"), at(10, "10:00"));
  await block("Late shift", at(10, "23:00"), at(11, "01:00"));
  const gone = await task("Gone", when(at(11, "00:00"), false));
  expect((await inject("POST", `/api/entities/tasks/${gone.id}/archive`)).statusCode).toBe(200);
  const goneBlock = await block("Gone block", at(11, "13:00"), at(11, "14:00"));
  expect((await inject("POST", `/api/entities/blocks/${goneBlock.id}/archive`)).statusCode).toBe(200);

  expect(await lines()).toEqual(["Renew 2026-11-20", "15:00 Missed call 2026-12-10", "23:00 Late shift 01:00", "Tidy", "08:30 Call Nora", "09:00 Deep work 11:00"]);
  expect((await today()).total).toBe(6);
});

test("answers a repeating Task from before today once, as overdue with its rule, and one stored on today once", async () => {
  await task("Stretch", when("2026-12-08T00:00:00.000Z", false, { repeat: "daily" }));
  await task("Review", when(at(11, "17:00"), true, { repeat: "weekly", days: [5] }));

  expect(await lines()).toEqual(["Stretch 2026-12-08", "17:00 Review"]);
  expect((await today()).items.every((item) => item.rule !== undefined && item.ahead === undefined)).toBe(true);
});

test("answers today's occurrence of a series once, or the day changed in its place", async () => {
  const series = await create("blocks", { name: "Outreach", start: { at: "2026-12-01T09:00:00.000Z", timed: true, repeat: "daily" }, end: "2026-12-01T10:00:00.000Z" });
  await create("blocks", { name: "Night", start: { at: "2026-12-01T23:00:00.000Z", timed: true, repeat: "daily" }, end: "2026-12-02T00:30:00.000Z" });
  expect((await today()).items.map((item) => [item.at?.slice(11, 16), item.title, item.occurrence].join(" "))).toEqual([
    "23:00 Night 2026-12-10",
    "09:00 Outreach 2026-12-11",
    "23:00 Night 2026-12-11",
  ]);

  await create("blocks", { name: "Outreach late", ...blockValues({ start: at(11, "11:00"), end: at(11, "12:00") }), series: series.id, seriesDay: "2026-12-11" });
  expect(await lines()).toEqual(["23:00 Night 00:30", "11:00 Outreach late 12:00", "23:00 Night 00:30"]);
});

test("ties on one time go to the Task made first", async () => {
  for (const title of ["Zebra", "Apple", "Mango"]) await task(title, when(at(11, "00:00"), false));
  expect(await lines()).toEqual(["Zebra", "Apple", "Mango"]);
});

test("answers only the rows asked for, overdue first even past the Calendar's cut, with the total of all", async () => {
  for (let n = 0; n < 12; n++) await task(`Old ${n}`, when(`2026-11-${String(10 + n).padStart(2, "0")}T00:00:00.000Z`, false));
  await task("Today", when(at(11, "00:00"), false));

  const five = await today({ show: 5 });
  expect([five.items.map((item) => item.title), five.total]).toEqual([["Old 0", "Old 1", "Old 2", "Old 3", "Old 4"], 13]);
  const twenty = await today({ show: 20 });
  expect([twenty.items.map((item) => item.title), twenty.total]).toEqual([[...Array.from({ length: 12 }, (_, n) => `Old ${n}`), "Today"], 13]);
});

test("a timed Task is today's or overdue by the asked zone's day", async () => {
  await task("Late last night", when(at(11, "01:00"), true));
  expect(await lines({ timeZone: "America/Los_Angeles" })).toEqual(["01:00 Late last night 2026-12-10"]);
  expect(await lines({ timeZone: "Asia/Jerusalem" })).toEqual(["01:00 Late last night"]);
});

test("refuses a show or a day it can't read", async () => {
  const bad = await inject("GET", `${todayPath}?show=7&today=2026-12-11&timeZone=UTC`);
  expect([bad.statusCode, bad.json().message]).toEqual([400, copy.server.views.showError]);
  const noDay = await inject("GET", `${todayPath}?show=5&today=soon&timeZone=UTC`);
  expect([noDay.statusCode, noDay.json().message]).toEqual([400, copy.server.views.todayError]);
});

test("takes four statements for two Blocks and Tasks of each kind and for twenty", async () => {
  const read = () => inject("GET", todayQuery(asked));
  const add = async (n: number) => {
    const time = `09:${String(n).padStart(2, "0")}`;
    if (n % 4 === 0) await task(`Old ${n}`, when(`2026-11-${String(n + 1).padStart(2, "0")}T00:00:00.000Z`, false));
    await task(`Now ${n}`, when(at(11, time), true));
    await block(`Block ${n}`, at(11, time), at(11, "11:00"));
  };
  const both = async () => new Set((await today()).items.map((item) => item.type)).size;
  for (let n = 0; n < 2; n++) await add(n);
  expect([await countStatements(read), await both()]).toEqual([4, 2]);
  for (let n = 2; n < 20; n++) await add(n);
  expect([await countStatements(read), await both()]).toEqual([4, 2]);
});
