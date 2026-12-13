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

test("answers today's Blocks only, in time order, one from last night first; other days and archived ones left out, and no Task at all", async () => {
  await block("Deep work", at(11, "09:00"), at(11, "11:00"));
  await block("Lunch", at(11, "12:00"), at(11, "13:00"));
  await task("Call Nora", when(at(11, "08:30"), true));
  await task("Tidy", when(at(11, "00:00"), false));
  await task("Renew", when("2026-11-20T00:00:00.000Z", false));
  await block("Yesterday", at(10, "09:00"), at(10, "10:00"));
  await block("Tomorrow", at(12, "09:00"), at(12, "10:00"));
  await block("Late shift", at(10, "23:00"), at(11, "01:00"));
  const goneBlock = await block("Gone block", at(11, "13:00"), at(11, "14:00"));
  expect((await inject("POST", `/api/entities/blocks/${goneBlock.id}/archive`)).statusCode).toBe(200);

  expect(await lines()).toEqual(["23:00 Late shift 01:00", "09:00 Deep work 11:00", "12:00 Lunch 13:00"]);
  const cut = await today();
  expect([cut.total, cut.items.every((item) => item.type === "blocks")]).toEqual([3, true]);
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

test("ties on one start go to the Block made first", async () => {
  for (const name of ["Zebra", "Apple", "Mango"]) await block(name, at(11, "09:00"), at(11, "10:00"));
  expect((await today()).items.map((item) => item.title)).toEqual(["Zebra", "Apple", "Mango"]);
});

test("answers only the rows asked for, with the total of all", async () => {
  for (let n = 0; n < 12; n++) await block(`Block ${n}`, at(11, `${String(8 + n).padStart(2, "0")}:00`), at(11, `${String(8 + n).padStart(2, "0")}:30`));

  const five = await today({ show: 5 });
  expect([five.items.map((item) => item.title), five.total]).toEqual([["Block 0", "Block 1", "Block 2", "Block 3", "Block 4"], 12]);
});

test("a Block is today's by the asked zone's day", async () => {
  await block("Early", at(11, "01:00"), at(11, "02:00"));
  expect(await lines({ timeZone: "America/Los_Angeles" })).toEqual([]);
  expect(await lines({ timeZone: "Asia/Jerusalem" })).toEqual(["01:00 Early 02:00"]);
});

test("refuses a show or a day it can't read", async () => {
  const bad = await inject("GET", `${todayPath}?show=7&today=2026-12-11&timeZone=UTC`);
  expect([bad.statusCode, bad.json().message]).toEqual([400, copy.server.views.showError]);
  const noDay = await inject("GET", `${todayPath}?show=5&today=soon&timeZone=UTC`);
  expect([noDay.statusCode, noDay.json().message]).toEqual([400, copy.server.views.todayError]);
});

test("takes two statements for two Blocks and for twenty, with Tasks beside them", async () => {
  const read = () => inject("GET", todayQuery(asked));
  const add = async (n: number) => {
    const time = `09:${String(n).padStart(2, "0")}`;
    await task(`Now ${n}`, when(at(11, time), true));
    await block(`Block ${n}`, at(11, time), at(11, "11:00"));
  };
  for (let n = 0; n < 2; n++) await add(n);
  expect(await countStatements(read)).toBe(2);
  for (let n = 2; n < 20; n++) await add(n);
  expect(await countStatements(read)).toBe(2);
});
