import { copy, listTitleTaken, type Option, quote, type UserOptionList } from "@nextrole/shared";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import { customFieldDefinitions, organizations, userListOptions, userLists } from "../db/schema.js";
import { withoutJournal } from "../journal/journal.js";
import { createTestApp, type TestApp, whileHeld } from "../test-app.js";

let testApp: TestApp;

beforeAll(async () => {
  testApp = await createTestApp();
});

afterAll(async () => {
  await testApp.close();
});

beforeEach(async () => {
  await withoutJournal(testApp.database.db, async (tx) => {
    await tx.delete(organizations);
    await tx.delete(customFieldDefinitions);
    await tx.delete(userLists);
  });
});

const inject = (method: "GET" | "POST" | "PATCH" | "PUT" | "DELETE", url: string, payload?: object) =>
  testApp.app.inject({ method, url, payload });

const undo = (changeId: string) => inject("POST", `/api/changes/${changeId}/undo`);

async function makeList(title: string): Promise<UserOptionList> {
  const response = await inject("POST", "/api/option-lists", { title });
  expect(response.statusCode).toBe(200);
  return response.json().data;
}

async function addOption(listId: string, name: string): Promise<Option> {
  return (await inject("POST", `/api/option-lists/${listId}`, { name })).json().data;
}

async function makeField(label: string, extra: object) {
  const response = await inject("POST", "/api/custom-fields", { entityType: "organizations", label, ...extra });
  expect(response.statusCode).toBe(200);
  return response.json().data as { id: string; list?: string };
}

async function addOrganization(name: string, custom: object) {
  return withoutJournal(testApp.database.db, async (tx) => {
    const [row] = await tx.insert(organizations).values({ name, custom }).returning();
    return row as { id: string };
  });
}

async function customOf(id: string) {
  const [row] = await testApp.database.db.select({ custom: organizations.custom }).from(organizations).where(eq(organizations.id, id));
  return row?.custom;
}

const allLists = async (): Promise<UserOptionList[]> => (await inject("GET", "/api/option-lists")).json();

test("a list is created, renamed and given its color switch, each one undoable change", async () => {
  const created = await inject("POST", "/api/option-lists", { title: " Team sizes " });
  expect(created.json()).toMatchObject({
    data: { title: "Team sizes", colored: false },
    change: { label: copy.changes.added(copy.terms.list, "Team sizes") },
  });
  const { id } = created.json().data;
  const renamed = await inject("PATCH", `/api/option-lists/${id}`, { title: "Sizes" });
  expect(renamed.json()).toMatchObject({ data: { id, title: "Sizes", colored: false } });
  const colored = await inject("PATCH", `/api/option-lists/${id}`, { colored: true });
  expect(colored.json()).toMatchObject({
    data: { id, title: "Sizes", colored: true },
    change: { label: copy.changes.set(copy.terms.color.title.one, "Sizes", copy.changes.settingValue.on) },
  });
  expect(await allLists()).toEqual([{ id, title: "Sizes", colored: true }]);
  expect((await inject("PATCH", `/api/option-lists/${id}`, { colored: true })).json().change).toBeNull();
  await undo(colored.json().change.id);
  expect(await allLists()).toEqual([{ id, title: "Sizes", colored: false }]);
  await undo(renamed.json().change.id);
  expect(await allLists()).toMatchObject([{ title: "Team sizes" }]);
  await undo(created.json().change.id);
  expect(await allLists()).toEqual([]);
});

test("a color switch must be on or off, and a built-in list keeps its switch in settings", async () => {
  const modes = await makeList("Modes");
  expect((await inject("PATCH", `/api/option-lists/${modes.id}`, { colored: "yes" })).json()).toEqual({ message: copy.optionLists.errors.colorOnOrOff });
  expect((await inject("PATCH", "/api/option-lists/locations", { colored: true })).statusCode).toBe(409);
});

test("list names are unique ignoring case, built-in names included", async () => {
  const modes = await makeList("Modes");
  const other = await makeList("Other");
  expect((await inject("POST", "/api/option-lists", { title: "MODES" })).statusCode).toBe(409);
  expect((await inject("POST", "/api/option-lists", { title: copy.terms.location.title.many.toUpperCase() })).statusCode).toBe(400);
  expect((await inject("PATCH", `/api/option-lists/${other.id}`, { title: "modes" })).statusCode).toBe(409);
  expect((await inject("PATCH", `/api/option-lists/${modes.id}`, { title: "MODES" })).statusCode).toBe(200);
  expect((await inject("POST", "/api/option-lists", { title: "" })).statusCode).toBe(400);
});

test("an option added to a list of the user's own names the list in quotes, as the user's own text", async () => {
  const modes = await makeList("Modes");
  const response = await inject("POST", `/api/option-lists/${modes.id}`, { name: "Remote" });
  expect(response.json().change.label).toBe(copy.changes.addedTo("Remote", quote("Modes")));
});

test("built-in lists can't be renamed or deleted, but their options stay editable", async () => {
  expect((await inject("PATCH", "/api/option-lists/locations", { title: "Sectors" })).statusCode).toBe(409);
  expect((await inject("DELETE", "/api/option-lists/locations")).statusCode).toBe(409);
  expect((await inject("POST", "/api/option-lists/locations", { name: "Robotics" })).statusCode).toBe(200);
  expect((await inject("DELETE", "/api/option-lists/0190a1b2-0000-7000-8000-000000000001")).statusCode).toBe(404);
});

test("a user list keeps its own options; names repeat across lists but not within one", async () => {
  const modes = await makeList("Modes");
  const sizes = await makeList("Sizes");
  const remote = await addOption(modes.id, "Remote");
  await addOption(sizes.id, "Remote");
  expect((await inject("POST", `/api/option-lists/${modes.id}`, { name: "remote" })).statusCode).toBe(409);
  const office = await addOption(modes.id, "Office");
  expect(office.position).toBe(1);
  const saved = await inject("PUT", `/api/option-lists/${modes.id}`, {
    options: [office, { ...remote, name: "Away" }],
    deleted: [],
    replacements: {},
  });
  expect(saved.statusCode).toBe(200);
  expect((await inject("GET", `/api/option-lists/${modes.id}`)).json().map((option: Option) => option.name)).toEqual(["Office", "Away"]);
  expect((await inject("GET", `/api/option-lists/${sizes.id}`)).json().map((option: Option) => option.name)).toEqual(["Remote"]);
});

test("a record can't hold an option from another list than its field's", async () => {
  const modes = await makeList("Modes");
  const sizes = await makeList("Sizes");
  const remote = await addOption(modes.id, "Remote");
  const big = await addOption(sizes.id, "Big");
  const field = await makeField("Mode", { kind: "list", list: modes.id });
  const ok = await inject("POST", "/api/entities/organizations", { name: "A", [field.id]: remote.id });
  expect(ok.statusCode).toBe(200);
  const usages = await inject("GET", `/api/option-lists/${modes.id}/${remote.id}/usages`);
  expect(usages.json()).toEqual({ records: 1, links: 0, history: 0, profile: false, clearable: true });
  expect((await inject("POST", "/api/entities/organizations", { name: "B", [field.id]: big.id })).statusCode).toBe(409);
});

test("deleting a list a field uses is refused and names the fields", async () => {
  const modes = await makeList("Modes");
  await makeField("Mode", { kind: "list", list: modes.id });
  await inject("POST", "/api/custom-fields", { entityType: "contacts", label: "Work", kind: "list", list: modes.id });
  const response = await inject("DELETE", `/api/option-lists/${modes.id}`);
  expect(response.statusCode).toBe(409);
  expect(response.json().message).toBe(
    copy.server.optionLists.listInUseError("Modes", [
      copy.server.optionLists.fieldOfType("Mode", copy.terms.organization),
      copy.server.optionLists.fieldOfType("Work", copy.terms.contact),
    ]),
  );
});

test("deleting an unused list removes its options, and undo brings both back", async () => {
  const modes = await makeList("Modes");
  await addOption(modes.id, "Remote");
  const response = await inject("DELETE", `/api/option-lists/${modes.id}`);
  expect(response.json().change.label).toBe(copy.changes.deleted(copy.terms.list, "Modes"));
  expect(await allLists()).toEqual([]);
  expect(await testApp.database.db.select().from(userListOptions)).toEqual([]);
  expect((await undo(response.json().change.id)).statusCode).toBe(200);
  expect((await inject("GET", `/api/option-lists/${modes.id}`)).json().map((option: Option) => option.name)).toEqual(["Remote"]);
});

test("a delete that waits on a field taking the list sees the field and is refused", async () => {
  const modes = await makeList("Modes");
  const response = await whileHeld(
    testApp.database.db,
    async (tx) => {
      await tx.select().from(userLists).where(eq(userLists.id, modes.id)).for("key share");
      await tx.insert(customFieldDefinitions).values({
        entityType: "organizations",
        label: "Mode",
        position: 0,
        kind: "list",
        settings: { list: modes.id, several: false },
        userListId: modes.id,
      });
    },
    () => inject("DELETE", `/api/option-lists/${modes.id}`),
  );
  expect(response.statusCode).toBe(409);
  expect(await allLists()).toHaveLength(1);
});

test("a field that picks a list deleted meanwhile is refused", async () => {
  const modes = await makeList("Modes");
  const response = await whileHeld(
    testApp.database.db,
    (tx) => tx.delete(userLists).where(eq(userLists.id, modes.id)),
    () => inject("POST", "/api/custom-fields", { entityType: "organizations", label: "Mode", kind: "list", list: modes.id }),
  );
  expect(response.statusCode).toBe(400);
  expect(response.json().errors).toEqual({ list: copy.server.fields.pickListError });
  expect(await testApp.database.db.select().from(customFieldDefinitions)).toEqual([]);
});

test("a field made with a new list makes both in one change; picking an existing list makes none", async () => {
  const response = await inject("POST", "/api/custom-fields", { entityType: "organizations", label: "Mode", kind: "list", list: { new: "Modes" } });
  expect(response.statusCode).toBe(200);
  const [modes] = await allLists();
  expect(modes).toMatchObject({ title: "Modes" });
  expect(response.json().data.list).toBe(modes?.id);
  await makeField("Mode 2", { kind: "list", list: modes?.id });
  await makeField("Place", { kind: "list", list: "locations" });
  expect(await allLists()).toHaveLength(1);
  expect((await undo(response.json().change.id)).statusCode).toBe(409);
  await withoutJournal(testApp.database.db, (tx) => tx.delete(customFieldDefinitions).where(eq(customFieldDefinitions.label, "Mode 2")));
  expect((await undo(response.json().change.id)).statusCode).toBe(200);
  expect(await allLists()).toEqual([]);
});

test("a new list must have a free name", async () => {
  await makeList("Modes");
  const taken = await inject("POST", "/api/custom-fields", { entityType: "organizations", label: "Mode", kind: "list", list: { new: "modes" } });
  expect(taken.statusCode).toBe(409);
  expect(taken.json().errors).toEqual({ list: listTitleTaken });
  expect(await testApp.database.db.select().from(customFieldDefinitions)).toEqual([]);
});

test("text to Select with a new list adds the distinct values as options and loses nothing", async () => {
  const mode = await makeField("Mode", { kind: "text" });
  const a = await addOrganization("A", { [mode.id]: " Remote " });
  const b = await addOrganization("B", { [mode.id]: "remote" });
  const c = await addOrganization("C", { [mode.id]: "Office" });
  await addOrganization("D", {});
  const patch = { kind: "list", list: { new: "Modes" } };
  const preview = await inject("POST", `/api/custom-fields/${mode.id}/preview`, patch);
  expect(preview.json()).toEqual({ lost: [] });
  expect(await allLists()).toEqual([]);
  const response = await inject("PATCH", `/api/custom-fields/${mode.id}`, { ...patch, lost: [] });
  expect(response.statusCode).toBe(200);
  const listId = response.json().data.list;
  const options: Option[] = (await inject("GET", `/api/option-lists/${listId}`)).json();
  expect(options.map((option) => option.name)).toEqual(["Remote", "Office"]);
  const [remote, office] = options;
  expect(await customOf(a.id)).toEqual({ [mode.id]: remote?.id });
  expect(await customOf(b.id)).toEqual({ [mode.id]: remote?.id });
  expect(await customOf(c.id)).toEqual({ [mode.id]: office?.id });
  expect((await undo(response.json().change.id)).statusCode).toBe(200);
  expect(await customOf(a.id)).toEqual({ [mode.id]: " Remote " });
  expect(await allLists()).toEqual([]);
});

test("text to multi-select with a new list splits values at commas", async () => {
  const tags = await makeField("Tags", { kind: "text" });
  const a = await addOrganization("A", { [tags.id]: "Remote, Office" });
  const b = await addOrganization("B", { [tags.id]: "office" });
  const response = await inject("PATCH", `/api/custom-fields/${tags.id}`, { kind: "list", several: true, list: { new: "Tags" } });
  expect(response.statusCode).toBe(200);
  const options: Option[] = (await inject("GET", `/api/option-lists/${response.json().data.list}`)).json();
  expect(options.map((option) => option.name)).toEqual(["Remote", "Office"]);
  const [remote, office] = options;
  expect(await customOf(a.id)).toEqual({ [tags.id]: [remote?.id, office?.id] });
  expect(await customOf(b.id)).toEqual({ [tags.id]: [office?.id] });
});

test("text to Select with an existing list clears the values not in it, as the preview shows", async () => {
  const modes = await makeList("Modes");
  const remote = await addOption(modes.id, "Remote");
  const mode = await makeField("Mode", { kind: "text" });
  const a = await addOrganization("A", { [mode.id]: "remote" });
  const b = await addOrganization("B", { [mode.id]: "Mars" });
  const patch = { kind: "list", list: modes.id };
  const preview = await inject("POST", `/api/custom-fields/${mode.id}/preview`, patch);
  expect(preview.json().lost).toEqual([{ id: b.id, title: "B", value: "Mars" }]);
  expect((await inject("PATCH", `/api/custom-fields/${mode.id}`, { ...patch, lost: preview.json().lost })).statusCode).toBe(200);
  expect(await customOf(a.id)).toEqual({ [mode.id]: remote.id });
  expect(await customOf(b.id)).toEqual({});
  expect(await allLists()).toHaveLength(1);
});

test("a quick-add or save on a list deleted meanwhile is not found and writes nothing", async () => {
  for (const write of [
    (id: string) => inject("POST", `/api/option-lists/${id}`, { name: "Remote" }),
    (id: string) => inject("PUT", `/api/option-lists/${id}`, { options: [], deleted: [], replacements: {} }),
  ]) {
    const modes = await makeList("Modes");
    const response = await whileHeld(
      testApp.database.db,
      (tx) => tx.delete(userLists).where(eq(userLists.id, modes.id)),
      () => write(modes.id),
    );
    expect(response.statusCode).toBe(404);
    expect(await testApp.database.db.select().from(userListOptions)).toEqual([]);
  }
});

test("renaming a list that is gone is not found, and a bad title is refused", async () => {
  const modes = await makeList("Modes");

  expect((await inject("PATCH", "/api/option-lists/0190a1b2-0000-7000-8000-000000000001", { title: "X" })).statusCode).toBe(404);
  expect((await inject("PATCH", "/api/option-lists/nope", { title: "X" })).statusCode).toBe(404);
  expect((await inject("PATCH", `/api/option-lists/${modes.id}`, { title: "" })).statusCode).toBe(400);
  expect(await allLists()).toEqual([modes]);
});

test("a rename to the title the list has writes no change", async () => {
  const modes = await makeList("Modes");

  for (const patch of [{}, { title: "Modes" }]) {
    const response = await inject("PATCH", `/api/option-lists/${modes.id}`, patch);
    expect(response.statusCode, response.body).toBe(200);
    expect(response.json()).toEqual({ data: modes, change: null });
  }
});
