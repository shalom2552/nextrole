import {
  blockValues,
  changeLabel,
  copy,
  type DatedAnswer,
  datedQuery,
  dayNumber,
  daysAfter,
  type EntityRecord,
  occurrenceDeletePath,
  occurrencePath,
  type Reminder,
  reminderOf,
} from "@nextrole/shared";
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, test } from "vitest";
import { blocks, contacts, mentions } from "../db/schema.js";
import { withoutJournal } from "../journal/journal.js";
import { countStatements, createTestApp, type TestApp, whileHeld } from "../test-app.js";

let testApp: TestApp;

const words = copy.server.occurrences;
const block = copy.terms.block;
const at = (day: string, time: string) => `${day}T${time}:00.000Z`;
const weekdays = [1, 2, 3, 4, 5];
const rule = (repeat: Reminder["repeat"], days: number[] = [], until: string | null = null, anchor: number | null = null) => ({ repeat, days, until, anchor });
type Rule = ReturnType<typeof rule>;
const times = (day: string, from: string, to: string, { repeat, days, until, anchor }: Rule = rule("never")) => ({
  start: reminderOf({ at: at(day, from), timed: true }, repeat, { days, anchor, until }),
  end: at(day, to),
});

beforeAll(async () => {
  testApp = await createTestApp({ now: () => new Date(at("2026-11-23", "12:00")) });
});

afterAll(async () => {
  await testApp.close();
});

beforeEach(async () => {
  await withoutJournal(testApp.database.db, async (tx) => {
    await tx.delete(blocks);
    await tx.delete(mentions);
    await tx.delete(contacts);
  });
});

function request(method: "GET" | "POST" | "PATCH" | "DELETE", url: string, payload?: object) {
  return testApp.app.inject({ method, url, payload });
}

async function create(values: object, slug = "blocks"): Promise<EntityRecord> {
  const response = await request("POST", `/api/entities/${slug}`, values);
  expect(response.statusCode, response.body).toBe(200);
  return response.json().data;
}

const outreach = () => create({ name: "Outreach", ...times("2026-11-16", "09:00", "10:00", rule("weekly", weekdays)) });

const change = (id: string, day: string, scope: string, values: object, timeZone = "UTC", whole?: object) =>
  request("PATCH", occurrencePath("blocks", id, day), { scope, values, ...(whole && { whole }), timeZone });

const remove = (id: string, day: string, scope: "day" | "after" | "all") => request("DELETE", occurrenceDeletePath("blocks", id, day, scope, "UTC", "monday"));

async function written(response: Awaited<ReturnType<typeof request>>) {
  expect(response.statusCode, response.body).toBe(200);
  return response.json() as { data: EntityRecord; change: { id: string; label: string } };
}

const rows = async () => (await testApp.database.db.execute(sql`SELECT * FROM blocks ORDER BY id`)).rows;

async function undo(changeId: string) {
  expect((await request("POST", `/api/changes/${changeId}/undo`, {})).statusCode).toBe(200);
}

async function week(from: string, to = daysAfter(from, 6)) {
  const lines: string[] = [];
  for (let start = from; start <= to; start = daysAfter(start, 7)) {
    const end = daysAfter(start, Math.min(6, dayNumber(to) - dayNumber(start)));
    const answer: DatedAnswer = (await request("GET", datedQuery({ from: start, to: end, timeZone: "UTC", weekStart: "monday" }))).json();
    lines.push(...answer.items.map((item) => `${item.day} ${item.at?.slice(11, 16)} ${item.title}`));
  }
  return lines;
}

const notes = (text: string) => ({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text }] }] });

const mentioning = async (name: string) => {
  const contact = await create({ name }, "contacts");
  return { contact, doc: { type: "doc", content: [{ type: "paragraph", content: [{ type: "mention", attrs: { type: "contacts", id: contact.id, label: name } }] }] } };
};

const mentionedBy = async (id: string) => (await request("GET", `/api/mentions?to=${id}`)).json<{ id: string }[]>().map((row) => row.id);

const outreachWeek = ["2026-11-23 09:00 Outreach", "2026-11-24 09:00 Outreach", "2026-11-25 09:00 Outreach", "2026-11-26 09:00 Outreach", "2026-11-27 09:00 Outreach"];

describe("only this day", () => {
  test("a change writes one Block for that day, the rest of the series stays, and one Undo restores the exact rows", async () => {
    const series = await outreach();
    const before = await rows();

    const { data, change: made } = await written(await change(series.id, "2026-11-24", "day", times("2026-11-24", "11:00", "12:00")));
    expect(made.label).toBe(changeLabel.occurrence(block, "Outreach", "2026-11-24", "day", "changed"));
    expect(made.label).toBe("Block “Outreach” on Nov 24 changed");
    expect(data.values).toMatchObject({ name: "Outreach", ...times("2026-11-24", "11:00", "12:00"), series: series.id, seriesDay: "2026-11-24", skipped: false });
    expect(await week("2026-11-23")).toEqual(outreachWeek.with(1, "2026-11-24 11:00 Outreach"));

    await undo(made.id);
    expect(await rows()).toEqual(before);
  });

  test("two changes on one day leave one Block for it, the second keeps what the first changed, and that Block's own id names the same day", async () => {
    const series = await outreach();
    await written(await change(series.id, "2026-11-24", "day", times("2026-11-24", "11:00", "12:00")));
    const { data: part } = await written(await change(series.id, "2026-11-24", "day", { name: "Calls" }));
    expect(await rows()).toHaveLength(2);
    expect(await week("2026-11-23")).toEqual(outreachWeek.with(1, "2026-11-24 11:00 Calls"));

    await written(await change(part.id, "2026-11-24", "day", { end: at("2026-11-24", "13:00") }));
    expect(await rows()).toHaveLength(2);
    expect((await request("GET", `/api/entities/blocks/${part.id}`)).json().values.end).toBe(at("2026-11-24", "13:00"));

    const elsewhere = await change(part.id, "2026-11-25", "day", { name: "Calls" });
    expect(elsewhere.statusCode).toBe(400);
    expect(elsewhere.json().message).toBe(words.notOccurrenceError);
  });

  test("a delete hides that day, and one Undo restores the exact rows", async () => {
    const series = await outreach();
    const before = await rows();

    const { change: made } = await written(await remove(series.id, "2026-11-24", "day"));
    expect(made.label).toBe(changeLabel.occurrence(block, "Outreach", "2026-11-24", "day", "deleted"));
    expect(await week("2026-11-23")).toEqual(outreachWeek.toSpliced(1, 1));

    await undo(made.id);
    expect(await rows()).toEqual(before);
  });

  test("a deleted day refuses every write, by the series or by its own id, and Undo still brings it back", async () => {
    const series = await outreach();
    const { data: part, change: made } = await written(await remove(series.id, "2026-11-24", "day"));
    const after = await rows();

    for (const scope of ["day", "after", "all"] as const) {
      for (const id of [series.id, part.id]) {
        const changed = await change(id, "2026-11-24", scope, { name: "Ghost" });
        expect(changed.statusCode).toBe(409);
        expect(changed.json().message).toBe(words.deletedError);
        expect((await remove(id, "2026-11-24", scope)).statusCode).toBe(409);
      }
    }
    expect(await rows()).toEqual(after);

    await undo(made.id);
    expect(await week("2026-11-23")).toEqual(outreachWeek);
    await written(await change(series.id, "2026-11-24", "day", { name: "Back" }));
  });

  test("a past day changes on its own, and a changed past day can be deleted", async () => {
    const series = await outreach();
    const { data: part } = await written(await change(series.id, "2026-11-18", "day", { name: "Earlier" }));
    expect(await week("2026-11-16", "2026-11-20")).toContain("2026-11-18 09:00 Earlier");
    await written(await remove(part.id, "2026-11-18", "day"));
    expect(await week("2026-11-16", "2026-11-20")).toEqual(["2026-11-16", "2026-11-17", "2026-11-19", "2026-11-20"].map((day) => `${day} 09:00 Outreach`));
  });

  test("saving a changed day again with the same values makes no change", async () => {
    const series = await outreach();
    await written(await change(series.id, "2026-11-24", "day", times("2026-11-24", "11:00", "12:00")));
    const again = await written(await change(series.id, "2026-11-24", "day", times("2026-11-24", "11:00", "12:00")));
    expect(again.change).toBeNull();
  });

  test("a changed day stores no notes: it shows the series' notes, notes sent for it alone are refused, and a mention lists the Block once", async () => {
    const { contact, doc } = await mentioning("Dana Levi");
    const series = await create({ name: "Outreach", notes: doc, ...times("2026-11-16", "09:00", "10:00", rule("weekly", weekdays)) });
    const { data: part } = await written(await change(series.id, "2026-11-24", "day", { name: "Calls" }));
    const { data: deleted } = await written(await remove(series.id, "2026-11-25", "day"));
    expect(part.values.notes).toBeNull();
    expect(deleted.values.notes).toBeNull();

    const refused = await change(series.id, "2026-11-26", "day", { notes: notes("Only today") });
    expect(refused.statusCode).toBe(400);
    expect(refused.json().message).toBe(words.wholeError(copy.terms.notes.title));
    expect(await mentionedBy(contact.id)).toEqual([series.id]);
  });

  test("whole-series notes sent alongside a single-day change write both in one Undo, and non-whole keys in whole are refused", async () => {
    const series = await outreach();
    const before = await rows();
    const { data: part, change: made } = await written(await change(series.id, "2026-11-24", "day", { name: "Calls" }, "UTC", { notes: notes("Shared") }));
    expect(part.values).toMatchObject({ name: "Calls", notes: null });
    expect((await request("GET", `/api/entities/blocks/${series.id}`)).json().values.notes).toEqual(notes("Shared"));

    const bad = await change(series.id, "2026-11-25", "day", { name: "Other" }, "UTC", { name: "Bad" });
    expect(bad.statusCode).toBe(400);
    expect(bad.json().message).toBe(words.wholeOnlyError(copy.records.blocks.name));

    await undo(made.id);
    expect(await rows()).toEqual(before);
  });

  test("a new repeat is refused: it changes only from this day on", async () => {
    const series = await outreach();
    const daily = await change(series.id, "2026-11-24", "day", times("2026-11-24", "09:00", "10:00", rule("daily")));
    expect(daily.statusCode).toBe(400);
    expect(daily.json().message).toBe(words.repeatError);
    expect((await change(series.id, "2026-11-24", "day", times("2026-11-24", "11:00", "12:00", rule("weekly", weekdays)))).statusCode).toBe(200);
  });
});

describe("this and following", () => {
  test("from a later day ends the series the day before, drops its changed days from then, and starts a new series with the edits; one Undo restores the exact rows", async () => {
    const series = await outreach();
    await written(await change(series.id, "2026-11-24", "day", times("2026-11-24", "11:00", "12:00")));
    await written(await change(series.id, "2026-11-26", "day", times("2026-11-26", "15:00", "16:00")));
    const before = await rows();

    const { data, change: made } = await written(await change(series.id, "2026-11-25", "after", { name: "Calls", ...times("2026-11-25", "14:00", "15:00", rule("weekly", weekdays)) }));
    expect(made.label).toBe(changeLabel.occurrence(block, "Outreach", "2026-11-25", "after", "changed"));
    expect(made.label).toBe("Block “Outreach” changed from Nov 25 on");
    expect(data.values).toMatchObject({ name: "Calls", ...times("2026-11-25", "14:00", "15:00", rule("weekly", weekdays)), series: null, seriesDay: null });
    expect(await week("2026-11-23")).toEqual(["2026-11-23 09:00 Outreach", "2026-11-24 11:00 Outreach", "2026-11-25 14:00 Calls", "2026-11-26 14:00 Calls", "2026-11-27 14:00 Calls"]);
    expect((await request("GET", `/api/entities/blocks/${series.id}`)).json().values.start).toEqual(times("2026-11-16", "09:00", "10:00", rule("weekly", weekdays, "2026-11-24")).start);
    expect(await rows()).toHaveLength(3);

    await undo(made.id);
    expect(await rows()).toEqual(before);
  });

  test("with only a new name, the new series keeps the series' times", async () => {
    const series = await outreach();
    await written(await change(series.id, "2026-11-25", "after", { name: "Calls" }));
    expect(await week("2026-11-23")).toEqual(["2026-11-23 09:00 Outreach", "2026-11-24 09:00 Outreach", "2026-11-25 09:00 Calls", "2026-11-26 09:00 Calls", "2026-11-27 09:00 Calls"]);
  });

  test("the new series takes the series' notes, and new ones sent with a change reach both series in one Undo", async () => {
    const series = await create({ name: "Outreach", notes: notes("Old"), ...times("2026-11-16", "09:00", "10:00", rule("weekly", weekdays)) });
    const { data: kept } = await written(await change(series.id, "2026-11-24", "after", { name: "Calls" }));
    expect(kept.values.notes).toEqual(notes("Old"));
    const before = await rows();
    const { contact, doc } = await mentioning("Dana Levi");
    const { data: fresh, change: made } = await written(await change(kept.id, "2026-11-26", "after", { name: "Interviews", notes: doc }));
    expect(fresh.values).toMatchObject({ name: "Interviews", notes: doc });
    expect((await request("GET", `/api/entities/blocks/${kept.id}`)).json().values).toMatchObject({ name: "Calls", notes: doc });
    expect((await request("GET", `/api/entities/blocks/${series.id}`)).json().values.notes).toEqual(notes("Old"));
    expect((await mentionedBy(contact.id)).toSorted()).toEqual([kept.id, fresh.id].toSorted());

    await undo(made.id);
    expect(await rows()).toEqual(before);
  });

  test("a new repeat starts on the day, and Never leaves one Block on it", async () => {
    const daily = await outreach();
    await written(await change(daily.id, "2026-11-25", "after", times("2026-11-25", "09:00", "10:00", rule("daily"))));
    expect(await week("2026-11-23")).toEqual([...outreachWeek, "2026-11-28 09:00 Outreach", "2026-11-29 09:00 Outreach"]);

    await withoutJournal(testApp.database.db, (tx) => tx.delete(blocks));
    const stopped = await outreach();
    await written(await change(stopped.id, "2026-11-25", "after", times("2026-11-25", "09:00", "10:00")));
    expect(await week("2026-11-23", "2026-12-04")).toEqual(outreachWeek.slice(0, 3));
  });

  test("a move to another weekday or day of the month keeps landing there", async () => {
    const wednesdays = await create({ name: "Outreach", ...times("2026-11-18", "09:00", "10:00", rule("weekly", [3])) });
    await written(await change(wednesdays.id, "2026-11-25", "after", times("2026-11-26", "09:00", "10:00", rule("weekly", [3]))));
    expect(await week("2026-11-23", "2026-12-06")).toEqual(["2026-11-26 09:00 Outreach", "2026-12-03 09:00 Outreach"]);

    const monthly = await create({ name: "Review", ...times("2026-11-15", "09:00", "10:00", rule("monthly")) });
    await written(await change(monthly.id, "2026-12-15", "after", times("2026-12-16", "09:00", "10:00", rule("monthly"))));
    expect((await week("2026-12-10", "2027-01-20")).filter((line) => line.endsWith("Review"))).toEqual(["2026-12-16 09:00 Review", "2027-01-16 09:00 Review"]);
  });

  test("a new set of weekdays that leaves out the day starts on the next chosen one", async () => {
    const series = await outreach();
    await written(await change(series.id, "2026-11-25", "after", times("2026-11-25", "09:00", "10:00", rule("weekly", [1, 5]))));
    expect(await week("2026-11-23", "2026-12-06")).toEqual([
      "2026-11-23 09:00 Outreach",
      "2026-11-24 09:00 Outreach",
      "2026-11-27 09:00 Outreach",
      "2026-11-30 09:00 Outreach",
      "2026-12-04 09:00 Outreach",
    ]);
  });

  test("a second change waiting on the first plans from what the first wrote", async () => {
    const series = await create({ name: "Outreach", ...times("2026-11-23", "09:00", "10:00", rule("daily")) });
    const response = await whileHeld(
      testApp.database.db,
      (tx) => tx.execute(sql`SELECT id FROM blocks WHERE id = ${series.id} FOR UPDATE`),
      () => change(series.id, "2026-12-03", "after", { name: "Calls" }),
      (tx) => tx.execute(sql`UPDATE blocks SET start_until = '2026-11-30' WHERE id = ${series.id}`),
    );
    expect(response.statusCode).toBe(400);
    expect(response.json().message).toBe(words.notOccurrenceError);
    expect((await request("GET", `/api/entities/blocks/${series.id}`)).json().values.start.until).toBe("2026-11-30");
  });

  test("a monthly series on the 31st split on a short month keeps its day of the month", async () => {
    const monthly = await create({ name: "Review", ...times("2026-10-31", "09:00", "10:00", rule("monthly")) });
    await written(await change(monthly.id, "2026-11-30", "after", { name: "Monthly Review" }));
    expect(await week("2026-11-30", "2026-12-31")).toEqual(["2026-11-30 09:00 Monthly Review", "2026-12-31 09:00 Monthly Review"]);
  });

  test("a series every 2 weeks split from a later day keeps its weeks, and its off weeks are not its days", async () => {
    const start = reminderOf({ at: at("2026-11-16", "09:00"), timed: true }, "weekly", { days: [1, 3], every: 2 });
    const series = await create({ name: "Review", start, end: at("2026-11-16", "10:00") });
    expect((await change(series.id, "2026-11-23", "day", { name: "Calls" })).json().message).toBe(words.notOccurrenceError);
    await written(await change(series.id, "2026-12-02", "after", { name: "Calls" }));
    expect(await week("2026-11-16", "2026-12-20")).toEqual([
      "2026-11-16 09:00 Review",
      "2026-11-18 09:00 Review",
      "2026-11-30 09:00 Review",
      "2026-12-02 09:00 Calls",
      "2026-12-14 09:00 Calls",
      "2026-12-16 09:00 Calls",
    ]);
  });

  test("a delete from a later day ends the series the day before and drops its changed days from then; one Undo restores the exact rows", async () => {
    const series = await outreach();
    await written(await change(series.id, "2026-11-26", "day", times("2026-11-26", "15:00", "16:00")));
    const before = await rows();

    const { change: made } = await written(await remove(series.id, "2026-11-25", "after"));
    expect(made.label).toBe(changeLabel.occurrence(block, "Outreach", "2026-11-25", "after", "deleted"));
    expect(await week("2026-11-23")).toEqual(outreachWeek.slice(0, 2));
    expect(await rows()).toHaveLength(1);

    await undo(made.id);
    expect(await rows()).toEqual(before);
  });

  test("from the first day, a change edits the whole series and a delete deletes it with its days; each Undo restores the exact rows", async () => {
    const series = await create({ name: "Outreach", ...times("2026-11-30", "09:00", "10:00", rule("weekly", weekdays)) });
    await written(await change(series.id, "2026-12-01", "day", times("2026-12-01", "11:00", "12:00")));
    const before = await rows();

    const { data, change: changed } = await written(await change(series.id, "2026-11-30", "after", { name: "Calls" }));
    expect(data.id).toBe(series.id);
    expect(await rows()).toHaveLength(1);
    expect(await week("2026-11-30")).toEqual(["2026-11-30", "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04"].map((day) => `${day} 09:00 Calls`));
    await undo(changed.id);
    expect(await rows()).toEqual(before);

    const { change: deleted } = await written(await remove(series.id, "2026-11-30", "after"));
    expect(deleted.label).toBe(changeLabel.occurrence(block, "Outreach", "2026-11-30", "after", "deleted"));
    expect(await rows()).toEqual([]);
    await undo(deleted.id);
    expect(await rows()).toEqual(before);
  });

  test("on a past day is refused", async () => {
    const series = await outreach();
    for (const refused of [await change(series.id, "2026-11-20", "after", { name: "Calls" }), await remove(series.id, "2026-11-20", "after")]) {
      expect(refused.statusCode).toBe(409);
      expect(refused.json().message).toBe(words.pastError);
    }
  });

  test("takes as many statements with fifty changed days after the day as with one", async () => {
    const pair = async () => {
      const series = await Promise.all([1, 50].map(() => create({ name: "Outreach", ...times("2026-11-23", "09:00", "10:00", rule("daily")) })));
      for (const [index, parts] of [1, 50].entries()) {
        const { id } = series[index] as EntityRecord;
        for (let day = 0; day < parts; day++) {
          const on = new Date(Date.parse(at("2026-11-26", "11:00")) + day * 86_400_000).toISOString();
          await create({ name: "Outreach", start: { at: on, timed: true }, end: on.replace("11:00", "12:00"), series: id, seriesDay: on.slice(0, 10) });
        }
      }
      return series.map((record) => record.id);
    };
    const [fewChange, manyChange] = await pair();
    const changed = [
      await countStatements(() => change(fewChange as string, "2026-11-25", "after", { name: "Calls" })),
      await countStatements(() => change(manyChange as string, "2026-11-25", "after", { name: "Calls" })),
    ];
    expect(changed[1]).toBe(changed[0]);
    const [fewDelete, manyDelete] = await pair();
    const deleted = [await countStatements(() => remove(fewDelete as string, "2026-11-25", "after")), await countStatements(() => remove(manyDelete as string, "2026-11-25", "after"))];
    expect(deleted[1]).toBe(deleted[0]);
  });
});

describe("all days", () => {
  test("a new name or color changes the series, past days too; a day that changed that itself keeps it, the others take it; one Undo restores the exact rows", async () => {
    const series = await outreach();
    await written(await change(series.id, "2026-11-24", "day", { name: "Calls" }));
    await written(await change(series.id, "2026-11-25", "day", times("2026-11-25", "11:00", "12:00")));
    await written(await remove(series.id, "2026-11-26", "day"));
    const before = await rows();

    const { data, change: made } = await written(await change(series.id, "2026-11-27", "all", { name: "Reach Out" }));
    expect(made.label).toBe(changeLabel.occurrence(block, "Outreach", "2026-11-27", "all", "changed"));
    expect(made.label).toBe("All blocks “Outreach” changed");
    expect(data.id).toBe(series.id);
    expect(await week("2026-11-23")).toEqual(["2026-11-23 09:00 Reach Out", "2026-11-24 09:00 Calls", "2026-11-25 11:00 Reach Out", "2026-11-27 09:00 Reach Out"]);
    expect(await week("2026-11-16", "2026-11-17")).toEqual(["2026-11-16 09:00 Reach Out", "2026-11-17 09:00 Reach Out"]);

    await undo(made.id);
    expect(await rows()).toEqual(before);
  });

  test("new notes go on the series alone, from any day, and its changed days still store none", async () => {
    const series = await outreach();
    const { data: part } = await written(await change(series.id, "2026-11-24", "day", { name: "Calls" }));

    const { data } = await written(await change(part.id, "2026-11-24", "all", { notes: notes("Ask about referrals") }));
    expect(data.id).toBe(series.id);
    expect(data.values.notes).toEqual(notes("Ask about referrals"));
    expect((await request("GET", `/api/entities/blocks/${part.id}`)).json().values).toMatchObject({ name: "Calls", notes: null });
  });

  test("new notes sent with a new name go on the one series, so a mention lists it once; one Undo restores the exact rows", async () => {
    const series = await outreach();
    await written(await change(series.id, "2026-11-24", "day", times("2026-11-24", "15:00", "16:00")));
    const { contact, doc } = await mentioning("Dana Levi");
    const before = await rows();
    const { data, change: made } = await written(await change(series.id, "2026-11-25", "all", { name: "Calls", notes: doc }));
    expect(data.values).toMatchObject({ name: "Calls", notes: doc });
    expect(await mentionedBy(contact.id)).toEqual([series.id]);

    await undo(made.id);
    expect(await rows()).toEqual(before);
  });

  test("a new time moves the series' time of day from its first day, a day that changed only its name moves with it, a day with its own time keeps it; one Undo restores the exact rows", async () => {
    const series = await outreach();
    await written(await change(series.id, "2026-11-24", "day", times("2026-11-24", "15:00", "16:00")));
    await written(await change(series.id, "2026-11-26", "day", { name: "Calls" }));
    const before = await rows();
    const { data, change: made } = await written(await change(series.id, "2026-11-25", "all", times("2026-11-25", "10:00", "11:30", rule("weekly", weekdays))));
    expect(data.values).toMatchObject(times("2026-11-16", "10:00", "11:30", rule("weekly", weekdays)));
    expect(await week("2026-11-23")).toEqual(
      outreachWeek
        .map((line) => line.replace("09:00", "10:00"))
        .with(1, "2026-11-24 15:00 Outreach")
        .with(3, "2026-11-26 10:00 Calls"),
    );
    const renamed = (await request("GET", datedQuery({ from: "2026-11-26", to: "2026-11-26", timeZone: "UTC", weekStart: "monday" }))).json<DatedAnswer>().items[0];
    expect([renamed?.at, renamed?.end]).toEqual([at("2026-11-26", "10:00"), at("2026-11-26", "11:30")]);

    await undo(made.id);
    expect(await rows()).toEqual(before);
  });

  test("a new length alone moves the end of days that kept the series' time, and not of days with their own", async () => {
    const series = await outreach();
    await written(await change(series.id, "2026-11-24", "day", { name: "Calls" }));
    await written(await change(series.id, "2026-11-25", "day", { end: at("2026-11-25", "09:30") }));
    await written(await change(series.id, "2026-11-23", "all", { end: at("2026-11-23", "11:00") }));
    const ends = (await request("GET", datedQuery({ from: "2026-11-23", to: "2026-11-25", timeZone: "UTC", weekStart: "monday" })))
      .json<DatedAnswer>()
      .items.map((item) => `${item.title} ${item.end?.slice(11, 16)}`);
    expect(ends).toEqual(["Outreach 11:00", "Calls 11:00", "Outreach 09:30"]);
  });

  test("a move to another weekday moves the series' weekdays", async () => {
    const wednesdays = await create({ name: "Outreach", ...times("2026-11-18", "09:00", "10:00", rule("weekly", [3])) });
    await written(await change(wednesdays.id, "2026-11-25", "all", times("2026-11-26", "09:00", "10:00", rule("weekly", [3]))));
    expect(await week("2026-11-16", "2026-12-06")).toEqual(["2026-11-19 09:00 Outreach", "2026-11-26 09:00 Outreach", "2026-12-03 09:00 Outreach"]);
  });

  test("an earlier end drops the changed days after it", async () => {
    const daily = await create({ name: "Outreach", ...times("2026-11-23", "09:00", "10:00", rule("daily")) });
    await written(await change(daily.id, "2026-11-28", "day", times("2026-11-28", "11:00", "12:00")));
    await written(await change(daily.id, "2026-11-24", "all", times("2026-11-24", "09:00", "10:00", rule("daily", [], "2026-11-25"))));
    expect(await week("2026-11-23", "2026-11-30")).toEqual(["2026-11-23 09:00 Outreach", "2026-11-24 09:00 Outreach", "2026-11-25 09:00 Outreach"]);
    expect(await rows()).toHaveLength(1);
  });

  test("on a renamed day a change to all days is journaled by the series' name, and one to that day by the day's", async () => {
    const series = await outreach();
    await written(await change(series.id, "2026-11-24", "day", { name: "Calls" }));
    const { change: all } = await written(await change(series.id, "2026-11-24", "all", { name: "Morning" }));
    expect(all.label).toBe("All blocks “Outreach” changed");
    const { change: day } = await written(await change(series.id, "2026-11-24", "day", times("2026-11-24", "11:00", "12:00")));
    expect(day.label).toBe("Block “Calls” on Nov 24 changed");
  });

  test("a past day may change all days, and a delete deletes the series with its days; one Undo restores the exact rows", async () => {
    const series = await outreach();
    await written(await change(series.id, "2026-11-24", "day", times("2026-11-24", "11:00", "12:00")));
    await written(await change(series.id, "2026-11-18", "all", { name: "Calls" }));
    expect(await week("2026-11-23", "2026-11-23")).toEqual(["2026-11-23 09:00 Calls"]);
    const before = await rows();

    const { change: deleted } = await written(await remove(series.id, "2026-11-25", "all"));
    expect(deleted.label).toBe("All blocks “Calls” deleted");
    expect(await rows()).toEqual([]);
    await undo(deleted.id);
    expect(await rows()).toEqual(before);
  });

  test("takes as many statements with fifty changed days as with one", async () => {
    const counted = async (parts: number) => {
      const series = await create({ name: "Outreach", ...times("2026-11-23", "09:00", "10:00", rule("daily")) });
      for (let day = 0; day < parts; day++) {
        const on = new Date(Date.parse(at("2026-11-26", "11:00")) + day * 86_400_000).toISOString();
        await create({ name: day % 2 === 0 ? "Outreach" : "Calls", start: { at: on, timed: true }, end: on.replace("11:00", "12:00"), series: series.id, seriesDay: on.slice(0, 10) });
      }
      return countStatements(() => change(series.id, "2026-11-24", "all", { name: "Reach Out", ...times("2026-11-24", "09:00", "10:00", rule("daily", [], "2026-11-26")) }));
    };
    expect(await counted(50)).toBe(await counted(2));
  });

  test("changing times takes as many statements with thirty renamed days as with two", async () => {
    const counted = async (parts: number) => {
      const series = await create({ name: "Outreach", ...times("2026-11-23", "09:00", "10:00", rule("daily")) });
      for (let day = 0; day < parts; day++) {
        const on = daysAfter("2026-11-26", day);
        await create({ name: "Calls", start: { at: at(on, "09:00"), timed: true }, end: at(on, "10:00"), series: series.id, seriesDay: on });
      }
      return countStatements(() => change(series.id, "2026-11-24", "all", times("2026-11-24", "10:00", "11:30", rule("daily"))));
    };
    expect(await counted(30)).toBe(await counted(2));
  });
});

test("a day that is not one of the series, a one-time Block, an unknown scope, day or time zone are refused", async () => {
  const series = await create({ name: "Outreach", ...times("2026-11-16", "09:00", "10:00", rule("weekly", weekdays, "2026-12-04")) });
  const once = await create({ name: "Calls", ...blockValues({ start: at("2026-11-24", "09:00"), end: at("2026-11-24", "10:00") }) });
  const refusals: [Promise<Awaited<ReturnType<typeof request>>>, string][] = [
    [change(series.id, "2026-11-28", "day", { name: "Calls" }), words.notOccurrenceError],
    [change(series.id, "2026-12-07", "day", { name: "Calls" }), words.notOccurrenceError],
    [change(series.id, "2026-11-15", "day", { name: "Calls" }), words.notOccurrenceError],
    [change(once.id, "2026-11-24", "day", { name: "Calls" }), words.notOccurrenceError],
    [change(series.id, "2026-11-24", "every", { name: "Calls" }), words.scopeError],
    [change(series.id, "2026-11-31", "day", { name: "Calls" }), words.dayError],
    [request("PATCH", occurrencePath("blocks", series.id, "2026-11-24"), { scope: "day", values: { name: "Calls" } }), copy.server.noTimeZoneError],
    [request("DELETE", `${occurrencePath("blocks", series.id, "2026-11-24")}?scope=day`), copy.server.noTimeZoneError],
  ];
  for (const [response, message] of refusals) {
    const refused = await response;
    expect(refused.statusCode, message).toBe(400);
    expect(refused.json().message).toBe(message);
  }
  expect((await change(crypto.randomUUID(), "2026-11-24", "day", { name: "Calls" })).statusCode).toBe(404);
  expect(await rows()).toHaveLength(2);
});
