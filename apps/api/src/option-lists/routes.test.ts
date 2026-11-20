import { copy, defineOptionList, defineSettings, type Option, quote } from "@nextrole/shared";
import { asc, eq, sql } from "drizzle-orm";
import { pgTable, text, uuid } from "drizzle-orm/pg-core";
import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import { baseColumns } from "../db/columns.js";
import {
  applications,
  contactKinds,
  contactOrganizationLinks,
  contacts,
  customFieldDefinitions,
  locations,
  organizationKinds,
  organizations,
  roles,
  stages,
  hiringRoles,
  userLists,
} from "../db/schema.js";
import { withoutJournal } from "../journal/journal.js";
import { createTestApp, type TestApp, whileHeld } from "../test-app.js";
import { optionListTable } from "./table.js";
import { palette } from "./palette.js";

const workModes = defineOptionList({
  slug: "desk-modes",
  title: "Desk modes",
  hint: "",
  labels: { title: { one: "Desk mode", many: "Desk modes" }, sentence: { one: "desk mode", many: "desk modes" } },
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
    await tx.delete(customFieldDefinitions);
    await tx.delete(organizations);
    await tx.delete(locations);
    await tx.delete(modes);
    await tx.update(organizations).set({ kind: null });
    await tx.delete(organizationKinds);
    await tx.update(contacts).set({ kind: null });
    await tx.delete(contactKinds);
    await tx.update(contactOrganizationLinks).set({ roleId: null });
    await tx.delete(roles);
    await tx.delete(applications);
    await tx.delete(stages);
    await tx.delete(hiringRoles);
    await tx.delete(userLists);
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
  cleared?: string[];
}

function save(slug: string, options: readonly object[], { deleted = [], replacements = {}, cleared }: Deletes = {}) {
  return testApp.app.inject({ method: "PUT", url: `/api/option-lists/${slug}`, payload: { options, deleted, replacements, cleared } });
}

function add(slug: string, name: string) {
  return testApp.app.inject({ method: "POST", url: `/api/option-lists/${slug}`, payload: { name } });
}

async function addMode(name: string): Promise<Option> {
  return (await add("desk-modes", name)).json().data;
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
  expect(response.json()).toEqual({ message: copy.server.optionLists.noListError("moods") });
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
  expect(change.label).toBe(copy.changes.deleted(copy.terms.color, "Gray"));
  expect(data[0]).toEqual({ id: red.id, name: "Crimson", color: "#dc2626", position: 0, extras: {} });
  expect(data.at(-1)).toMatchObject({ name: "Sand", color: "#d6c7a1", position: 12 });
  expect(data.map((option: Option) => option.name)).not.toContain("Gray");
  expect(await list("palette")).toEqual(data);

  const undo = await testApp.app.inject({ method: "POST", url: `/api/changes/${change.id}/undo` });
  expect(undo.statusCode).toBe(200);
  expect(await list("palette")).toEqual(seededPalette);
});

test("a save is named by what it deletes, else by the one thing it changed, else as an edit of the list", async () => {
  const remote = await addMode("Remote");
  const office = await addMode("Office");
  const hybrid = await addMode("Hybrid");

  const renamed = await save("desk-modes", [{ ...remote, name: "Away" }, office, hybrid]);
  expect(renamed.json().change.label).toBe(copy.changes.renamed("Remote", "Away"));
  const onSite = await save("desk-modes", [{ ...remote, name: "Away" }, { ...office, extras: { onSite: true } }, hybrid]);
  expect(onSite.json().change.label).toBe(copy.changes.changed("On site", "Office"));
  const reordered = await save("desk-modes", [hybrid, { ...remote, name: "Away" }, { ...office, extras: { onSite: true } }]);
  expect(reordered.json().change.label).toBe(copy.changes.changedWhole(quote("Desk modes"), "reordered"));
  const both = await save("desk-modes", [hybrid, { ...remote, name: "Gone" }, { ...office, extras: { onSite: false } }]);
  expect(both.json().change.label).toBe(copy.changes.changedWhole(quote("Desk modes"), "edited"));

  const one = await save("desk-modes", [{ ...remote, name: "Gone" }, { ...office, extras: { onSite: false } }], { deleted: [hybrid.id] });
  expect(one.json().change.label).toBe(copy.changes.deleted(workModes.labels, "Hybrid"));

  const two = await save("desk-modes", [], { deleted: [remote.id, office.id] });
  expect(two.json().change.label).toBe(copy.changes.deletedCount(2, workModes.labels));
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
  expect(response.json().message).toBe(copy.optionLists.errors.hexColor(copy.optionLists.errors.optionLabel(copy.terms.color, "Red")));
});

test("a save keeping an option deleted since is refused", async () => {
  const response = await save("palette", [
    ...seededPalette,
    { id: "0190a1b2-0000-7000-8000-000000000001", name: "Ghost", color: "#000000", extras: {} },
  ]);

  expect(response.statusCode).toBe(409);
  expect(response.json()).toEqual({ message: copy.server.optionLists.optionsDeletedError(copy.terms.color) });
});

test("a save that leaves out an option added since is refused", async () => {
  const remote = await addMode("Remote");
  await addMode("Office");

  const response = await save("desk-modes", [remote]);

  expect(response.statusCode).toBe(409);
  expect(response.json()).toEqual({ message: copy.server.optionLists.optionsAddedError(workModes.labels) });
  expect((await list("desk-modes")).map((option) => option.name)).toEqual(["Remote", "Office"]);
});

test("a quick-add appends the option with the next Palette color and default extras", async () => {
  const response = await add("desk-modes", " Remote ");

  expect(response.statusCode).toBe(200);
  expect(response.json()).toMatchObject({
    data: { name: "Remote", color: color("Gray").id, position: 0, extras: { onSite: false } },
    change: { label: copy.changes.addedTo("Remote", quote("Desk modes")) },
  });
  expect(await addMode("Office")).toMatchObject({ color: color("Red").id, position: 1 });
});

test("a quick-add of an existing name is refused, ignoring case", async () => {
  await addMode("Remote");

  const response = await add("desk-modes", "remote");

  expect(response.statusCode).toBe(409);
  expect(response.json()).toEqual({ message: copy.optionLists.errors.nameTaken(workModes.labels, "remote") });
});

test("usages count the records that use an option", async () => {
  const remote = await addMode("Remote");
  await addJob("A", remote.id);
  await addJob("B", remote.id);

  const response = await testApp.app.inject({ method: "GET", url: `/api/option-lists/desk-modes/${remote.id}/usages` });

  expect(response.json()).toEqual({ records: 2, links: 0, clearable: true });
});

test("deleting an option in use needs a replacement, which takes its records", async () => {
  const remote = await addMode("Remote");
  const office = await addMode("Office");
  await addJob("A", remote.id);

  const refused = await save("desk-modes", [office], { deleted: [remote.id] });
  expect(refused.statusCode).toBe(409);
  expect(refused.json()).toEqual({ message: copy.server.optionLists.inUseError(workModes.labels, "Remote", { records: 1, links: 0 }) });

  const response = await save("desk-modes", [office], { deleted: [remote.id], replacements: { [remote.id]: office.id } });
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
  expect(await list("desk-modes")).toEqual([{ ...remote, color: color("Blue").id }]);
});

test("a list option must use a color that is in the Palette", async () => {
  const remote = await addMode("Remote");

  const response = await save("desk-modes", [{ ...remote, color: "0190a1b2-0000-7000-8000-000000000001" }]);

  expect(response.statusCode).toBe(409);
  expect(response.json()).toEqual({ message: copy.server.optionLists.colorGoneError });
});

async function customSetup(several: boolean) {
  const field = await testApp.app.inject({
    method: "POST",
    url: "/api/custom-fields",
    payload: { entityType: "organizations", label: "Where", kind: "list", list: "locations", several },
  });
  const fieldId: string = field.json().data.id;
  const place = async (name: string): Promise<Option> =>
    (await testApp.app.inject({ method: "POST", url: "/api/option-lists/locations", payload: { name } })).json().data;
  const create = async (name: string, value: unknown) =>
    (await testApp.app.inject({ method: "POST", url: "/api/entities/organizations", payload: { name, [fieldId]: value } })).json().data.id as string;
  return { fieldId, place, create };
}

async function stored(id: string) {
  const [row] = await testApp.database.db.select().from(organizations).where(eq(organizations.id, id));
  return row;
}

test("custom list usages are counted and a delete needs a replacement", async () => {
  const { place, create } = await customSetup(false);
  const rome = await place("Rome 1");
  await create("A", rome.id);

  const usages = await testApp.app.inject({ method: "GET", url: `/api/option-lists/locations/${rome.id}/usages` });
  expect(usages.json()).toEqual({ records: 1, links: 0, clearable: true });

  const refused = await save("locations", [], { deleted: [rome.id] });
  expect(refused.statusCode).toBe(409);
});

test("deleting a used option replaces it in custom values without touching updatedAt, and undo restores it", async () => {
  const { fieldId, place, create } = await customSetup(false);
  const rome = await place("Rome 2");
  const oslo = await place("Oslo 2");
  const id = await create("A", rome.id);
  const before = (await stored(id))?.updatedAt;

  const response = await save("locations", [oslo], { deleted: [rome.id], replacements: { [rome.id]: oslo.id } });
  expect(response.statusCode).toBe(200);
  const row = await stored(id);
  expect(row?.custom).toEqual({ [fieldId]: oslo.id });
  expect(row?.updatedAt).toEqual(before);

  const undo = await testApp.app.inject({ method: "POST", url: `/api/changes/${response.json().change.id}/undo` });
  expect(undo.statusCode).toBe(200);
  expect((await stored(id))?.custom).toEqual({ [fieldId]: rome.id });
});

test("replacing in a multi custom value leaves no duplicate", async () => {
  const { fieldId, place, create } = await customSetup(true);
  const rome = await place("Rome 3");
  const oslo = await place("Oslo 3");
  const lima = await place("Lima 3");
  const both = await create("Both", [rome.id, oslo.id, lima.id]);
  const only = await create("Only", [rome.id]);

  const options = (await list("locations")).filter((option) => option.id !== rome.id);
  const response = await save("locations", options, { deleted: [rome.id], replacements: { [rome.id]: oslo.id } });

  expect(response.statusCode).toBe(200);
  expect((await stored(both))?.custom).toEqual({ [fieldId]: [oslo.id, lima.id] });
  expect((await stored(only))?.custom).toEqual({ [fieldId]: [oslo.id] });
});

test("deleting an option in use can clear it from its records instead", async () => {
  const remote = await addMode("Remote");
  const office = await addMode("Office");
  await addJob("A", remote.id);
  await addJob("B", office.id);

  const response = await save("desk-modes", [office], { deleted: [remote.id], cleared: [remote.id] });

  expect(response.statusCode).toBe(200);
  expect(await testApp.database.db.select({ title: jobs.title, modeId: jobs.modeId }).from(jobs).orderBy(asc(jobs.title))).toEqual([
    { title: "A", modeId: null },
    { title: "B", modeId: office.id },
  ]);

  const undo = await testApp.app.inject({ method: "POST", url: `/api/changes/${response.json().change.id}/undo` });
  expect(undo.statusCode).toBe(200);
  expect(await testApp.database.db.select({ modeId: jobs.modeId }).from(jobs).where(eq(jobs.title, "A"))).toEqual([{ modeId: remote.id }]);
});

test("a cleared option must be deleted and not replaced", async () => {
  const remote = await addMode("Remote");
  const office = await addMode("Office");

  const kept = await save("desk-modes", [remote, office], { cleared: [remote.id] });
  expect(kept.statusCode).toBe(400);

  const both = await save("desk-modes", [office], { deleted: [remote.id], cleared: [remote.id], replacements: { [remote.id]: office.id } });
  expect(both.statusCode).toBe(400);
});

test("clearing drops the option from custom values, single and multi, and undo restores them", async () => {
  const field = (several: boolean) =>
    testApp.app.inject({ method: "POST", url: "/api/custom-fields", payload: { entityType: "organizations", label: several ? "Many" : "One", kind: "list", list: "locations", several } });
  const oneId: string = (await field(false)).json().data.id;
  const manyId: string = (await field(true)).json().data.id;
  const pick = async (name: string): Promise<Option> =>
    (await testApp.app.inject({ method: "POST", url: "/api/option-lists/locations", payload: { name } })).json().data;
  const finance = await pick("Finance");
  const retail = await pick("Retail");
  const write = async (name: string, values: Record<string, unknown>) =>
    (await testApp.app.inject({ method: "POST", url: "/api/entities/organizations", payload: { name, ...values } })).json().data.id as string;
  const a = await write("A", { [oneId]: finance.id, [manyId]: [finance.id, retail.id] });
  const b = await write("B", { [manyId]: [finance.id] });

  const response = await save("locations", [retail], { deleted: [finance.id], cleared: [finance.id] });

  expect(response.statusCode).toBe(200);
  expect((await stored(a))?.custom).toEqual({ [manyId]: [retail.id] });
  expect((await stored(b))?.custom).toEqual({});

  await testApp.app.inject({ method: "POST", url: `/api/changes/${response.json().change.id}/undo` });
  expect((await stored(a))?.custom).toEqual({ [oneId]: finance.id, [manyId]: [finance.id, retail.id] });
  expect((await stored(b))?.custom).toEqual({ [manyId]: [finance.id] });
});

test("a quick-add without a name is refused and adds nothing", async () => {
  const response = await add("desk-modes", "  ");

  expect(response.statusCode).toBe(400);
  expect(response.json().message).toEqual(expect.any(String));
  expect(await list("desk-modes")).toEqual([]);
});

test("usages of an id that is not an option id, or on an unknown list, are not found", async () => {
  const usages = (slug: string, id: string) => testApp.app.inject({ method: "GET", url: `/api/option-lists/${slug}/${id}/usages` });

  expect((await usages("desk-modes", "nope")).statusCode).toBe(404);
  expect((await usages("moods", "0190a1b2-0000-7000-8000-000000000001")).statusCode).toBe(404);
});

test("a quick-add with an empty Palette is refused", async () => {
  await withoutJournal(testApp.database.db, (tx) => tx.delete(palette));

  const response = await add("desk-modes", "Remote");

  expect(response.statusCode).toBe(409);
  expect(await list("desk-modes")).toEqual([]);
});

test("a Palette color can't be cleared from options, since every option needs one", async () => {
  const [gray, ...rest] = seededPalette;
  if (!gray) throw new Error("no colors");
  expect((await testApp.app.inject({ method: "GET", url: `/api/option-lists/palette/${gray.id}/usages` })).json()).toMatchObject({
    clearable: false,
  });

  const response = await save("palette", rest, { deleted: [gray.id], cleared: [gray.id] });

  expect(response.statusCode).toBe(409);
  expect(await list("palette")).toEqual(seededPalette);
});

test("a save picking a Palette color deleted meanwhile is refused, not a server error", async () => {
  const last = seededPalette.at(-1) as Option;

  const response = await whileHeld(
    testApp.database.db,
    (tx) => tx.delete(palette).where(eq(palette.id, last.id)),
    () => save("desk-modes", [{ name: "Remote", color: last.id, extras: { onSite: false } }]),
  );

  expect(response.statusCode).toBe(409);
  expect(await list("desk-modes")).toEqual([]);
});

test("a list save waits for a Palette save that recolors its options instead of deadlocking with it", async () => {
  const [first, second] = seededPalette as [Option, Option];
  const remote = (await add("desk-modes", "Remote")).json().data as Option;

  const response = await whileHeld(
    testApp.database.db,
    (tx) => tx.select().from(palette).for("update"),
    () => save("desk-modes", [{ ...remote, name: "Hybrid", color: second.id }]),
    (tx) => tx.update(modes).set({ color: first.id }).where(eq(modes.id, remote.id)),
  );

  expect(response.statusCode, response.body).toBe(200);
});

// Every write locks several rows of one table in id order. A quick-add that held the Palette in its own order could take
// a later color first and deadlock with a Palette save.
test("a quick-add while a Palette save holds a color waits its turn instead of deadlocking", async () => {
  expect((await save("palette", seededPalette.toReversed())).statusCode).toBe(200);
  const ids = seededPalette.map((color) => color.id).sort();

  const response = await whileHeld(
    testApp.database.db,
    async (tx) => {
      await tx.execute(sql`SET LOCAL deadlock_timeout = '10s'`);
      await tx.select().from(palette).where(eq(palette.id, ids[0] as string)).for("update");
    },
    () => add("desk-modes", "Remote"),
    (tx) => tx.select().from(palette).where(eq(palette.id, ids.at(-1) as string)).for("update"),
  );

  expect(response.statusCode, response.body).toBe(200);
});

test("a NUL in an option name is dropped", async () => {
  const response = await add("desk-modes", `Re${String.fromCharCode(0)}mote`);

  expect(response.statusCode, response.body).toBe(200);
  expect(response.json().data.name).toBe("Remote");
});
