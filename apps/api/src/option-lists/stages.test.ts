import { copy, type Option } from "@nextrole/shared";
import { sql } from "drizzle-orm";
import { pgTable, text, uuid } from "drizzle-orm/pg-core";
import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import { baseColumns } from "../db/columns.js";
import { stages } from "../db/schema.js";
import { withoutJournal } from "../journal/journal.js";
import { createTestApp, type TestApp } from "../test-app.js";

// Stands in for #17's Applications: a required Stage, so an in-use Stage can only be moved, never cleared.
const stageHolders = pgTable("stage_holders", {
  ...baseColumns(),
  title: text("title").notNull(),
  stageId: uuid("stage_id")
    .notNull()
    .references(() => stages.id),
});

let testApp: TestApp;
let seeded: Option[];
let palette: Option[];

beforeAll(async () => {
  testApp = await createTestApp({ schema: { stageHolders } });
  seeded = await list("stages");
  palette = await list("palette");
});

afterAll(async () => {
  await testApp.close();
});

beforeEach(async () => {
  await withoutJournal(testApp.database.db, async (tx) => {
    await tx.delete(stageHolders);
    await tx.delete(stages);
    await tx.insert(stages).values(
      seeded.map(({ id, name, position, color, extras }) => ({ id, name, position, color, category: String(extras.category) })),
    );
  });
});

async function list(slug: string): Promise<Option[]> {
  return (await testApp.app.inject({ method: "GET", url: `/api/option-lists/${slug}` })).json();
}

function save(options: readonly object[], deletes: { deleted?: string[]; replacements?: Record<string, string> } = {}) {
  return testApp.app.inject({
    method: "PUT",
    url: "/api/option-lists/stages",
    payload: { options, deleted: deletes.deleted ?? [], replacements: deletes.replacements ?? {} },
  });
}

function stage(name: string): Option {
  const found = seeded.find((option) => option.name === name);
  if (!found) throw new Error(`no stage ${name}`);
  return found;
}

function holders() {
  return testApp.database.db.select({ title: stageHolders.title, stageId: stageHolders.stageId }).from(stageHolders);
}

test("a fresh database holds the ten default Stages in order, each with its category and color", () => {
  const colorName = new Map(palette.map((color) => [color.id, color.name]));

  expect(seeded.map(({ name, position, extras, color }) => [position, name, extras.category, colorName.get(color)])).toEqual([
    [0, "Wishlist", "open", "Gray"],
    [1, "Applied", "active", "Blue"],
    [2, "Screening", "active", "Cyan"],
    [3, "Interviewing", "active", "Indigo"],
    [4, "Offer", "active", "Violet"],
    [5, "Accepted", "won", "Green"],
    [6, "Rejected", "lost", "Red"],
    [7, "Ghosted", "lost", "Gray"],
    [8, "Withdrawn", "lost", "Amber"],
    [9, "Declined", "lost", "Orange"],
  ]);
});

test("a category outside the four is refused by the api and by the database", async () => {
  const response = await save(seeded.map((option) => (option.name === "Offer" ? { ...option, extras: { category: "closed" } } : option)));
  expect(response.statusCode).toBe(400);
  expect(response.json().message).toContain(copy.optionLists.stages.categoryLabel);

  const insert = withoutJournal(testApp.database.db, (tx) =>
    tx.execute(sql`INSERT INTO stages (name, position, category, color_id) VALUES ('Closed', 10, 'closed', ${stage("Offer").color})`),
  );
  await expect(insert).rejects.toMatchObject({ cause: { constraint: "stages_category_known" } });
});

test("a quick-added Stage goes last as active", async () => {
  const response = await testApp.app.inject({ method: "POST", url: "/api/option-lists/stages", payload: { name: "Phone call" } });

  expect(response.statusCode).toBe(200);
  expect(response.json().data).toMatchObject({ name: "Phone call", position: 10, extras: { category: "active" } });
});

test("a category change saves as one labeled change and undoes", async () => {
  const response = await save(seeded.map((option) => (option.name === "Offer" ? { ...option, extras: { category: "won" } } : option)));

  expect(response.statusCode).toBe(200);
  const { data, change } = response.json();
  expect(data.find((option: Option) => option.name === "Offer").extras).toEqual({ category: "won" });
  expect(change.label).toBe(copy.changes.changed(copy.optionLists.stages.categoryLabel, "Offer"));

  expect((await testApp.app.inject({ method: "POST", url: `/api/changes/${change.id}/undo` })).statusCode).toBe(200);
  expect(await list("stages")).toEqual(seeded);
});

test("a Stage a required field holds can only be moved, and undo puts it back", async () => {
  const applied = stage("Applied");
  const screening = stage("Screening");
  await withoutJournal(testApp.database.db, (tx) => tx.insert(stageHolders).values({ title: "A", stageId: applied.id }));

  const usages = await testApp.app.inject({ method: "GET", url: `/api/option-lists/stages/${applied.id}/usages` });
  expect(usages.json()).toEqual({ records: 1, links: 0, clearable: false });

  const rest = seeded.filter((option) => option.id !== applied.id);
  const refused = await save(rest, { deleted: [applied.id] });
  expect(refused.statusCode).toBe(409);
  expect(refused.json().message).toBe(copy.server.optionLists.inUseError(copy.terms.stage, "Applied", { records: 1, links: 0 }));

  const moved = await save(rest, { deleted: [applied.id], replacements: { [applied.id]: screening.id } });
  expect(moved.statusCode).toBe(200);
  expect(await holders()).toEqual([{ title: "A", stageId: screening.id }]);

  const undo = await testApp.app.inject({ method: "POST", url: `/api/changes/${moved.json().change.id}/undo` });
  expect(undo.statusCode).toBe(200);
  expect(await list("stages")).toEqual(seeded);
  expect(await holders()).toEqual([{ title: "A", stageId: applied.id }]);
});

test("a custom field cannot pick from Stages", async () => {
  const response = await testApp.app.inject({
    method: "POST",
    url: "/api/custom-fields",
    payload: { entityType: "organizations", label: "Stage", kind: "list", list: "stages", several: false },
  });

  expect(response.statusCode).toBe(400);
  expect(response.json()).toMatchObject({ errors: { list: copy.fields.errors.pickList } });
});
