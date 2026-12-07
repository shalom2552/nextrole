import { asc, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { pgTable, text, unique, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import pg from "pg";
import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import { baseColumns } from "./columns.js";
import { createSchemaTables, createTestDatabase, type TestDatabase } from "./test-database.js";
import { createReferences, type References } from "./references.js";

const modes = pgTable("modes", { ...baseColumns(), name: text("name").notNull() });
const otherList = pgTable("other_list", { ...baseColumns(), name: text("name").notNull() });
const jobs = pgTable("jobs", {
  ...baseColumns(),
  title: text("title").notNull(),
  modeId: uuid("mode_id").references(() => modes.id),
  fallbackModeId: uuid("fallback_mode_id").references(() => modes.id),
  otherId: uuid("other_id").references(() => otherList.id),
});
const jobModes = pgTable(
  "job_modes",
  {
    ...baseColumns(),
    jobId: uuid("job_id")
      .notNull()
      .references(() => jobs.id, { onDelete: "cascade" }),
    modeId: uuid("mode_id")
      .notNull()
      .references(() => modes.id),
  },
  (table) => [uniqueIndex("job_modes_unique").on(table.jobId, table.modeId)],
);
const people = pgTable("people", { ...baseColumns(), name: text("name").notNull() });
const personModes = pgTable(
  "person_modes",
  {
    ...baseColumns(),
    personId: uuid("person_id")
      .notNull()
      .references(() => people.id, { onDelete: "cascade" }),
    modeId: uuid("mode_id")
      .notNull()
      .references(() => modes.id),
  },
  (table) => [unique("person_modes_unique").on(table.personId, table.modeId)],
);
const jobSteps = pgTable("job_steps", {
  ...baseColumns(),
  jobId: uuid("job_id")
    .notNull()
    .references(() => jobs.id, { onDelete: "cascade" }),
  modeId: uuid("mode_id")
    .notNull()
    .references(() => modes.id),
});
const tables = [modes, otherList, jobs, jobModes, people, personModes];

let testDatabase: TestDatabase;
let pool: pg.Pool;
let db: ReturnType<typeof drizzle>;
let usages: References;
let remote: string;
let hybrid: string;
let office: string;

beforeAll(async () => {
  testDatabase = await createTestDatabase();
  pool = new pg.Pool(testDatabase.config);
  db = drizzle({ client: pool });
  await createSchemaTables((statement) => pool.query(statement), {}, { modes, otherList, jobs, jobModes, people, personModes, jobSteps });
  usages = createReferences(tables, [], [], [jobModes, personModes]);
});

afterAll(async () => {
  await pool.end();
});

beforeEach(async () => {
  await db.delete(jobSteps);
  await db.delete(personModes);
  await db.delete(people);
  await db.delete(jobModes);
  await db.delete(jobs);
  await db.delete(otherList);
  await db.delete(modes);
  const rows = await db
    .insert(modes)
    .values([{ name: "Remote" }, { name: "Hybrid" }, { name: "Office" }])
    .returning();
  [remote, hybrid, office] = rows.map((row) => row.id) as [string, string, string];
});

test("an unused option has no usages", async () => {
  expect(await usages.count(db, modes, [remote])).toBe(0);
});

test("every row of every column pointing at the option counts", async () => {
  const [job] = await db
    .insert(jobs)
    .values([
      { title: "A", modeId: remote, fallbackModeId: remote },
      { title: "B", modeId: hybrid },
    ])
    .returning();
  if (!job) throw new Error("no job");
  await db.insert(jobModes).values({ jobId: job.id, modeId: remote });

  expect(await usages.count(db, modes, [remote])).toBe(3);
  expect(await usages.count(db, modes, [hybrid])).toBe(1);
});

test("moving points every column at the replacement", async () => {
  await db.insert(jobs).values([
    { title: "A", modeId: remote, fallbackModeId: office },
    { title: "B", modeId: hybrid, fallbackModeId: remote },
  ]);

  await usages.move(db, modes, remote, office);

  expect(await db.select({ title: jobs.title, modeId: jobs.modeId, fallbackModeId: jobs.fallbackModeId }).from(jobs).orderBy(asc(jobs.title))).toEqual([
    { title: "A", modeId: office, fallbackModeId: office },
    { title: "B", modeId: hybrid, fallbackModeId: office },
  ]);
  expect(await usages.count(db, modes, [remote])).toBe(0);
});

test("a record holding both options keeps one link after the move", async () => {
  const [both, onlyRemote] = await db
    .insert(jobs)
    .values([{ title: "Both" }, { title: "Only remote" }])
    .returning();
  const [person] = await db.insert(people).values({ name: "Noa" }).returning();
  if (!both || !onlyRemote || !person) throw new Error("no rows");
  await db.insert(jobModes).values([
    { jobId: both.id, modeId: remote },
    { jobId: both.id, modeId: office },
    { jobId: onlyRemote.id, modeId: remote },
  ]);
  await db.insert(personModes).values([
    { personId: person.id, modeId: remote },
    { personId: person.id, modeId: office },
  ]);

  await usages.move(db, modes, remote, office);

  const links = await db.select({ jobId: jobModes.jobId, modeId: jobModes.modeId }).from(jobModes);
  expect(links).toHaveLength(2);
  expect(links).toEqual(
    expect.arrayContaining([
      { jobId: both.id, modeId: office },
      { jobId: onlyRemote.id, modeId: office },
    ]),
  );
  expect(await db.select({ modeId: personModes.modeId }).from(personModes)).toEqual([{ modeId: office }]);
});

test("columns pointing at other tables are left alone", async () => {
  const [other] = await db.insert(otherList).values({ name: "Other" }).returning();
  if (!other) throw new Error("no row");
  await db.insert(jobs).values({ title: "A", otherId: other.id });

  expect(await usages.count(db, modes, [other.id])).toBe(0);
});

test("a list is clearable only when every column pointing at it may be empty or sits in a table declared as links its records own", async () => {
  expect(usages.clearable(modes)).toBe(true);
  expect(usages.clearable(otherList)).toBe(true);
  expect(createReferences([...tables, jobSteps], [], [], [jobModes, personModes]).clearable(modes)).toBe(false);
  expect(createReferences(tables).clearable(modes)).toBe(false);
});

test("clearing deletes the link rows that held the option and keeps the rest", async () => {
  const [job] = await db.insert(jobs).values({ title: "A" }).returning();
  const [person] = await db.insert(people).values({ name: "P" }).returning();
  if (!job || !person) throw new Error("no row");
  await db.insert(jobModes).values([
    { jobId: job.id, modeId: remote },
    { jobId: job.id, modeId: hybrid },
  ]);
  await db.insert(personModes).values({ personId: person.id, modeId: remote });

  await usages.clear(db, modes, remote);

  expect(await db.select({ modeId: jobModes.modeId }).from(jobModes)).toEqual([{ modeId: hybrid }]);
  expect(await db.select().from(personModes)).toEqual([]);
  expect(await db.select({ id: jobs.id }).from(jobs)).toEqual([{ id: job.id }]);
});

test("clearing empties the columns that pointed at the option", async () => {
  await db.insert(jobs).values([
    { title: "A", modeId: remote, fallbackModeId: remote },
    { title: "B", modeId: hybrid, fallbackModeId: remote },
  ]);

  await usages.clear(db, modes, remote);

  expect(await db.select({ title: jobs.title, modeId: jobs.modeId, fallbackModeId: jobs.fallbackModeId }).from(jobs).orderBy(asc(jobs.title))).toEqual([
    { title: "A", modeId: null, fallbackModeId: null },
    { title: "B", modeId: hybrid, fallbackModeId: null },
  ]);
});

test("rows that belong to a record count as that record, once, whether or not it also holds the option itself", async () => {
  const owned = createReferences([jobSteps, ...tables], [], [jobSteps.jobId]);
  const [holding, past, unrelated] = await db
    .insert(jobs)
    .values([{ title: "A", modeId: remote }, { title: "B", modeId: office }, { title: "C" }])
    .returning();
  if (!holding || !past || !unrelated) throw new Error("no rows");
  await db.insert(jobSteps).values([
    { jobId: holding.id, modeId: remote },
    { jobId: holding.id, modeId: remote },
    { jobId: past.id, modeId: remote },
    { jobId: past.id, modeId: remote },
    { jobId: past.id, modeId: office },
  ]);

  expect(await owned.count(db, modes, [remote])).toBe(2);
  expect(await owned.count(db, modes, [office])).toBe(1);

  await owned.move(db, modes, remote, hybrid);

  expect(await owned.count(db, modes, [remote])).toBe(0);
  expect(await owned.count(db, modes, [hybrid])).toBe(2);
  expect(await db.select().from(jobSteps).where(eq(jobSteps.modeId, hybrid))).toHaveLength(4);
});
