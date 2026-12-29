import { copy, moveLabel } from "@nextrole/shared";
import { asc, eq, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { type AnyPgColumn, pgTable, text, uuid } from "drizzle-orm/pg-core";
import pg from "pg";
import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import { baseColumns } from "../db/columns.js";
import { createSchemaTables, createTestDatabase, type TestDatabase } from "../db/test-database.js";
import { installJournal } from "./install.js";
import { createJournal, type Journal, withoutJournal } from "./journal.js";
import { changeRows, changes } from "./tables.js";

const orgs = pgTable("orgs", { ...baseColumns(), name: text("name").notNull() });
const people = pgTable("people", {
  ...baseColumns(),
  name: text("name").notNull(),
  orgId: uuid("org_id")
    .notNull()
    .references(() => orgs.id, { onDelete: "cascade" }),
});
const memos = pgTable("memos", {
  ...baseColumns(),
  body: text("body").notNull(),
  orgId: uuid("org_id").references(() => orgs.id, { onDelete: "set null" }),
});
const badges = pgTable("badges", {
  ...baseColumns(),
  orgId: uuid("org_id")
    .notNull()
    .references(() => orgs.id),
});
const steps = pgTable("steps", {
  ...baseColumns(),
  name: text("name").notNull(),
  partOf: uuid("part_of").references((): AnyPgColumn => steps.id, { onDelete: "cascade" }),
});
const fixtureTables = [orgs, people, memos, badges, steps];

let testDatabase: TestDatabase;
let pool: pg.Pool;
let db: ReturnType<typeof drizzle>;
let journal: Journal;

beforeAll(async () => {
  testDatabase = await createTestDatabase();
  pool = new pg.Pool(testDatabase.config);
  db = drizzle({ client: pool });
  await createSchemaTables((statement) => pool.query(statement), {}, { orgs, people, memos, badges, steps, changes, changeRows });
  await installJournal(db, fixtureTables);
  journal = createJournal(db, { tables: fixtureTables });
});

afterAll(async () => {
  await pool.end();
});

beforeEach(async () => {
  await db.delete(changes);
  await withoutJournal(db, async (tx) => {
    await tx.delete(badges);
    await tx.delete(orgs);
    await tx.delete(memos);
    await tx.delete(steps);
  });
});

async function snapshot() {
  return {
    orgs: await db.select().from(orgs).orderBy(asc(orgs.name)),
    people: await db.select().from(people).orderBy(asc(people.name)),
    memos: await db.select().from(memos).orderBy(asc(memos.body)),
  };
}

function seedAcme() {
  return withoutJournal(db, async (tx) => {
    const [acme] = await tx.insert(orgs).values({ name: "Acme" }).returning();
    if (!acme) throw new Error("no org");
    await tx.insert(people).values([
      { name: "Noa", orgId: acme.id },
      { name: "Dan", orgId: acme.id },
    ]);
    await tx.insert(memos).values({ body: "Met at meetup", orgId: acme.id });
    return acme;
  });
}

async function backdate(id: string, hours: number) {
  await db
    .update(changes)
    .set({ createdAt: sql`now() - make_interval(hours => ${hours})` })
    .where(eq(changes.id, id));
}

function changeId(written: { change: { id: string } | null }): string {
  if (!written.change) throw new Error("expected a change");
  return written.change.id;
}

test("undo of an edit restores the before state", async () => {
  const acme = await seedAcme();
  const before = await snapshot();

  const written = await journal.record("Renamed Acme", (tx) => tx.update(orgs).set({ name: "Acme Corp" }).where(eq(orgs.id, acme.id)));
  expect(written.change?.label).toBe("Renamed Acme");
  expect((await snapshot()).orgs[0]?.name).toBe("Acme Corp");

  expect(await journal.undo(changeId(written))).toEqual({ ok: true, change: written.change });
  expect(await snapshot()).toEqual(before);
});

test("undo of a delete restores the row and what it cascaded to", async () => {
  const acme = await seedAcme();
  const before = await snapshot();

  const written = await journal.record("Deleted Acme", (tx) => tx.delete(orgs).where(eq(orgs.id, acme.id)));
  const after = await snapshot();
  expect(after.orgs).toEqual([]);
  expect(after.people).toEqual([]);
  expect(after.memos[0]?.orgId).toBeNull();

  expect(await journal.undo(changeId(written))).toMatchObject({ ok: true });
  expect(await snapshot()).toEqual(before);
});

test("undo of a bulk change restores every row it touched", async () => {
  const acme = await seedAcme();
  const [globex] = await withoutJournal(db, (tx) => tx.insert(orgs).values({ name: "Globex" }).returning());
  const before = await snapshot();

  const written = await journal.record("Bulk edit", async (tx) => {
    await tx.update(people).set({ name: sql`${people.name} || ' (left)'` });
    await tx.insert(orgs).values([{ name: "Initech" }, { name: "Umbrella" }]);
    await tx.delete(orgs).where(eq(orgs.id, globex?.id ?? ""));
    await tx.update(memos).set({ orgId: null }).where(eq(memos.orgId, acme.id));
  });

  expect(await journal.undo(changeId(written))).toMatchObject({ ok: true });
  expect(await snapshot()).toEqual(before);
});

test("a change that writes nothing has nothing to undo", async () => {
  const written = await journal.record("Nothing", async (tx) => {
    await tx.update(orgs).set({ name: "x" }).where(eq(orgs.name, "missing"));
    return 42;
  });

  expect(written).toEqual({ data: 42, change: null });
});

test("undo is refused when a row changed since, and nothing is restored", async () => {
  const acme = await seedAcme();
  const label = "“Acme” renamed to “Acme Corp”";
  const written = await journal.record(label, (tx) => tx.update(orgs).set({ name: "Acme Corp" }).where(eq(orgs.id, acme.id)));
  await journal.record("Renamed again", (tx) => tx.update(orgs).set({ name: "Acme Inc" }).where(eq(orgs.id, acme.id)));
  const current = await snapshot();

  const refused = await journal.undo(changeId(written));
  expect(refused).toMatchObject({ ok: false, reason: "conflict" });
  expect(await snapshot()).toEqual(current);
  const message = refused.ok ? "" : refused.message;
  expect(message).toBe(moveLabel.refused("undo", copy.changes.undo.reasons.changedAgain));
});

test("undo is refused when it would also change rows outside the change", async () => {
  const created = await journal.record("Created Acme", async (tx) => {
    const [acme] = await tx.insert(orgs).values({ name: "Acme" }).returning();
    return acme;
  });
  await journal.record("Added Noa", (tx) => tx.insert(people).values({ name: "Noa", orgId: created.data?.id ?? "" }));
  const current = await snapshot();

  expect(await journal.undo(changeId(created))).toMatchObject({ ok: false, reason: "conflict" });
  expect(await snapshot()).toEqual(current);
});

test("undoing the latest steps back one change at a time", async () => {
  const first = await journal.record("Created Acme", (tx) => tx.insert(orgs).values({ name: "Acme" }));
  const second = await journal.record("Created Globex", (tx) => tx.insert(orgs).values({ name: "Globex" }));

  expect(await journal.undoLatest()).toEqual({ ok: true, change: second.change });
  expect(await journal.undoLatest()).toEqual({ ok: true, change: first.change });
  expect(await journal.undoLatest()).toMatchObject({ ok: false, reason: "nothing" });
  expect((await snapshot()).orgs).toEqual([]);
});

test("a change is undone at most once", async () => {
  const written = await journal.record("Created Acme", (tx) => tx.insert(orgs).values({ name: "Acme" }));

  await journal.undo(changeId(written));

  expect(await journal.undo(changeId(written))).toMatchObject({ ok: false, reason: "already_undone" });
});

test("an unknown change cannot be undone", async () => {
  expect(await journal.undo("0190e0a0-0000-7000-8000-000000000000")).toMatchObject({ ok: false, reason: "not_found" });
  expect(await journal.undo("not-a-uuid")).toMatchObject({ ok: false, reason: "not_found" });
});

test("changes older than 24 hours are dropped, newer ones are kept", async () => {
  const old = await journal.record("Created Acme", (tx) => tx.insert(orgs).values({ name: "Acme" }));
  const recent = await journal.record("Created Initech", (tx) => tx.insert(orgs).values({ name: "Initech" }));
  await backdate(changeId(old), 25);
  await backdate(changeId(recent), 23);

  await journal.record("Created Globex", (tx) => tx.insert(orgs).values({ name: "Globex" }));

  expect(await journal.undo(changeId(old))).toMatchObject({ ok: false, reason: "not_found" });
  expect(await journal.undo(changeId(recent))).toMatchObject({ ok: true });
});

test("a write leaves an expired change an undo holds for the next write, instead of waiting on it", async () => {
  const old = await journal.record("Created Acme", (tx) => tx.insert(orgs).values({ name: "Acme" }));
  await backdate(changeId(old), 25);

  const written = await db.transaction(async (tx) => {
    await tx
      .select()
      .from(changes)
      .where(eq(changes.id, changeId(old)))
      .for("update");
    return journal.record("Created Initech", (write) => write.insert(orgs).values({ name: "Initech" }));
  });

  expect(written.change).not.toBeNull();
  await journal.record("Created Globex", (tx) => tx.insert(orgs).values({ name: "Globex" }));
  expect(
    await db
      .select()
      .from(changes)
      .where(eq(changes.id, changeId(old))),
  ).toEqual([]);
});

test("a change past 24 hours cannot be undone, even before it is dropped", async () => {
  const old = await journal.record("Created Acme", (tx) => tx.insert(orgs).values({ name: "Acme" }));
  await backdate(changeId(old), 25);

  expect(await journal.undo(changeId(old))).toMatchObject({ ok: false, reason: "not_found" });
  expect(await journal.undoLatest()).toMatchObject({ ok: false, reason: "nothing" });
});

test("a write to a journaled table outside a change is refused", async () => {
  await expect(db.insert(orgs).values({ name: "Acme" })).rejects.toThrow();
  expect((await snapshot()).orgs).toEqual([]);
});

test("undo is refused, not failed, when a later row still references what it would delete", async () => {
  const created = await journal.record("Created Acme", async (tx) => {
    const [acme] = await tx.insert(orgs).values({ name: "Acme" }).returning();
    return acme;
  });
  await journal.record("Added badge", (tx) => tx.insert(badges).values({ orgId: created.data?.id ?? "" }));

  expect(await journal.undo(changeId(created))).toMatchObject({ ok: false, reason: "conflict" });
  expect((await snapshot()).orgs).toHaveLength(1);
});

test("two undo-latest calls at once undo two different changes", async () => {
  const first = await journal.record("Created Acme", (tx) => tx.insert(orgs).values({ name: "Acme" }));
  const second = await journal.record("Created Globex", (tx) => tx.insert(orgs).values({ name: "Globex" }));

  const results = await Promise.all([journal.undoLatest(), journal.undoLatest()]);

  expect(results.map((result) => (result.ok ? result.change.id : result.reason)).toSorted()).toEqual([changeId(first), changeId(second)].toSorted());
  expect((await snapshot()).orgs).toEqual([]);
});

test("redo writes an undone change forward again, delete cascades included", async () => {
  const acme = await seedAcme();
  const written = await journal.record("Deleted Acme", (tx) => tx.delete(orgs).where(eq(orgs.id, acme.id)));
  const after = await snapshot();

  await journal.undoLatest();
  expect(await journal.redoLatest()).toEqual({ ok: true, change: written.change });
  expect(await snapshot()).toEqual(after);
  expect(await journal.undoLatest()).toEqual({ ok: true, change: written.change });
});

test("redo brings back the last undone change first, then reports nothing to redo", async () => {
  const first = await journal.record("Created Acme", (tx) => tx.insert(orgs).values({ name: "Acme" }));
  const second = await journal.record("Created Globex", (tx) => tx.insert(orgs).values({ name: "Globex" }));
  await journal.undoLatest();
  await journal.undoLatest();

  expect(await journal.redoLatest()).toEqual({ ok: true, change: first.change });
  expect(await journal.redoLatest()).toEqual({ ok: true, change: second.change });
  expect(await journal.redoLatest()).toMatchObject({ ok: false, reason: "nothing" });
  expect((await snapshot()).orgs.map((org) => org.name)).toEqual(["Acme", "Globex"]);
});

test("a new change after an undo leaves nothing to redo", async () => {
  await journal.record("Created Acme", (tx) => tx.insert(orgs).values({ name: "Acme" }));
  await journal.undoLatest();
  await journal.record("Created Globex", (tx) => tx.insert(orgs).values({ name: "Globex" }));

  expect(await journal.redoLatest()).toMatchObject({ ok: false, reason: "nothing" });
  expect((await snapshot()).orgs.map((org) => org.name)).toEqual(["Globex"]);
});

test("redo is refused when a row changed since the undo, and nothing is written", async () => {
  const acme = await seedAcme();
  await journal.record("Renamed Acme", (tx) => tx.update(orgs).set({ name: "Acme Corp" }).where(eq(orgs.id, acme.id)));
  await journal.undoLatest();
  await withoutJournal(db, (tx) => tx.update(orgs).set({ name: "Acme Ltd" }).where(eq(orgs.id, acme.id)));
  const current = await snapshot();

  expect(await journal.redoLatest()).toMatchObject({ ok: false, reason: "conflict" });
  expect(await snapshot()).toEqual(current);
});

test("undo of an older change leaves a newer change to other rows in place and still undoable", async () => {
  const acme = await seedAcme();
  const renamed = await journal.record("Renamed Acme", (tx) => tx.update(orgs).set({ name: "Acme Corp" }).where(eq(orgs.id, acme.id)));
  const added = await journal.record("Created Globex", (tx) => tx.insert(orgs).values({ name: "Globex" }));

  expect(await journal.undo(changeId(renamed))).toEqual({ ok: true, change: renamed.change });
  expect((await snapshot()).orgs.map((org) => org.name)).toEqual(["Acme", "Globex"]);

  expect(await journal.undoLatest()).toEqual({ ok: true, change: added.change });
  expect((await snapshot()).orgs.map((org) => org.name)).toEqual(["Acme"]);
});

test("undo of a change to a table that is no longer journaled is refused, and nothing is restored", async () => {
  await seedAcme();
  const written = await journal.record("Added a memo", (tx) => tx.insert(memos).values({ body: "Call back" }));
  const current = await snapshot();
  const narrower = createJournal(db, { tables: [orgs, people, badges] });

  expect(await narrower.undo(changeId(written))).toMatchObject({ ok: false, reason: "conflict" });
  expect(await snapshot()).toEqual(current);
  expect(await journal.undo(changeId(written))).toMatchObject({ ok: true });
});

test("undo of a delete that cascaded within one table puts each row back after the row it points at, over more rows than one write takes", async () => {
  const parts = 1_200;
  const [first] = await withoutJournal(db, (tx) => tx.insert(steps).values({ name: "Series" }).returning());
  if (!first) throw new Error("no step");
  await withoutJournal(db, (tx) => tx.execute(sql`INSERT INTO steps (name, part_of) SELECT 'Part ' || n, ${first.id}::uuid FROM generate_series(1, ${parts}) AS n`));
  const count = async () => (await db.execute<{ n: number }>(sql`SELECT count(*)::int AS n FROM steps`)).rows[0]?.n;

  const written = await journal.record("Deleted the series", (tx) => tx.delete(steps).where(eq(steps.id, first.id)));
  expect(await count()).toBe(0);

  expect(await journal.undo(changeId(written))).toMatchObject({ ok: true });
  expect(await count()).toBe(parts + 1);
  expect(await journal.redoLatest()).toMatchObject({ ok: true });
  expect(await count()).toBe(0);
});
