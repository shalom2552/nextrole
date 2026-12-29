import {
  copy,
  type CustomFieldDefinition,
  type EntitySlug,
  isNewList,
  type Option,
  optionLists,
  type StarterOption,
  starterFields,
  starterOptions,
  switchesOff,
  type UserOptionList,
} from "@nextrole/shared";
import { sql } from "drizzle-orm";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from "vitest";
import { withoutJournal } from "../journal/journal.js";
import { palette } from "../option-lists/palette.js";
import { createTestApp, type TestApp } from "../test-app.js";
import { installStarterFields } from "./starter-fields.js";

let testApp: TestApp;

async function request<T>(method: "GET" | "POST" | "PATCH" | "PUT" | "DELETE", url: string, payload?: object): Promise<T> {
  const response = await testApp.app.inject({ method, url, payload });
  expect(response.statusCode, response.body).toBe(200);
  return response.json();
}

const install = () => installStarterFields(testApp.database.db);
const unjournaled = (statement: ReturnType<typeof sql>) => withoutJournal(testApp.database.db, (tx) => tx.execute(statement));
async function uninstall(type: EntitySlug, key?: string) {
  const which = key === undefined ? sql`` : sql` AND key = ${key}`;
  await unjournaled(sql`DELETE FROM installed_starter_fields WHERE entity_type = ${type}${which}`);
  if (key !== undefined) return;
  await unjournaled(sql`DELETE FROM custom_field_definitions WHERE entity_type = ${type}`);
  await unjournaled(sql`DELETE FROM user_lists WHERE id NOT IN (SELECT user_list_id FROM custom_field_definitions WHERE user_list_id IS NOT NULL)`);
}
const fields = (type: EntitySlug) => request<CustomFieldDefinition[]>("GET", `/api/custom-fields?entityType=${type}`);
const labels = async (type: EntitySlug) => (await fields(type)).map((field) => field.label);
const declaredLabels = (type: EntitySlug) => starterFields[type].map((field) => field.label);

async function asDeclared(field: CustomFieldDefinition) {
  const { id: _id, entityType: _type, position: _position, ...rest } = field;
  if (rest.kind !== "list") return rest;
  const lists = await request<UserOptionList[]>("GET", "/api/option-lists");
  const list = lists.find((one) => one.id === rest.list);
  if (!list) return rest;
  const found = await request<Option[]>("GET", `/api/option-lists/${rest.list}`);
  const colorName = new Map((await request<Option[]>("GET", "/api/option-lists/palette")).map((color) => [color.id, color.name]));
  const options = list.colored ? { colored: true, options: found.map((option) => ({ name: option.name, color: colorName.get(option.color) })) } : { options: found.map((option) => option.name) };
  const { done, ...settings } = rest;
  const doneName = found.find((option) => option.id === done)?.name;
  return { ...settings, list: { new: list.title, ...options }, ...(doneName !== undefined && { done: doneName }) };
}

describe("a fresh install", () => {
  beforeAll(async () => {
    testApp = await createTestApp();
  });

  afterAll(async () => {
    await testApp.close();
  });

  test.each(["organizations", "contacts", "applications", "tasks"] as const)("a fresh install has the %s starter fields as declared, in order", async (type) => {
    const installed = await Promise.all((await fields(type)).map(asDeclared));

    expect(installed).toEqual(starterFields[type].map(({ key: _key, ...draft }) => ({ ...switchesOff, ...draft })));
  });

  test("a fresh install shows the starter Deadline on the Calendar, and no other starter field", async () => {
    const onCalendar = (await Promise.all((["organizations", "contacts", "applications"] as const).map(fields))).flat().filter((field) => field.showOnCalendar);

    expect(onCalendar.map((field) => [field.entityType, field.label, field.kind])).toEqual([["applications", copy.starter.fields.deadline, "date"]]);
  });

  test("a fresh database has each built-in list's starter options in order, each with its color", async () => {
    const colors = await request<Option[]>("GET", "/api/option-lists/palette");
    const colorName = new Map(colors.map((color) => [color.id, color.name]));

    expect(colors.map(({ name, color }) => ({ name, hex: color }))).toEqual(starterOptions.palette);
    for (const { slug } of optionLists) {
      if (slug === "palette") continue;
      const declared: readonly StarterOption[] = starterOptions[slug];
      const options = await request<Option[]>("GET", `/api/option-lists/${slug}`);
      expect(
        options.map(({ name, color, extras }) => ({ name, color: colorName.get(color), extras })),
        slug,
      ).toEqual(declared.map(({ name, color, extras }) => ({ name, color, extras: extras ?? {} })));
    }
  });

  test("a starter list with no colors of its own still gives its options different colors, with the color switch off", async () => {
    const lists = await request<UserOptionList[]>("GET", "/api/option-lists");
    for (const field of starterFields.organizations) {
      if (field.kind !== "list" || !isNewList(field.list) || "colored" in field.list) continue;
      const made = (await fields("organizations")).find((one) => one.label === field.label);
      const id = made?.kind === "list" ? made.list : "";
      const options = await request<Option[]>("GET", `/api/option-lists/${id}`);
      expect(new Set(options.map((option) => option.color)).size, field.label).toBeGreaterThan(1);
      expect(lists.find((list) => list.id === id)?.colored, field.label).toBe(false);
    }
  });

  test("Priorities and Task Statuses start with the color switch on and their own colors", async () => {
    const lists = await request<UserOptionList[]>("GET", "/api/option-lists");
    const colorName = new Map((await request<Option[]>("GET", "/api/option-lists/palette")).map((color) => [color.id, color.name]));
    const { lists: titles } = copy.starter;
    const { red, orange, green, blue, gray } = copy.starter.options.palette;
    const colorsOf = async (title: string) => {
      const list = lists.find((one) => one.title === title);
      const options = await request<Option[]>("GET", `/api/option-lists/${list?.id}`);
      return { colored: list?.colored, options: options.map((option) => [option.name, colorName.get(option.color)]) };
    };
    const paired = (names: readonly string[], colors: readonly string[]) => names.map((name, index) => [name, colors[index]]);

    expect(await colorsOf(titles.priorities.title)).toEqual({ colored: true, options: paired(titles.priorities.options, [red, orange, green, blue]) });
    expect(await colorsOf(titles.taskStatuses.title)).toEqual({ colored: true, options: paired(titles.taskStatuses.options, [blue, green, orange, gray]) });
  });

  test("the install record is not journaled, so no undo can bring back a deleted starter field", async () => {
    const { database } = testApp;

    const { rows } = await database.db.execute(sql`SELECT count(*)::int AS triggers FROM pg_trigger WHERE tgrelid = 'installed_starter_fields'::regclass AND NOT tgisinternal`);

    expect(rows[0]).toEqual({ triggers: 0 });
  });
});

describe("on a database the user has used", () => {
  beforeEach(async () => {
    testApp = await createTestApp();
  });

  afterEach(async () => {
    await testApp.close();
  });

  test("a starter option the user deleted, or a list they emptied, stays that way after a restart", async () => {
    const { database } = testApp;
    const roles = await request<Option[]>("GET", "/api/option-lists/roles");
    const stages = await request<Option[]>("GET", "/api/option-lists/stages");
    const kept = stages.slice(0, -1);
    await request("PUT", "/api/option-lists/roles", { options: [], deleted: roles.map((role) => role.id), replacements: {} });
    await request("PUT", "/api/option-lists/stages", { options: kept, deleted: [stages.at(-1)?.id], replacements: {} });

    await database.migrate();

    expect(await request<Option[]>("GET", "/api/option-lists/roles")).toEqual([]);
    expect((await request<Option[]>("GET", "/api/option-lists/stages")).map((stage) => stage.name)).toEqual(kept.map((stage) => stage.name));
  });

  test("starter fields install once: a second start adds nothing", async () => {
    const { database } = testApp;
    const before = await request<UserOptionList[]>("GET", "/api/option-lists");

    await database.migrate();

    expect(await labels("organizations")).toEqual(declaredLabels("organizations"));
    expect(await labels("contacts")).toEqual(declaredLabels("contacts"));
    expect(await request<UserOptionList[]>("GET", "/api/option-lists")).toEqual(before);
  });

  test("a deleted or renamed starter field stays as the user left it after a restart and after migrations", async () => {
    const { database } = testApp;
    const [industry, size] = await fields("organizations");
    const lists = await request<UserOptionList[]>("GET", "/api/option-lists");
    const industries = lists.find((list) => list.title === copy.starter.lists.industries.title)?.id as string;
    await request("DELETE", `/api/custom-fields/${industry?.id}`);
    await request("DELETE", `/api/option-lists/${industries}`);
    await request("PATCH", `/api/custom-fields/${size?.id}`, { label: "Headcount", kind: "text" });

    await install();
    await database.migrate();
    await install();

    expect(await labels("organizations")).toEqual(["Headcount", ...declaredLabels("organizations").slice(2)]);
    expect((await request<UserOptionList[]>("GET", "/api/option-lists")).map((list) => list.title)).not.toContain(copy.starter.lists.industries.title);
  });

  test("a starter field the database already has by name, in any case, is not added again; its list title is reused", async () => {
    await uninstall("organizations");
    const list = await request<{ data: UserOptionList }>("POST", "/api/option-lists", { title: "company Sizes" });
    await request("POST", "/api/custom-fields", { entityType: "organizations", label: "industry", kind: "text" });

    await install();

    expect(await labels("organizations")).toEqual(["industry", ...declaredLabels("organizations").slice(1)]);
    const size = (await fields("organizations")).find((field) => field.label === copy.starter.fields.size);
    expect(size?.kind === "list" && size.list).toBe(list.data.id);
    expect((await request<UserOptionList[]>("GET", "/api/option-lists")).filter((one) => one.title.toLowerCase() === "industries")).toEqual([]);

    const industry = (await fields("organizations"))[0];
    await request("DELETE", `/api/custom-fields/${industry?.id}`);
    await install();
    expect(await labels("organizations")).not.toContain(copy.starter.fields.industry);
  });

  test("two starts at once both succeed and install each starter field once", async () => {
    await uninstall("organizations");
    await uninstall("contacts");

    expect(await Promise.all([install(), install(), install()])).toEqual([null, null, null]);

    expect(await labels("organizations")).toEqual(declaredLabels("organizations"));
    expect(await labels("contacts")).toEqual(declaredLabels("contacts"));
  });

  test("an empty Palette stops the install, not the start: nothing is installed, and the next start installs once it has a color", async () => {
    const { database } = testApp;
    await uninstall("organizations");
    const colors = await database.db.select().from(palette);
    await unjournaled(sql`TRUNCATE palette CASCADE`);

    const { starterFieldsRefused } = await database.migrate();

    expect(starterFieldsRefused?.message).toBe(copy.server.optionLists.paletteEmptyError);
    expect(await labels("organizations")).toEqual([]);

    await withoutJournal(database.db, (tx) => tx.insert(palette).values(colors));
    expect(await database.migrate()).toEqual({ starterFieldsRefused: null });
    expect(await labels("organizations")).toEqual(declaredLabels("organizations"));
  });

  test("a starter field reordered by the user keeps its place after a restart", async () => {
    const { database } = testApp;
    const ids = (await fields("contacts")).map((field) => field.id).reverse();
    await request("PUT", "/api/custom-fields/order", { entityType: "contacts", ids });

    await database.migrate();

    expect((await fields("contacts")).map((field) => field.id)).toEqual(ids);
  });

  test("a starter field declared after a database's first start installs once there, after the fields it has", async () => {
    const { database } = testApp;
    const careers = (await fields("organizations")).find((field) => field.label === copy.starter.fields.careers);
    await request("DELETE", `/api/custom-fields/${careers?.id}`);
    await uninstall("organizations", "careers");

    await database.migrate();
    await database.migrate();

    const others = declaredLabels("organizations").filter((label) => label !== copy.starter.fields.careers);
    expect(await labels("organizations")).toEqual([...others, copy.starter.fields.careers]);
  });
});
