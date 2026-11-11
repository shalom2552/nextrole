import { parseRichText, type RichText } from "@jobtracker/shared";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { pgTable, text } from "drizzle-orm/pg-core";
import pg from "pg";
import { afterAll, beforeAll, expect, test } from "vitest";
import { baseColumns } from "../db/columns.js";
import { createSchemaTables, createTestDatabase, type TestDatabase } from "../db/test-database.js";
import { installJournal } from "../journal/install.js";
import { createJournal, type Journal } from "../journal/journal.js";
import { changeRows, changes } from "../journal/tables.js";
import { richTextColumns, richTextValues } from "./columns.js";

const orgs = pgTable("orgs", { ...baseColumns(), name: text("name").notNull(), ...richTextColumns("notes") });

let testDatabase: TestDatabase;
let pool: pg.Pool;
let db: ReturnType<typeof drizzle>;
let journal: Journal;

beforeAll(async () => {
  testDatabase = await createTestDatabase();
  pool = new pg.Pool(testDatabase.config);
  db = drizzle({ client: pool });
  await createSchemaTables((statement) => pool.query(statement), {}, { orgs, changes, changeRows });
  await installJournal(db, [orgs]);
  journal = createJournal(db, { tables: [orgs], retentionDays: async () => 30 });
});

afterAll(async () => {
  await pool.end();
  await testDatabase.drop();
});

function notes(...lines: string[]): RichText {
  const doc = { type: "doc", content: lines.map((line) => ({ type: "paragraph", content: [{ type: "text", text: line }] })) };
  const result = parseRichText("Notes", doc);
  if (!result.ok || !result.value) throw new Error("fixture notes must parse");
  return result.value;
}

async function readOrg(id: string) {
  const [row] = await db.select().from(orgs).where(eq(orgs.id, id));
  return row;
}

async function createOrg(value: RichText | null) {
  const { data } = await journal.record("Add Acme", (tx) =>
    tx.insert(orgs).values({ name: "Acme", ...richTextValues("notes", value) }).returning(),
  );
  if (!data[0]) throw new Error("insert returned no row");
  return data[0].id;
}

function editNotes(id: string, value: RichText | null) {
  return journal.record("Edit notes", (tx) => tx.update(orgs).set(richTextValues("notes", value)).where(eq(orgs.id, id)));
}

test("a rich-text field stores its document and its plain text", async () => {
  const id = await createOrg(notes("Met Dana", "Follow up Friday"));

  expect(await readOrg(id)).toMatchObject({ notes: notes("Met Dana", "Follow up Friday").doc, notesText: "Met Dana\nFollow up Friday" });
});

test("clearing a rich-text field empties both columns", async () => {
  const id = await createOrg(notes("Met Dana"));

  await editNotes(id, null);

  expect(await readOrg(id)).toMatchObject({ notes: null, notesText: null });
});

test("undo of a notes edit restores the document and its plain text", async () => {
  const id = await createOrg(notes("Met Dana"));
  const edited = await editNotes(id, notes("Offer in hand"));

  expect(await journal.undo(edited.change?.id ?? "")).toMatchObject({ ok: true });
  expect(await readOrg(id)).toMatchObject({ notes: notes("Met Dana").doc, notesText: "Met Dana" });
});
