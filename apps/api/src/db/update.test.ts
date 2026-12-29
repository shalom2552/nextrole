import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { pgTable, text } from "drizzle-orm/pg-core";
import pg from "pg";
import { afterAll, beforeAll, expect, test } from "vitest";
import { baseColumns } from "./columns.js";
import { createSchemaTables, createTestDatabase, type TestDatabase } from "./test-database.js";
import { updateChanged, updateChangedRows } from "./update.js";

const notes = pgTable("notes", { ...baseColumns(), body: text("body").notNull() });

let testDatabase: TestDatabase;
let pool: pg.Pool;
let db: ReturnType<typeof drizzle>;

beforeAll(async () => {
  testDatabase = await createTestDatabase();
  pool = new pg.Pool(testDatabase.config);
  db = drizzle({ client: pool });
  await createSchemaTables((statement) => pool.query(statement), {}, { notes });
});

afterAll(async () => {
  await pool.end();
});

const addNote = async () =>
  (
    (await db
      .insert(notes)
      .values({ body: "draft", updatedAt: new Date("2020-01-01T00:00:00.000Z") })
      .returning()) as [typeof notes.$inferSelect]
  )[0];

test("a value that differs is written and bumps updatedAt; the same value writes nothing", async () => {
  const note = await addNote();

  expect(await db.transaction((tx) => updateChanged(tx, notes, note.id, { body: "draft" }))).toBe(false);
  expect(await db.transaction((tx) => updateChanged(tx, notes, note.id, { body: "final" }))).toBe(true);

  const [saved] = await db.select().from(notes).where(eq(notes.id, note.id));
  expect(saved).toMatchObject({ body: "final" });
  expect(saved?.updatedAt.getTime()).toBeGreaterThan(note.updatedAt.getTime());
});

test("each row gets its own values, and only the rows that differ are written", async () => {
  const [changed, same] = [await addNote(), await addNote()];

  await db.transaction((tx) =>
    updateChangedRows(tx, notes, [
      { id: changed.id, values: { body: "final" } },
      { id: same.id, values: { body: "draft" } },
    ]),
  );

  const saved = new Map((await db.select().from(notes)).map((note) => [note.id, note]));
  expect(saved.get(changed.id)).toMatchObject({ body: "final" });
  expect(saved.get(changed.id)?.updatedAt.getTime()).toBeGreaterThan(changed.updatedAt.getTime());
  expect(saved.get(same.id)).toEqual(same);
});

test("a key that is not a column of the table throws instead of counting as a change", async () => {
  const note = await addNote();

  await expect(db.transaction((tx) => updateChanged(tx, notes, note.id, { bodyText: "final" }))).rejects.toThrow(/bodyText/);
});
