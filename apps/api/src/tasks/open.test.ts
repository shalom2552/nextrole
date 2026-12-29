import { type EntityRecord, type OpenTasksCut, openTasksQuery, showMax } from "@nextrole/shared";
import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import { tasks } from "../db/schema.js";
import { withoutJournal } from "../journal/journal.js";
import { countStatements, createTestApp, type TestApp } from "../test-app.js";

let testApp: TestApp;

const at = (day: number, time = "00:00") => `2026-12-${String(day).padStart(2, "0")}T${time}:00.000Z`;
const when = (on: string, timed: boolean, more: object = {}) => ({ at: on, timed, ...more });

beforeAll(async () => {
  testApp = await createTestApp();
});

afterAll(async () => {
  await testApp.close();
});

beforeEach(async () => {
  await withoutJournal(testApp.database.db, async (tx) => {
    await tx.delete(tasks);
  });
});

function inject(method: "GET" | "POST", url: string, payload?: object) {
  return testApp.app.inject({ method, url, payload });
}

async function task(title: string, day: object | null, state = "open"): Promise<EntityRecord> {
  const response = await inject("POST", "/api/entities/tasks", { title, day, state });
  expect(response.statusCode, response.body).toBe(200);
  return response.json().data;
}

async function open(timeZone = "UTC"): Promise<OpenTasksCut> {
  const response = await inject("GET", openTasksQuery(timeZone));
  expect(response.statusCode, response.body).toBe(200);
  return response.json();
}

const titles = async (timeZone?: string) => (await open(timeZone)).items.map((item) => item.title);

test("answers open Tasks overdue first, then by day with no time before a time, and no date last; done and archived left out", async () => {
  await task("Someday", null);
  await task("Later", when(at(20), false));
  await task("Call Nora", when(at(11, "09:00"), true));
  await task("Tidy", when(at(11), false));
  await task("Renew", when(at(1), false));
  await task("Filed", when(at(11), false), "done");
  const gone = await task("Gone", when(at(11), false));
  expect((await inject("POST", `/api/entities/tasks/${gone.id}/archive`)).statusCode).toBe(200);

  expect(await titles()).toEqual(["Renew", "Tidy", "Call Nora", "Later", "Someday"]);
  expect((await open()).total).toBe(5);
});

test("answers a repeating Task once, at its own date, with its rule; later dates are not rows", async () => {
  const daily = await task("Stretch", when(at(8), false, { repeat: "daily" }));

  const { items } = await open();
  expect(items).toEqual([{ type: "tasks", id: daily.id, title: "Stretch", field: "day", due: { ...when(at(8), false), repeat: "daily", days: [], anchor: null }, rule: items[0]?.due }]);
});

test("a timed Task sorts by the asked zone's day", async () => {
  await task("Plain", when(at(11), false));
  await task("Late", when(at(11, "01:00"), true));

  expect(await titles("America/Los_Angeles")).toEqual(["Late", "Plain"]);
  expect(await titles("Asia/Jerusalem")).toEqual(["Plain", "Late"]);
});

test("answers at most the largest Show, with the total of all", async () => {
  for (let n = 0; n < showMax + 3; n++) await task(`Task ${n}`, when(at(11), false));

  const cut = await open();
  expect([cut.items.length, cut.total]).toEqual([showMax, showMax + 3]);
});

test("takes one statement for two Tasks and for thirty", async () => {
  const read = () => inject("GET", openTasksQuery("UTC"));
  await task("Dated", when(at(11), false));
  await task("Undated", null);
  expect(await countStatements(read)).toBe(1);
  for (let n = 0; n < 28; n++) await task(`Task ${n}`, n % 3 === 0 ? null : when(at(1 + (n % 20)), n % 2 === 0));
  expect(await countStatements(read)).toBe(1);
});
