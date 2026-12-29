import { type GoalWeek, goalTicksPath, goalUntickQuery, goalWeekPath, goalWeekQuery, type HandGoal, handGoalPath, handGoalsPath, type Option, reminderOf, type WeekStart } from "@nextrole/shared";
import { inArray } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import { contacts, goals, interactions, organizations, tasks, taskTicks } from "../db/schema.js";
import { withoutJournal } from "../journal/journal.js";
import { countStatements, createTestApp, optionNamed, type TestApp } from "../test-app.js";

let testApp: TestApp;
let stages: Option[];
let clock: Date;
let organization: string;

const now = new Date("2026-12-16T12:00:00.000Z");

beforeAll(async () => {
  testApp = await createTestApp({ now: () => clock });
  stages = (await request("GET", "/api/option-lists/stages")).json();
});

afterAll(async () => {
  await testApp.close();
});

beforeEach(async () => {
  clock = now;
  await withoutJournal(testApp.database.db, async (tx) => {
    await tx.delete(interactions);
    await tx.delete(organizations);
    await tx.delete(contacts);
    await tx.delete(goals);
    await tx.delete(tasks);
    await tx.delete(taskTicks);
  });
  organization = (await request("POST", "/api/entities/organizations", { name: "Acme" })).json().data.id;
  await withoutJournal(testApp.database.db, (tx) =>
    tx
      .update(organizations)
      .set({ createdAt: now })
      .where(inArray(organizations.id, [organization])),
  );
});

function request(method: "GET" | "POST" | "PATCH" | "DELETE", url: string, payload?: object) {
  return testApp.app.inject({ method, url, payload });
}

const countsUrl = (day: string, timeZone = "UTC", weekStart = "monday") => goalWeekQuery({ day, timeZone, weekStart: weekStart as WeekStart });

async function counts(day = "2026-12-16", timeZone?: string, weekStart?: string): Promise<GoalWeek> {
  const response = await request("GET", countsUrl(day, timeZone, weekStart));
  expect(response.statusCode, response.body).toBe(200);
  return response.json();
}

function stage(name: string): string {
  const found = stages.find((option) => option.name === name);
  if (!found) throw new Error(`no stage ${name}`);
  return found.id;
}

async function interaction(kind: string, direction: string, occurredAt: string): Promise<string> {
  const response = await request("POST", "/api/entities/interactions", { kind, direction, occurredAt, organizations: [organization] });
  expect(response.statusCode, response.body).toBe(200);
  return response.json().data.id;
}

async function application(path: [string, string][]): Promise<void> {
  const [[first, firstAt], ...rest] = path as [[string, string], ...[string, string][]];
  clock = new Date(firstAt);
  const created = await request("POST", "/api/entities/applications", {
    organization,
    role: await optionNamed(testApp, "roles", "Backend engineer"),
    stage: stage(first),
  });
  expect(created.statusCode, created.body).toBe(200);
  for (const [name, at] of rest) {
    clock = new Date(at);
    const moved = await request("PATCH", `/api/entities/applications/${created.json().data.id}`, { stage: stage(name) });
    expect(moved.statusCode, moved.body).toBe(200);
  }
  clock = now;
}

async function contact(name: string, createdAt: string): Promise<void> {
  const response = await request("POST", "/api/entities/contacts", { name });
  expect(response.statusCode, response.body).toBe(200);
  await withoutJournal(testApp.database.db, (tx) =>
    tx
      .update(contacts)
      .set({ createdAt: new Date(createdAt) })
      .where(inArray(contacts.id, [response.json().data.id])),
  );
}

test("counts each activity from the week's start up to now", async () => {
  await interaction("message", "outgoing", "2026-12-14T10:00:00.000Z");
  const archived = await interaction("message", "outgoing", "2026-12-16T11:00:00.000Z");
  expect((await request("POST", `/api/entities/interactions/${archived}/archive`)).statusCode).toBe(200);
  await interaction("message", "outgoing", "2026-12-13T10:00:00.000Z");
  await interaction("message", "outgoing", "2026-12-17T10:00:00.000Z");
  await interaction("message", "incoming", "2026-12-15T10:00:00.000Z");
  await interaction("call", "outgoing", "2026-12-15T11:00:00.000Z");
  await interaction("call", "incoming", "2026-12-16T10:00:00.000Z");
  await interaction("meeting", "outgoing", "2026-12-14T09:00:00.000Z");
  await interaction("meeting", "outgoing", "2026-12-18T09:00:00.000Z");

  await application([
    ["Wishlist", "2026-12-10T09:00:00.000Z"],
    ["Applied", "2026-12-15T09:00:00.000Z"],
  ]);
  await application([["Applied", "2026-12-14T09:00:00.000Z"]]);
  await application([
    ["Wishlist", "2026-12-09T09:00:00.000Z"],
    ["Applied", "2026-12-11T09:00:00.000Z"],
    ["Interviewing", "2026-12-15T09:00:00.000Z"],
  ]);
  await application([["Wishlist", "2026-12-15T09:00:00.000Z"]]);

  await contact("Lena", "2026-12-15T09:00:00.000Z");
  await contact("Omar", "2026-12-12T09:00:00.000Z");

  expect(await counts()).toEqual({
    from: "2026-12-14",
    to: "2026-12-20",
    counts: { applied: 2, messagesSent: 2, tasksDone: 0, callsHeld: 3, peopleAdded: 1, organizationsAdded: 1 },
    hand: [],
  });
});

const done = async () => (await counts()).counts.tasksDone;

async function written(method: "POST" | "PATCH" | "DELETE", url: string, payload?: object): Promise<{ id: string; change: string }> {
  const response = await request(method, url, payload);
  expect(response.statusCode, response.body).toBe(200);
  const { data, change } = response.json();
  return { id: data.id, change: change.id };
}

const undo = async (change: string) => expect((await request("POST", `/api/changes/${change}/undo`, {})).statusCode).toBe(200);

test("a ticked Task counts until it is unticked or the tick is undone", async () => {
  const { id } = await written("POST", "/api/entities/tasks", { title: "Update CV" });
  expect(await done()).toBe(0);

  const tick = await written("PATCH", `/api/entities/tasks/${id}`, { state: "done" });
  expect(await done()).toBe(1);
  await undo(tick.change);
  expect(await done()).toBe(0);

  await written("PATCH", `/api/entities/tasks/${id}`, { state: "done" });
  const untick = await written("PATCH", `/api/entities/tasks/${id}`, { state: "open" });
  expect(await done()).toBe(0);
  await undo(untick.change);
  expect(await done()).toBe(1);

  await written("POST", "/api/entities/tasks", { title: "Already Sent", state: "done" });
  expect(await done()).toBe(2);
});

test("a done Task counts on the day it was ticked, and stays counted once archived or deleted", async () => {
  const { id } = await written("POST", "/api/entities/tasks", { title: "Update CV" });
  clock = new Date("2026-12-13T12:00:00.000Z");
  await written("PATCH", `/api/entities/tasks/${id}`, { state: "done" });
  clock = now;
  expect(await done()).toBe(0);
  expect((await counts("2026-12-13")).counts.tasksDone).toBe(1);

  expect((await request("POST", `/api/entities/tasks/${id}/archive`)).statusCode).toBe(200);
  expect((await counts("2026-12-13")).counts.tasksDone).toBe(1);
  await written("DELETE", `/api/entities/tasks/${id}`);
  expect((await counts("2026-12-13")).counts.tasksDone).toBe(1);
});

test("a repeating Task counts each time it is ticked, and several ticked together count one each", async () => {
  const on = (day: string) => reminderOf({ at: `${day}T00:00:00.000Z`, timed: false }, "daily");
  const { id } = await written("POST", "/api/entities/tasks", { title: "Check Boards", day: on("2026-12-14") });
  await written("PATCH", `/api/entities/tasks/${id}`, { state: "open", day: on("2026-12-15") });
  await written("PATCH", `/api/entities/tasks/${id}`, { state: "open", day: on("2026-12-16") });
  expect(await done()).toBe(2);
  await written("PATCH", `/api/entities/tasks/${id}`, { day: on("2026-12-18") });
  expect(await done()).toBe(2);
  await written("PATCH", `/api/entities/tasks/${id}`, { state: "open", day: on("2026-12-17") });
  expect(await done()).toBe(1);

  const ids = [(await written("POST", "/api/entities/tasks", { title: "One" })).id, (await written("POST", "/api/entities/tasks", { title: "Two" })).id];
  expect((await request("PATCH", "/api/entities/tasks", { ids, values: { state: "done" } })).statusCode).toBe(200);
  expect(await done()).toBe(3);
});

test("the week follows the asked week start and time zone", async () => {
  await interaction("message", "outgoing", "2026-12-13T23:30:00.000Z");

  expect((await counts("2026-12-16", "UTC", "monday")).counts.messagesSent).toBe(0);
  expect(await counts("2026-12-16", "UTC", "sunday")).toMatchObject({ from: "2026-12-13", to: "2026-12-19", counts: { messagesSent: 1 } });
  expect((await counts("2026-12-16", "Asia/Jerusalem", "monday")).counts.messagesSent).toBe(1);
  expect((await counts("2026-12-16", "America/Los_Angeles", "sunday")).counts.messagesSent).toBe(1);
  expect((await counts("2026-12-16", "America/Los_Angeles", "monday")).counts.messagesSent).toBe(0);
});

test("a day in last week answers all of last week", async () => {
  await interaction("message", "outgoing", "2026-12-07T08:00:00.000Z");
  await interaction("message", "outgoing", "2026-12-13T20:00:00.000Z");
  await interaction("message", "outgoing", "2026-12-14T08:00:00.000Z");

  expect(await counts("2026-12-09")).toMatchObject({ from: "2026-12-07", to: "2026-12-13", counts: { messagesSent: 2 } });
});

test("takes the same number of statements for few records and many", async () => {
  await interaction("message", "outgoing", "2026-12-14T10:00:00.000Z");
  await application([["Applied", "2026-12-14T09:00:00.000Z"]]);
  const few = await countStatements(() => request("GET", countsUrl("2026-12-16")));

  for (let n = 0; n < 12; n++) {
    await interaction("call", "incoming", "2026-12-15T10:00:00.000Z");
    await application([
      ["Wishlist", "2026-12-08T09:00:00.000Z"],
      ["Applied", "2026-12-15T09:00:00.000Z"],
    ]);
    await contact(`Person ${n}`, "2026-12-15T09:00:00.000Z");
  }
  for (let n = 0; n < 6; n++) {
    const goal = await addGoal(`Habit ${n}`);
    await tick(goal.id);
    await task(`Task ${n}`, { at: "2026-12-15T00:00:00.000Z", timed: false });
  }
  expect(await countStatements(() => request("GET", countsUrl("2026-12-16")))).toBe(few);
  expect((await counts()).counts).toMatchObject({ applied: 13, peopleAdded: 12 });
});

test("a missing or wrong day, time zone or week start is refused", async () => {
  for (const url of [
    `${goalWeekPath}?timeZone=UTC&weekStart=monday`,
    countsUrl("2026-13-01"),
    `${goalWeekPath}?day=2026-12-16&weekStart=monday`,
    countsUrl("2026-12-16", "Mars/Base"),
    countsUrl("2026-12-16", "UTC", "friday"),
  ]) {
    expect((await request("GET", url)).statusCode, url).toBe(400);
  }
});

async function addGoal(name: string): Promise<HandGoal> {
  const response = await request("POST", handGoalsPath, { name });
  expect(response.statusCode, response.body).toBe(200);
  return response.json().data;
}

async function tick(id: string) {
  const response = await request("POST", goalTicksPath(id), {});
  expect(response.statusCode, response.body).toBe(200);
  return response.json();
}

const untick = (id: string, day = "2026-12-16") => request("DELETE", goalUntickQuery(id, { day, timeZone: "UTC", weekStart: "monday" }));

async function task(title: string, day: object, state = "open") {
  const response = await request("POST", "/api/entities/tasks", { title, day, state });
  expect(response.statusCode, response.body).toBe(200);
  return response.json().data.id as string;
}

const handCounts = async (day?: string, timeZone?: string, weekStart?: string) => (await counts(day, timeZone, weekStart)).hand.map(({ name, count }) => [name, count]);

test("a hand Goal is added with a weekly number of one and switched on, renamed, renumbered, switched off and deleted, each one undoable change", async () => {
  const goal = await addGoal("  Gym  ");
  expect(goal).toMatchObject({ name: "Gym", number: 1, on: true });

  const renamed = await request("PATCH", handGoalPath(goal.id), { name: "Run" });
  expect(renamed.json()).toMatchObject({ data: { name: "Run" }, change: { label: "“Gym” renamed to “Run”" } });
  const set = await request("PATCH", handGoalPath(goal.id), { number: 3, on: false });
  expect(set.json().data).toMatchObject({ number: 3, on: false });
  const deleted = await request("DELETE", handGoalPath(goal.id));
  expect(deleted.statusCode).toBe(200);
  expect((await request("GET", handGoalsPath)).json()).toEqual([]);

  await undo(deleted.json().change.id);
  expect((await request("GET", handGoalsPath)).json()).toEqual([{ id: goal.id, name: "Run", number: 3, on: false }]);
  await undo(set.json().change.id);
  await undo(renamed.json().change.id);
  expect((await request("GET", handGoalsPath)).json()).toEqual([{ id: goal.id, name: "Gym", number: 1, on: true }]);
});

test("a hand Goal's name is refused when empty, taken by another in any case, or a counted Goal's; its number outside 1 to 999", async () => {
  const gym = await addGoal("Gym");
  const read = await addGoal("Read");
  for (const name of ["", "   ", "gym", "applications"]) {
    expect((await request("POST", handGoalsPath, { name })).statusCode, name).toBeGreaterThanOrEqual(400);
  }
  expect((await request("PATCH", handGoalPath(read.id), { name: "GYM" })).statusCode).toBe(409);
  for (const number of [0, 1000, 2.5, "3"]) expect((await request("PATCH", handGoalPath(gym.id), { number })).statusCode).toBe(400);
  expect((await request("POST", handGoalsPath, { name: "Swim", number: 4 })).statusCode).toBe(400);
  expect((await request("PATCH", handGoalPath("0199a1b2-0000-7000-8000-000000000000"), { on: false })).statusCode).toBe(404);
});

test("plus counts one now; minus takes off the newest of the asked week only, and nothing when the week has none", async () => {
  const gym = await addGoal("Gym");
  const read = await addGoal("Read");
  clock = new Date("2026-12-10T09:00:00.000Z");
  await tick(gym.id);
  clock = now;
  await tick(gym.id);
  await tick(gym.id);
  await tick(read.id);

  expect(await handCounts()).toEqual([
    ["Gym", 2],
    ["Read", 1],
  ]);
  expect(await handCounts("2026-12-09")).toEqual([
    ["Gym", 1],
    ["Read", 0],
  ]);

  const off = await untick(gym.id);
  expect(off.statusCode, off.body).toBe(200);
  expect(await untick(gym.id).then((response) => response.statusCode)).toBe(200);
  expect((await untick(gym.id)).statusCode).toBe(409);
  expect(await handCounts()).toEqual([
    ["Gym", 0],
    ["Read", 1],
  ]);
  expect((await counts("2026-12-09")).hand[0]?.count).toBe(1);

  await undo(off.json().change.id);
  expect((await counts()).hand[0]?.count).toBe(1);
});

test("a hand Goal's week follows the asked week start and time zone", async () => {
  const gym = await addGoal("Gym");
  clock = new Date("2026-12-13T23:30:00.000Z");
  await tick(gym.id);
  clock = now;

  expect(await handCounts("2026-12-16", "UTC", "monday")).toEqual([["Gym", 0]]);
  expect(await handCounts("2026-12-16", "UTC", "sunday")).toEqual([["Gym", 1]]);
  expect(await handCounts("2026-12-16", "Asia/Jerusalem", "monday")).toEqual([["Gym", 1]]);
});

test("deleting a hand Goal takes its counts with it, and Undo brings both back", async () => {
  const gym = await addGoal("Gym");
  await tick(gym.id);
  await tick(gym.id);
  const deleted = await request("DELETE", handGoalPath(gym.id));
  expect((await counts()).hand).toEqual([]);
  expect((await request("POST", goalTicksPath(gym.id), {})).statusCode).toBe(404);

  await undo(deleted.json().change.id);
  expect(await handCounts()).toEqual([["Gym", 2]]);
});
