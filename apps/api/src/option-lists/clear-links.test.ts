import { defineOptionList, type Option } from "@nextrole/shared";
import { asc } from "drizzle-orm";
import { pgTable, text, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { afterAll, beforeAll, expect, test } from "vitest";
import { baseColumns } from "../db/columns.js";
import { withoutJournal } from "../journal/journal.js";
import { createTestApp, type TestApp } from "../test-app.js";
import { palette } from "./palette.js";
import { optionListTable } from "./table.js";

const deskModes = defineOptionList({
  slug: "desk-modes",
  title: "Desk modes",
  hint: "",
  labels: { title: { one: "Desk mode", many: "Desk modes" }, sentence: { one: "desk mode", many: "desk modes" } },
  color: "palette",
  extras: {},
});
const modes = optionListTable(deskModes, palette);
const desks = pgTable("desks", { ...baseColumns(), name: text("name").notNull() });
const deskModeLinks = pgTable(
  "desk_mode_links",
  {
    ...baseColumns(),
    recordId: uuid("record_id")
      .notNull()
      .references(() => desks.id, { onDelete: "cascade" }),
    optionId: uuid("option_id")
      .notNull()
      .references(() => modes.id),
  },
  (table) => [uniqueIndex("desk_mode_links_unique").on(table.recordId, table.optionId)],
);

let testApp: TestApp;

beforeAll(async () => {
  testApp = await createTestApp({
    schema: { modes, desks, deskModeLinks },
    optionLists: [{ definition: deskModes, table: modes }],
    optionLinks: [deskModeLinks],
  });
});

afterAll(async () => {
  await testApp.close();
});

const inject = (method: "GET" | "POST" | "PUT", url: string, payload?: object) => testApp.app.inject({ method, url, payload });

const options = async (): Promise<Option[]> => (await inject("GET", "/api/option-lists/desk-modes")).json();

const picks = () => testApp.database.db.select({ recordId: deskModeLinks.recordId, optionId: deskModeLinks.optionId }).from(deskModeLinks).orderBy(asc(deskModeLinks.optionId));

test("Clear removes an option from every multi pick that holds it, and undo brings the picks back", async () => {
  const [remote, office] = await Promise.all(["Remote", "Office"].map(async (name) => (await inject("POST", "/api/option-lists/desk-modes", { name })).json().data as Option));
  if (!remote || !office) throw new Error("no options");
  const [desk] = await withoutJournal(testApp.database.db, (tx) => tx.insert(desks).values({ name: "Corner" }).returning());
  if (!desk) throw new Error("no desk");
  await withoutJournal(testApp.database.db, (tx) =>
    tx.insert(deskModeLinks).values([
      { recordId: desk.id, optionId: remote.id },
      { recordId: desk.id, optionId: office.id },
    ]),
  );
  const before = await picks();

  const usages = await inject("GET", `/api/option-lists/desk-modes/${remote.id}/usages`);
  expect(usages.json()).toMatchObject({ clearable: true });

  const kept = (await options()).filter((option) => option.id !== remote.id);
  const cleared = await inject("PUT", "/api/option-lists/desk-modes", { options: kept, deleted: [remote.id], replacements: {}, cleared: [remote.id] });
  expect(cleared.statusCode, cleared.body).toBe(200);
  expect(await picks()).toEqual([{ recordId: desk.id, optionId: office.id }]);

  expect((await inject("POST", `/api/changes/${cleared.json().change.id}/undo`, {})).statusCode).toBe(200);
  expect(await picks()).toEqual(before);
});
