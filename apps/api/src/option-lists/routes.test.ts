import { defineOptionList, defineSettings, type Option } from "@jobtracker/shared";
import { asc } from "drizzle-orm";
import { pgTable, text, uuid } from "drizzle-orm/pg-core";
import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import { baseColumns } from "../db/columns.js";
import { contactKinds, contactMethodKinds, contactOrganizationLinks, organizationKinds, organizations, roles } from "../db/schema.js";
import { withoutJournal } from "../journal/journal.js";
import { createTestApp, type TestApp } from "../test-app.js";
import { optionListTable } from "./table.js";
import { palette } from "./palette.js";

const workModes = defineOptionList({
  slug: "work-modes",
  title: "Work modes",
  hint: "",
  labels: { singular: "Work mode", plural: "Work modes" },
  color: "palette",
  extras: defineSettings({ onSite: { kind: "boolean", label: "On site", default: false } }),
});
const modes = optionListTable(workModes, palette);
const jobs = pgTable("jobs", {
  ...baseColumns(),
  title: text("title").notNull(),
  modeId: uuid("mode_id").references(() => modes.id),
});

let testApp: TestApp;
let seededPalette: Option[];

beforeAll(async () => {
  testApp = await createTestApp({ schema: { modes, jobs }, optionLists: [{ definition: workModes, table: modes }] });
  seededPalette = await list("palette");
});

afterAll(async () => {
  await testApp.close();
});

beforeEach(async () => {
  await withoutJournal(testApp.database.db, async (tx) => {
    await tx.delete(jobs);
    await tx.delete(modes);
    await tx.update(organizations).set({ kind: null });
    await tx.delete(organizationKinds);
    await tx.delete(contactKinds);
    await tx.delete(contactMethodKinds);
    await tx.update(contactOrganizationLinks).set({ roleId: null });
    await tx.delete(roles);
    await tx.delete(palette);
    await tx.insert(palette).values(seededPalette.map(({ id, name, position, color }) => ({ id, name, position, color })));
  });
});

async function list(slug: string): Promise<Option[]> {
  return (await testApp.app.inject({ method: "GET", url: `/api/option-lists/${slug}` })).json();
}

interface Deletes {
  deleted?: string[];
  replacements?: Record<string, string>;
}

function save(slug: string, options: readonly object[], { deleted = [], replacements = {} }: Deletes = {}) {
  return testApp.app.inject({ method: "PUT", url: `/api/option-lists/${slug}`, payload: { options, deleted, replacements } });
}

function add(slug: string, name: string) {
  return testApp.app.inject({ method: "POST", url: `/api/option-lists/${slug}`, payload: { name } });
}

async function addMode(name: string): Promise<Option> {
  return (await add("work-modes", name)).json().data;
}

function color(name: string): Option {
  const found = seededPalette.find((option) => option.name === name);
  if (!found) throw new Error(`no color ${name}`);
  return found;
}

async function addJob(title: string, modeId: string) {
  await withoutJournal(testApp.database.db, (tx) => tx.insert(jobs).values({ title, modeId }));
}

test("the Palette starts with its default colors, in order", () => {
  expect(seededPalette.slice(0, 3).map(({ name, color, position, extras }) => ({ name, color, position, extras }))).toEqual([
    { name: "Gray", color: "#6b7280", position: 0, extras: {} },
    { name: "Red", color: "#ef4444", position: 1, extras: {} },
    { name: "Orange", color: "#f97316", position: 2, extras: {} },
  ]);
  expect(seededPalette).toHaveLength(13);
});

test("an unknown list is not found", async () => {
  const response = await testApp.app.inject({ method: "GET", url: "/api/option-lists/moods" });

  expect(response.statusCode).toBe(404);
  expect(response.json()).toEqual({ message: "There is no list moods." });
});

test("a save reorders, renames, recolors, adds and deletes in one undoable change", async () => {
  const [gray, red, ...rest] = seededPalette;
  if (!gray || !red) throw new Error("no colors");

  const response = await save("palette", [
    { ...red, name: "Crimson", color: "#DC2626" },
    ...rest,
    { name: "Sand", color: "#d6c7a1", extras: {} },
  ], { deleted: [gray.id] });

  expect(response.statusCode).toBe(200);
  const { data, change } = response.json();
  expect(change).toMatchObject({ label: 'Deleted "Gray"' });
  expect(data[0]).toEqual({ id: red.id, name: "Crimson", color: "#dc2626", position: 0, extras: {} });
  expect(data.at(-1)).toMatchObject({ name: "Sand", color: "#d6c7a1", position: 12 });
  expect(data.map((option: Option) => option.name)).not.toContain("Gray");
  expect(await list("palette")).toEqual(data);

  const undo = await testApp.app.inject({ method: "POST", url: `/api/changes/${change.id}/undo` });
  expect(undo.statusCode).toBe(200);
  expect(await list("palette")).toEqual(seededPalette);
});

test("a save is named by what it deletes, else as an edit of the list", async () => {
  const remote = await addMode("Remote");
  const office = await addMode("Office");
  const hybrid = await addMode("Hybrid");

  const renamed = await save("work-modes", [{ ...remote, name: "Away" }, office, hybrid]);
  expect(renamed.json().change).toMatchObject({ label: "Edited Work modes" });

  const one = await save("work-modes", [{ ...remote, name: "Away" }, office], { deleted: [hybrid.id] });
  expect(one.json().change).toMatchObject({ label: 'Deleted "Hybrid"' });

  const two = await save("work-modes", [], { deleted: [remote.id, office.id] });
  expect(two.json().change).toMatchObject({ label: "Deleted 2 work modes" });
});

test("two options can swap names in one save", async () => {
  const [gray, red, ...rest] = seededPalette;
  if (!gray || !red) throw new Error("no colors");

  const response = await save("palette", [{ ...gray, name: "Red" }, { ...red, name: "Gray" }, ...rest]);

  expect(response.statusCode).toBe(200);
  expect((await list("palette")).slice(0, 2).map((option) => [option.id, option.name])).toEqual([
    [gray.id, "Red"],
    [red.id, "Gray"],
  ]);
});

test("an invalid save is rejected with a message", async () => {
  const response = await save("palette", [{ name: "Red", color: "red", extras: {} }]);

  expect(response.statusCode).toBe(400);
  expect(response.json()).toEqual({ message: 'Color "Red" must be a hex color like #3b82f6.' });
});

test("a save keeping an option deleted since is refused", async () => {
  const response = await save("palette", [
    ...seededPalette,
    { id: "0190a1b2-0000-7000-8000-000000000001", name: "Ghost", color: "#000000", extras: {} },
  ]);

  expect(response.statusCode).toBe(409);
  expect(response.json()).toEqual({ message: "Some colors were deleted since this list was loaded. Reload and try again." });
});

test("a save that leaves out an option added since is refused", async () => {
  const remote = await addMode("Remote");
  await addMode("Office");

  const response = await save("work-modes", [remote]);

  expect(response.statusCode).toBe(409);
  expect(response.json()).toEqual({ message: "Some work modes were added since this list was loaded. Reload and try again." });
  expect((await list("work-modes")).map((option) => option.name)).toEqual(["Remote", "Office"]);
});

test("a quick-add appends the option with the next Palette color and default extras", async () => {
  const response = await add("work-modes", " Remote ");

  expect(response.statusCode).toBe(200);
  expect(response.json()).toMatchObject({
    data: { name: "Remote", color: color("Gray").id, position: 0, extras: { onSite: false } },
    change: { label: 'Added "Remote"' },
  });
  expect(await addMode("Office")).toMatchObject({ color: color("Red").id, position: 1 });
});

test("a quick-add of an existing name is refused, ignoring case", async () => {
  await addMode("Remote");

  const response = await add("work-modes", "remote");

  expect(response.statusCode).toBe(409);
  expect(response.json()).toEqual({ message: 'A work mode named "remote" exists.' });
});

test("usages count the records that use an option", async () => {
  const remote = await addMode("Remote");
  await addJob("A", remote.id);
  await addJob("B", remote.id);

  const response = await testApp.app.inject({ method: "GET", url: `/api/option-lists/work-modes/${remote.id}/usages` });

  expect(response.json()).toEqual({ count: 2 });
});

test("deleting an option in use needs a replacement, which takes its records", async () => {
  const remote = await addMode("Remote");
  const office = await addMode("Office");
  await addJob("A", remote.id);

  const refused = await save("work-modes", [office], { deleted: [remote.id] });
  expect(refused.statusCode).toBe(409);
  expect(refused.json()).toEqual({ message: 'Work mode "Remote" is used by 1 record. Choose what replaces it.' });

  const response = await save("work-modes", [office], { deleted: [remote.id], replacements: { [remote.id]: office.id } });
  expect(response.statusCode).toBe(200);
  expect(response.json().data.map((option: Option) => option.name)).toEqual(["Office"]);
  expect(await testApp.database.db.select({ title: jobs.title, modeId: jobs.modeId }).from(jobs).orderBy(asc(jobs.title))).toEqual([
    { title: "A", modeId: office.id },
  ]);
});

test("deleting a Palette color in use recolors its options", async () => {
  const remote = await addMode("Remote");
  const kept = seededPalette.filter((option) => option.id !== color("Gray").id);

  const response = await save("palette", kept, {
    deleted: [color("Gray").id],
    replacements: { [color("Gray").id]: color("Blue").id },
  });

  expect(response.statusCode).toBe(200);
  expect(await list("work-modes")).toEqual([{ ...remote, color: color("Blue").id }]);
});

test("a list option must use a color that is in the Palette", async () => {
  const remote = await addMode("Remote");

  const response = await save("work-modes", [{ ...remote, color: "0190a1b2-0000-7000-8000-000000000001" }]);

  expect(response.statusCode).toBe(409);
  expect(response.json()).toEqual({ message: "A color was deleted from the Palette since this list was loaded. Reload and try again." });
});
