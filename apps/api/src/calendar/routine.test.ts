import {
  copy,
  type DatedAnswer,
  datedQuery,
  daysAfter,
  type EntityRecord,
  type RecordHit,
  type RoutineBlock,
  type RoutineValues,
  occurrenceDeletePath,
  occurrencePath,
  reminderOf,
  routineBlockPath,
  routineDayNotes,
  routineDeletePath,
  routinePath,
  routineQuery,
} from "@nextrole/shared";
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, test } from "vitest";
import { blocks, contacts, mentions, recordLinks } from "../db/schema.js";
import { withoutJournal } from "../journal/journal.js";
import { countStatements, createTestApp, type TestApp } from "../test-app.js";

let testApp: TestApp;

const today = "2026-12-16";
const words = copy.server.routine;
const at = (day: string, time: string) => `${day}T${time}:00.000Z`;
const weekdays = [1, 2, 3, 4, 5];
const outreach: RoutineValues = { name: "Outreach", color: null, start: "09:00", end: "10:00", days: weekdays, remind: null, notes: null };

beforeAll(async () => {
  testApp = await createTestApp({ now: () => new Date(at(today, "12:00")) });
});

afterAll(async () => {
  await testApp.close();
});

beforeEach(async () => {
  await withoutJournal(testApp.database.db, async (tx) => {
    await tx.delete(blocks);
    await tx.delete(mentions);
    await tx.delete(recordLinks);
    await tx.delete(contacts);
  });
});

function request(method: "GET" | "POST" | "PATCH" | "DELETE", url: string, payload?: object) {
  return testApp.app.inject({ method, url, payload });
}

async function written<T>(response: Awaited<ReturnType<typeof request>>) {
  expect(response.statusCode, response.body).toBe(200);
  return response.json() as { data: T; change: { id: string; label: string } | null };
}

const add = async (values: RoutineValues = outreach) => (await written<RoutineBlock>(await request("POST", routinePath, { values, timeZone: "UTC" }))).data;

const since = async (day = "2026-11-02", days = weekdays, from = "09:00", to = "10:00") => {
  const response = await request("POST", "/api/entities/blocks", { name: "Outreach", start: reminderOf({ at: at(day, from), timed: true }, "weekly", { days }), end: at(day, to), routine: true });
  return (await written<EntityRecord>(response)).data;
};

const change = (id: string, values: Partial<RoutineValues>) => request("PATCH", routineBlockPath(id), { values, timeZone: "UTC" });

const end = (id: string) => request("DELETE", routineDeletePath(id, "UTC"));

const changeDay = (id: string, day: string, scope: string, values: object) => request("PATCH", occurrencePath("blocks", id, day), { scope, values, timeZone: "UTC" });

const removeDay = (id: string, day: string, scope: "day" | "after" | "all" = "day") => request("DELETE", occurrenceDeletePath("blocks", id, day, scope, "UTC", "monday"));

const listed = async () => (await request("GET", routineQuery("UTC"))).json<RoutineBlock[]>();

const rows = async () => (await testApp.database.db.execute(sql`SELECT * FROM blocks ORDER BY id`)).rows;

const parts = async (of: string) =>
  (await testApp.database.db.execute(sql`SELECT series_day::text AS day, series_id = ${of} AS own FROM blocks WHERE series_id IS NOT NULL ORDER BY series_day`)).rows.map(
    (row) => `${row.day} ${row.own ? "own" : "ended"}`,
  );

const endedCopy = async () => (await testApp.database.db.execute(sql`SELECT id FROM blocks WHERE start_until IS NOT NULL`)).rows[0]?.id as string;

async function undo(changeId: string) {
  expect((await request("POST", `/api/changes/${changeId}/undo`, {})).statusCode).toBe(200);
}

async function week(from: string, to = daysAfter(from, 6)) {
  const answer: DatedAnswer = (await request("GET", datedQuery({ from, to, timeZone: "UTC", weekStart: "monday" }))).json();
  return answer.items.map((item) => `${item.day} ${item.at?.slice(11, 16)} ${item.title}${item.routine ? " R" : ""}`);
}

const days = (from: string, count: number, time: string, name = "Outreach R") => Array.from({ length: count }, (_, by) => `${daysAfter(from, by)} ${time} ${name}`);

describe("the Routine read", () => {
  test("lists live Routine Blocks by start, then name, and leaves out ended copies, deleted days and ordinary Blocks", async () => {
    await add({ ...outreach, name: "Prep", start: "13:00", end: "14:00" });
    await add({ ...outreach, name: "Calls" });
    const old = await since();
    await written(await removeDay(old.id, "2026-12-07"));
    await written(await change(old.id, { start: "08:00" }));
    await request("POST", "/api/entities/blocks", { name: "Once", start: reminderOf({ at: at(today, "09:00"), timed: true }, "never"), end: at(today, "10:00") });

    expect((await listed()).map((block) => `${block.start}-${block.end} ${block.name} ${block.days.join("")}`)).toEqual([
      "08:00-10:00 Outreach 12345",
      "09:00-10:00 Calls 12345",
      "13:00-14:00 Prep 12345",
    ]);
  });

  test("names its wall clocks in the zone asked, and a time zone is required", async () => {
    await written(await request("POST", routinePath, { values: outreach, timeZone: "Asia/Jerusalem" }));
    expect((await request("GET", routineQuery("Asia/Jerusalem"))).json<RoutineBlock[]>()[0]).toMatchObject({ start: "09:00", end: "10:00" });
    expect((await listed())[0]).toMatchObject({ start: "07:00", end: "08:00" });
    expect((await request("GET", routinePath)).json().message).toBe(copy.server.noTimeZoneError);
  });
});

describe("adding", () => {
  test("starts on the first chosen day from today, draws every week, and one Undo takes it away", async () => {
    const { data, change: made } = await written<RoutineBlock>(await request("POST", routinePath, { values: { ...outreach, days: [1, 3, 5] }, timeZone: "UTC" }));
    expect(data).toEqual({ id: data.id, ...outreach, days: [1, 3, 5] });
    expect(made?.label).toBe("Routine block “Outreach” added");
    expect(await week("2026-12-14")).toEqual(["2026-12-16 09:00 Outreach R", "2026-12-18 09:00 Outreach R"]);
    expect(await week("2026-12-21")).toEqual(["2026-12-21 09:00 Outreach R", "2026-12-23 09:00 Outreach R", "2026-12-25 09:00 Outreach R"]);

    await undo(made?.id as string);
    expect(await rows()).toEqual([]);
  });

  test("refuses values that cannot make a Routine Block, each by its own message", async () => {
    const refused = async (values: object) => (await request("POST", routinePath, { values, timeZone: "UTC" })).json().message;
    expect(await refused({ ...outreach, days: [] })).toBe(words.noDaysError(copy.records.blocks.days));
    expect(await refused({ ...outreach, end: "09:00" })).toBe(words.lengthError);
    expect(await refused({ ...outreach, start: "9am" })).toBe(words.clockError(copy.records.blocks.start));
    expect((await request("POST", routinePath, { values: outreach })).json().message).toBe(copy.server.noTimeZoneError);
    expect(await rows()).toEqual([]);
  });
});

describe("a Planner change", () => {
  test("with no past days changes the record in place, keeping its id, and one Undo restores the exact rows", async () => {
    const block = await add();
    const before = await rows();

    const { data, change: made } = await written<RoutineBlock>(await change(block.id, { name: "Reach Out" }));
    expect(data).toEqual({ ...block, name: "Reach Out" });
    expect(made?.label).toBe("“Outreach” renamed to “Reach Out”");
    expect(await rows()).toHaveLength(1);

    await undo(made?.id as string);
    expect(await rows()).toEqual(before);
  });

  test("with past days leaves the past as it was and changes from today: the id stays, past deleted days follow the past, later ones stay; one Undo restores the exact rows", async () => {
    const block = await since();
    await written(await removeDay(block.id, "2026-12-07"));
    await written(await removeDay(block.id, "2026-12-21"));
    const before = await rows();

    const { data, change: made } = await written<RoutineBlock>(await change(block.id, { start: "11:00", end: "12:00" }));
    expect(data).toMatchObject({ id: block.id, start: "11:00", end: "12:00" });
    expect(made?.label).toBe("Routine block “Outreach” moved");
    expect(await week("2026-12-07")).toEqual([...days("2026-12-08", 4, "09:00")]);
    expect(await week("2026-12-14")).toEqual([...days("2026-12-14", 2, "09:00"), ...days(today, 3, "11:00")]);
    expect(await week("2026-12-21")).toEqual(days("2026-12-22", 4, "11:00"));
    expect(await listed()).toEqual([{ ...outreach, id: block.id, start: "11:00", end: "12:00" }]);
    expect(await parts(block.id)).toEqual(["2026-12-07 ended", "2026-12-21 own"]);

    const dropped = await written<RoutineBlock>(await change(block.id, { days: [2, 3, 4, 5] }));
    expect(dropped.change?.label).toBe("Days of “Outreach” changed");
    const back = await written<RoutineBlock>(await change(block.id, { days: weekdays }));
    expect(await rows()).toHaveLength(4);
    expect(await week("2026-12-21")).toEqual(days("2026-12-22", 4, "11:00"));

    for (const done of [back, dropped]) await undo(done.change?.id as string);
    await undo(made?.id as string);
    expect(await rows()).toEqual(before);
  }, 30_000);

  test("that changes nothing makes no change", async () => {
    const block = await since();
    const before = await rows();
    const { data, change: made } = await written<RoutineBlock>(await change(block.id, { name: "Outreach", days: [5, 4, 3, 2, 1] }));
    expect(made).toBeNull();
    expect(data).toEqual({ ...outreach, id: block.id });
    expect(await rows()).toEqual(before);
  });

  test("leaves a day changed on the Calendar where the user put it", async () => {
    const block = await since();
    const moved = await written<EntityRecord>(
      await changeDay(block.id, "2026-12-18", "day", { start: reminderOf({ at: at("2026-12-18", "15:00"), timed: true }, "never"), end: at("2026-12-18", "16:00") }),
    );
    await written(await change(block.id, { start: "11:00", end: "12:00", name: "Calls" }));
    expect((await week("2026-12-14")).filter((line) => line.startsWith("2026-12-18"))).toEqual(["2026-12-18 15:00 Outreach"]);
    expect(moved.data.id).not.toBe(block.id);
  });

  test("of an ended copy, a deleted day, an ordinary Block or no record is refused", async () => {
    const block = await since();
    const skipped = await written<EntityRecord>(await removeDay(block.id, "2026-12-07"));
    await written(await change(block.id, { name: "Calls" }));
    const ended = await endedCopy();
    const once = await written<EntityRecord>(
      await request("POST", "/api/entities/blocks", { name: "Once", start: reminderOf({ at: at(today, "09:00"), timed: true }, "never"), end: at(today, "10:00") }),
    );

    expect((await change(ended, { name: "Late" })).json()).toMatchObject({ message: words.endedError });
    expect((await end(ended)).statusCode).toBe(409);
    for (const id of [skipped.data.id, once.data.id, "00000000-0000-7000-8000-000000000000", "nope"]) {
      const refused = await change(id, { name: "Late" });
      expect(refused.statusCode).toBe(404);
      expect(refused.json().message).toBe(words.goneError);
      expect((await end(id)).statusCode).toBe(404);
    }
    expect((await change(block.id, { end: "09:00" })).json().message).toBe(words.lengthError);
  });
});

describe("a Planner delete", () => {
  test("with past days ends it yesterday and drops its later deleted days, the past still draws, and one Undo restores the exact rows", async () => {
    const block = await since();
    await written(await removeDay(block.id, "2026-12-07"));
    await written(await removeDay(block.id, "2026-12-21"));
    const before = await rows();

    const { change: made } = await written(await end(block.id));
    expect(made?.label).toBe("Routine block “Outreach” deleted");
    expect(await week("2026-12-14")).toEqual(days("2026-12-14", 2, "09:00"));
    expect(await week("2026-12-07")).toHaveLength(4);
    expect(await listed()).toEqual([]);
    expect(await parts(block.id)).toEqual(["2026-12-07 own"]);

    await undo(made?.id as string);
    expect(await rows()).toEqual(before);
  });

  test("with no past days deletes it with its deleted days and keeps the days moved off it on the Calendar; one Undo restores the exact rows", async () => {
    const block = await add();
    await written(await removeDay(block.id, "2026-12-17"));
    await written(await changeDay(block.id, "2026-12-18", "day", { name: "Calls" }));
    const before = await rows();

    const { change: made } = await written(await end(block.id));
    expect(await week("2026-12-14")).toEqual(["2026-12-18 09:00 Calls"]);

    await undo(made?.id as string);
    expect(await rows()).toEqual(before);
  });
});

describe("a Calendar change to a Routine day", () => {
  test("deletes that day and makes an ordinary Block of it, notes too, the Planner unchanged; one Undo restores the exact rows", async () => {
    const block = await add();
    const before = await rows();
    const notes = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Call Dana" }] }] };

    const { data, change: made } = await written<EntityRecord>(await changeDay(block.id, "2026-12-17", "day", { name: "Calls", notes }));
    expect(made?.label).toBe("Block “Outreach” on Dec 17 changed");
    expect(data.id).not.toBe(block.id);
    expect(data.values).toMatchObject({ name: "Calls", notes, series: null, seriesDay: null, routine: false, start: reminderOf({ at: at("2026-12-17", "09:00"), timed: true }, "never") });
    expect(await week("2026-12-14")).toEqual(["2026-12-16 09:00 Outreach R", "2026-12-17 09:00 Calls", "2026-12-18 09:00 Outreach R"]);
    expect(await listed()).toEqual([block]);

    await undo(made?.id as string);
    expect(await rows()).toEqual(before);
  });

  test("to this and following or all days is refused, and a delete deletes that day alone", async () => {
    const block = await add();
    for (const scope of ["after", "all"] as const) {
      const refused = await changeDay(block.id, "2026-12-17", scope, { name: "Calls" });
      expect(refused.statusCode).toBe(400);
      expect(refused.json().message).toBe(copy.server.occurrences.routineError);
      expect((await removeDay(block.id, "2026-12-17", scope)).statusCode).toBe(400);
    }
    await written(await removeDay(block.id, "2026-12-17"));
    expect(await week("2026-12-14")).toEqual(["2026-12-16 09:00 Outreach R", "2026-12-18 09:00 Outreach R"]);
    expect(await listed()).toEqual([block]);
  });

  describe("to its notes and links alone", () => {
    async function noted() {
      const block = await since();
      const dana = (await written<EntityRecord>(await request("POST", "/api/entities/contacts", { name: "Dana Levi" }))).data;
      const notes = { type: "doc", content: [{ type: "paragraph", content: [{ type: "mention", attrs: { type: "contacts", id: dana.id, label: "Dana Levi" } }] }] };
      const links = [{ type: "contacts", id: dana.id }];
      const past = (await written<EntityRecord>(await changeDay(block.id, "2026-12-14", "day", { notes }))).data;
      const future = (await written<EntityRecord>(await changeDay(block.id, "2026-12-17", "day", { notes }))).data;
      const linked = (await written<EntityRecord>(await changeDay(block.id, "2026-12-17", "day", { links }))).data;
      const mentionedBy = async () =>
        (await request("GET", `/api/mentions?to=${dana.id}`))
          .json<{ id: string }[]>()
          .map((row) => row.id)
          .toSorted();
      return { block, notes, links, past, future, linked, mentionedBy };
    }

    const valuesOf = async (id: string) => (await request("GET", `/api/entities/blocks/${id}`)).json<EntityRecord>().values;

    test("keeps that day on the Routine, with both on one Block", async () => {
      const { block, notes, links, past, future, linked, mentionedBy } = await noted();
      expect(linked.id).toBe(future.id);
      expect(linked.values).toMatchObject({ series: block.id, seriesDay: "2026-12-17", skipped: false, routine: true, notes, links });
      expect(await week("2026-12-14")).toEqual(days("2026-12-14", 5, "09:00"));
      const { items } = (await request("GET", datedQuery({ from: "2026-12-14", to: "2026-12-18", timeZone: "UTC", weekStart: "monday" }))).json<DatedAnswer>();
      expect(items.find((item) => item.day === "2026-12-17")?.linked).toEqual({ title: "Dana Levi", more: 0 });
      expect(items.find((item) => item.day === "2026-12-16")?.linked).toBeUndefined();
      expect(await mentionedBy()).toEqual([past.id, future.id].toSorted());
    });

    test("follows a Planner change from today, and the past day follows the ended copy; one Undo restores the exact rows", async () => {
      const { block, notes, links, past, future } = await noted();
      const before = await rows();
      const { change: moved } = await written<RoutineBlock>(await change(block.id, { name: "Calls", start: "11:00", end: "12:00" }));
      expect(await week("2026-12-14")).toEqual([...days("2026-12-14", 2, "09:00"), ...days("2026-12-16", 3, "11:00", "Calls R")]);
      expect(await valuesOf(future.id)).toMatchObject({ name: "Calls", notes, links, routine: true, series: block.id });
      expect(await valuesOf(past.id)).toMatchObject({ name: "Outreach", notes, routine: true, series: await endedCopy() });

      await undo(moved?.id as string);
      expect(await rows()).toEqual(before);
    });

    test("becomes an ordinary Block when the Planner drops its weekday; one Undo restores the exact rows", async () => {
      const { block, notes, links, future } = await noted();
      const before = await rows();
      const { change: dropped } = await written<RoutineBlock>(await change(block.id, { days: [1, 2, 3, 5] }));
      expect(await valuesOf(future.id)).toMatchObject({ name: "Outreach", notes, links, routine: false, series: null, seriesDay: null });
      expect((await week("2026-12-14")).filter((line) => line.startsWith("2026-12-17"))).toEqual(["2026-12-17 09:00 Outreach"]);

      await undo(dropped?.id as string);
      expect(await rows()).toEqual(before);
    });

    test("moves with the day when a Calendar change detaches it, and Undo brings it back", async () => {
      const { block, notes, links, past, future, mentionedBy } = await noted();
      const { data: own, change: renamed } = await written<EntityRecord>(await changeDay(block.id, "2026-12-17", "day", { name: "Special" }));
      expect(own.id).not.toBe(future.id);
      expect(own.values).toMatchObject({ name: "Special", notes, links, series: null, routine: false });
      expect(await valuesOf(future.id)).toMatchObject({ skipped: true, notes: null, links: [] });
      expect(await mentionedBy()).toEqual([past.id, own.id].toSorted());

      await undo(renamed?.id as string);
      expect(await mentionedBy()).toEqual([past.id, future.id].toSorted());
    });

    test("goes with the day when the Calendar deletes it, and Undo brings it back", async () => {
      const { block, past, future, mentionedBy } = await noted();
      const { change: deleted } = await written<EntityRecord>(await removeDay(block.id, "2026-12-17"));
      expect(await mentionedBy()).toEqual([past.id]);

      await undo(deleted?.id as string);
      expect(await mentionedBy()).toEqual([past.id, future.id].toSorted());
    });

    test("stays as an ordinary Block when the Routine Block is deleted; one Undo restores the exact rows", async () => {
      const { block, notes, links, future } = await noted();
      const before = await rows();
      const { change: ended } = await written(await end(block.id));
      expect(await valuesOf(future.id)).toMatchObject({ series: null, seriesDay: null, routine: false, notes, links });

      await undo(ended?.id as string);
      expect(await rows()).toEqual(before);
    });

    test("leaves no row behind once both are cleared; one Undo restores the exact rows", async () => {
      const { block, notes, future } = await noted();
      const { data: unlinked } = await written<EntityRecord>(await changeDay(block.id, "2026-12-17", "day", { links: [] }));
      expect(unlinked.values).toMatchObject({ notes, links: [] });
      const before = await rows();
      const { data, change: cleared } = await written<EntityRecord>(await changeDay(block.id, "2026-12-17", "day", { notes: null }));
      expect(data).toMatchObject({ id: future.id, values: { notes: null, links: [] } });
      expect(await parts(block.id)).toEqual(["2026-12-14 own"]);
      expect(await week("2026-12-14")).toEqual(days("2026-12-14", 5, "09:00"));

      await undo(cleared?.id as string);
      expect(await rows()).toEqual(before);
    });
  });
});

describe("the note of a Routine Block", () => {
  const text = (value: string) => ({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: value }] }] });
  const valuesOf = async (id: string) => (await request("GET", `/api/entities/blocks/${id}`)).json<EntityRecord>().values;

  async function shownOn(day: string) {
    const { items } = (await request("GET", datedQuery({ from: day, to: day, timeZone: "UTC", weekStart: "monday" }))).json<DatedAnswer>();
    const item = items.find((each) => each.type === "blocks" && each.routine);
    const own = await valuesOf(item?.id as string);
    return routineDayNotes(own, item?.series ? await valuesOf(item.series) : own);
  }

  test("set in the Planner it shows on every day from today, past days keep the old one, and a day's own or emptied note stays; one Undo restores the exact rows", async () => {
    const block = await since();
    await written(await change(block.id, { notes: text("First") }));
    expect(await shownOn("2026-12-15")).toBeNull();
    for (const day of [today, "2026-12-17", "2026-12-18", "2026-12-21"]) expect(await shownOn(day)).toEqual(text("First"));

    await written(await changeDay(block.id, "2026-12-17", "day", { notes: text("Own") }));
    await written(await changeDay(block.id, "2026-12-18", "day", { notes: null }));
    const before = await rows();
    const { data, change: made } = await written<RoutineBlock>(await change(block.id, { notes: text("Second") }));
    expect(data.notes).toEqual(text("Second"));
    expect((await listed())[0]?.notes).toEqual(text("Second"));
    expect(made?.label).toBe("Notes of “Outreach” changed");
    expect(await shownOn(today)).toEqual(text("Second"));
    expect(await shownOn("2026-12-17")).toEqual(text("Own"));
    expect(await shownOn("2026-12-18")).toBeNull();
    expect(await shownOn("2026-12-21")).toEqual(text("Second"));

    await undo(made?.id as string);
    expect(await rows()).toEqual(before);
  });

  test("past days keep it through a later change, with their own notes too", async () => {
    const block = await since("2026-11-02", weekdays);
    await written(await request("PATCH", `/api/entities/blocks/${block.id}`, { notes: text("Old") }));
    await written(await changeDay(block.id, "2026-12-14", "day", { notes: text("Monday") }));
    await written(await change(block.id, { notes: text("New") }));
    expect(await shownOn("2026-12-14")).toEqual(text("Monday"));
    expect(await shownOn("2026-12-15")).toEqual(text("Old"));
    expect(await shownOn(today)).toEqual(text("New"));
    const { change: same } = await written<RoutineBlock>(await change(block.id, { notes: text("New") }));
    expect(same).toBeNull();
  });

  test("a mention in it lists once however often the Planner changes, with the person's current name", async () => {
    const block = await since();
    const dana = (await written<EntityRecord>(await request("POST", "/api/entities/contacts", { name: "Dana Levi" }))).data;
    const doc = { type: "doc", content: [{ type: "paragraph", content: [{ type: "mention", attrs: { type: "contacts", id: dana.id, label: "Dana Levi" } }] }] };
    await written(await request("PATCH", `/api/entities/blocks/${block.id}`, { notes: doc }));
    await written(await change(block.id, { name: "Calls", start: "08:00" }));
    const amit = (await written<EntityRecord>(await request("POST", "/api/entities/contacts", { name: "Amit Bar" }))).data;
    await written(await changeDay(block.id, "2026-12-17", "day", { links: [{ type: "contacts", id: amit.id }] }));
    const mentionedBy = (await request("GET", `/api/mentions?to=${dana.id}`)).json<{ id: string }[]>();
    expect(mentionedBy.map((row) => row.id)).toEqual([block.id]);

    await written(await request("PATCH", `/api/entities/contacts/${dana.id}`, { name: "Dana Cohen" }));
    expect(JSON.stringify((await listed())[0]?.notes)).toContain("Dana Cohen");
  });

  test("goes along with a linked day that leaves the Routine, and an emptied day alone leaves nothing behind", async () => {
    const block = await add({ ...outreach, notes: text("Shared") });
    const dana = (await written<EntityRecord>(await request("POST", "/api/entities/contacts", { name: "Dana Levi" }))).data;
    const linked = (await written<EntityRecord>(await changeDay(block.id, "2026-12-17", "day", { links: [{ type: "contacts", id: dana.id }] }))).data;
    await written(await changeDay(block.id, "2026-12-18", "day", { notes: null }));
    await written(await end(block.id));
    expect(await rows()).toHaveLength(1);
    expect(await valuesOf(linked.id)).toMatchObject({ series: null, routine: false, notes: text("Shared"), notesCleared: false });
  });
});

test("Search finds a Routine Block once, not its ended copies", async () => {
  const block = await since();
  await written(await change(block.id, { start: "08:00" }));
  await written(await change(block.id, { start: "07:00" }));
  await add({ ...outreach, name: "Outreach Calls" });
  const hits = (await request("GET", "/api/search?q=outreach&types=blocks")).json<RecordHit[]>();
  expect(hits.map((hit) => hit.record.id).toSorted()).toEqual([block.id, (await listed()).find((one) => one.name === "Outreach Calls")?.id].toSorted());
});

describe("statements", () => {
  const many = async (count: number, day: (index: number) => string) => {
    const block = await since("2026-06-01", [0, 1, 2, 3, 4, 5, 6]);
    for (let index = 0; index < count; index++) await written(await removeDay(block.id, day(index)));
    return block.id;
  };
  const past = (index: number) => daysAfter("2026-06-02", index);
  const later = (index: number) => daysAfter("2026-12-17", index);

  test("a read takes one statement however many Routine Blocks there are", async () => {
    await add();
    const one = await countStatements(() => request("GET", routineQuery("UTC")));
    for (let index = 0; index < 20; index++) await add({ ...outreach, name: `Block ${index}` });
    expect(await countStatements(() => request("GET", routineQuery("UTC")))).toBe(one);
    expect(one).toBe(1);
  });

  test("a change and a delete take as many statements with thirty deleted days as with one", async () => {
    const [few, lots] = [await many(1, past), await many(30, past)];
    expect(await countStatements(() => change(lots, { name: "Calls" }))).toBe(await countStatements(() => change(few, { name: "Calls" })));
    const [fewLater, lotsLater] = [await many(1, later), await many(30, later)];
    expect(await countStatements(() => end(lotsLater))).toBe(await countStatements(() => end(fewLater)));
    const [fresh, other] = [await add(), await add()];
    await written(await removeDay(other.id, "2026-12-17"));
    expect(await countStatements(() => change(other.id, { name: "Calls" }))).toBe(await countStatements(() => change(fresh.id, { name: "Calls" })));
    expect(await countStatements(() => changeDay(other.id, "2026-12-18", "day", { name: "Calls" }))).toBe(await countStatements(() => changeDay(fresh.id, "2026-12-18", "day", { name: "Calls" })));
  }, 60_000);

  test("changing times takes as many statements with thirty noted future days as with one", async () => {
    const noted = async (count: number) => {
      const block = await since("2026-12-16", [0, 1, 2, 3, 4, 5, 6]);
      const doc = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Note" }] }] };
      for (let index = 0; index < count; index++) await written(await changeDay(block.id, later(index), "day", { notes: doc }));
      return block.id;
    };
    const [few, lots] = [await noted(1), await noted(30)];
    expect(await countStatements(() => change(lots, { name: "Calls", start: "10:00", end: "11:00" }))).toBe(await countStatements(() => change(few, { name: "Calls", start: "10:00", end: "11:00" })));
  }, 60_000);
});
