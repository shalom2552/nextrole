import { copy, listTitleTaken, starterFields } from "@nextrole/shared";
import { sql } from "drizzle-orm";
import type pg from "pg";
import { afterEach, expect, test } from "vitest";
import { withoutJournal } from "../journal/journal.js";
import { createTestApp, type TestApp } from "../test-app.js";
import { migratedBefore } from "./test-database.js";

const { fields: names, lists } = copy.starter;

// Each name as the app wrote it before 0053, beside the name it has now. The built-in lists' seeds are not in the
// catalog: old SQL migrations wrote them.
const fields = [
  ["organizations", "Careers page", names.careers],
  ["organizations", "Tech stack", names.techStack],
  ["contacts", "How we met", names.howWeMet],
  ["contacts", "Introduced by", names.introducedBy],
  ["applications", "Work mode", names.workMode],
  ["applications", "Referred by", names.referrer],
  ["applications", "Employment type", names.employmentType],
] as const;
const titles = [
  ["Company sizes", lists.companySizes.title],
  ["Tech stack", lists.techStack.title],
  ["How we met", lists.howWeMet.title],
  ["Work modes", lists.workModes.title],
  ["Source channels", lists.sourceChannels.title],
  ["Employment types", lists.employmentTypes.title],
] as const;
const howWeMet = lists.howWeMet.options;
const employment = lists.employmentTypes.options;
const options = [
  ["How we met", "Former colleague", howWeMet[0]],
  ["How we met", "Friend of a friend", howWeMet[5]],
  ["How we met", "Online community", howWeMet[6]],
  ["Employment types", "Full-time", employment[0]],
  ["Employment types", "Part-time", employment[1]],
] as const;
const builtIn = [
  ["organization_kinds", "Academy/bootcamp", "Academy/Bootcamp"],
  ["organization_kinds", "Recruiting agency", "Recruiting Agency"],
  ["contact_kinds", "Hiring manager", "Hiring Manager"],
  ["hiring_roles", "Hiring manager", "Hiring Manager"],
] as const;

type Query = (query: string, values?: unknown[]) => Promise<pg.QueryResult["rows"][number]>;

async function addList(one: Query, title: string, names: readonly string[]): Promise<string> {
  const { id } = await one(`INSERT INTO user_lists (title) VALUES ($1) RETURNING id`, [title]);
  for (const [position, name] of names.entries()) {
    await one(`INSERT INTO user_list_options (list_id, name, position, color_id) SELECT $1, $2, $3, id FROM palette ORDER BY position LIMIT 1`, [id, name, position]);
  }
  return id;
}

async function addField(one: Query, entityType: string, label: string, kind: string, settings: object = {}, list: string | null = null): Promise<string> {
  const position = (await one(`SELECT coalesce(max(position) + 1, 0)::int AS n FROM custom_field_definitions WHERE entity_type = $1`, [entityType])).n;
  const { id } = await one(
    `INSERT INTO custom_field_definitions (entity_type, label, position, kind, settings, user_list_id) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
    [entityType, label, position, kind, JSON.stringify(settings), list],
  );
  return id;
}

const addListField = (one: Query, entityType: string, label: string, list: string) => addField(one, entityType, label, "list", { list, several: false }, list);

// Every starter field counts as installed, so the start after the migrations adds none and the test sees only its own.
async function allInstalled(one: Query) {
  for (const [type, declared] of Object.entries(starterFields)) {
    for (const { key } of declared) {
      await one(`INSERT INTO installed_starter_fields (entity_type, key) VALUES ($1, $2) ON CONFLICT DO NOTHING`, [type, key]);
    }
  }
}

// The starter fields and lists as a database had them before 0053; 0044 already made the Applications' first ones.
async function oldDefaults(one: Query) {
  const made: Record<string, string> = {};
  made["Company sizes"] = await addList(one, "Company sizes", ["1–10", "11–50"]);
  made["Tech stack"] = await addList(one, "Tech stack", ["TypeScript"]);
  made["How we met"] = await addList(one, "How we met", ["Former colleague", "School", "Friend of a friend", "Online community"]);
  made["Employment types"] = await addList(one, "Employment types", ["Full-time", "Part-time", "Contract"]);
  await addField(one, "organizations", "Careers page", "url");
  await addListField(one, "organizations", "Tech stack", made["Tech stack"]);
  await addListField(one, "contacts", "How we met", made["How we met"]);
  await addField(one, "contacts", "Introduced by", "relation", { target: "contacts", several: false });
  await addListField(one, "applications", "Employment type", made["Employment types"]);
  await allInstalled(one);
}

async function read(client: pg.Client) {
  const rows = async (query: string, values: unknown[] = []) => (await client.query(query, values)).rows;
  return {
    labels: async (type: string) => (await rows(`SELECT label FROM custom_field_definitions WHERE entity_type = $1`, [type])).map((row) => row.label),
    titles: async () => (await rows(`SELECT title FROM user_lists`)).map((row) => row.title),
    optionsOf: async (title: string) =>
      (await rows(`SELECT o.name FROM user_list_options o JOIN user_lists l ON l.id = o.list_id WHERE l.title = $1 ORDER BY o.position`, [title])).map((row) => row.name),
    builtIn: async (table: string) => (await rows(`SELECT name FROM ${table}`)).map((row) => row.name),
    ids: async () => (await rows(`SELECT id, label FROM custom_field_definitions UNION ALL SELECT id, title FROM user_lists ORDER BY id`)).map((row) => row.id),
  };
}

let testApp: TestApp | undefined;

afterEach(async () => {
  await testApp?.close();
  testApp = undefined;
});

test("a fresh database has every default name in its new form", async () => {
  testApp = await createTestApp();
  const { rows } = await testApp.database.db.execute(sql`SELECT label FROM custom_field_definitions UNION ALL SELECT title FROM user_lists UNION ALL SELECT name FROM user_list_options`);
  const stored = rows.map((row) => row.label);

  for (const [old, now] of [...fields.map(([, ...pair]) => pair), ...titles, ...options.map(([, ...pair]) => pair)]) {
    expect(stored).toContain(now);
    expect(stored).not.toContain(old);
  }
  for (const [table, old, now] of builtIn) {
    const kinds = (await testApp.database.db.execute(sql.raw(`SELECT name FROM ${table}`))).rows.map((row) => row.name);
    expect(kinds).toContain(now);
    expect(kinds).not.toContain(old);
  }
});

test("default names the user left alone take their new form in place", async () => {
  await migratedBefore("0053", async (one, client, migrate) => {
    await oldDefaults(one);
    const db = await read(client);
    const ids = await db.ids();

    await migrate();

    for (const [type, old, now] of fields) {
      expect(await db.labels(type)).toContain(now);
      expect(await db.labels(type)).not.toContain(old);
    }
    for (const [old, now] of titles) {
      expect(await db.titles()).toContain(now);
      expect(await db.titles()).not.toContain(old);
    }
    expect(await db.optionsOf(lists.howWeMet.title)).toEqual([howWeMet[0], "School", howWeMet[5], howWeMet[6]]);
    expect(await db.optionsOf(lists.employmentTypes.title)).toEqual([employment[0], employment[1], "Contract"]);
    for (const [table, old, now] of builtIn) {
      expect(await db.builtIn(table)).toContain(now);
      expect(await db.builtIn(table)).not.toContain(old);
    }
    expect(await db.ids()).toEqual(ids);
  });
});

test("a default name the user changed, even only in case, stays as the user left it", async () => {
  await migratedBefore("0053", async (one, client, migrate) => {
    const met = await addList(one, "how we met", ["Former colleague", "Friend of a friend"]);
    const types = await addList(one, "Employment types", ["Full time", "part-time"]);
    await addField(one, "organizations", "careers page", "url");
    await addListField(one, "contacts", "Met via", met);
    await addListField(one, "applications", "Employment type", types);
    await one(`UPDATE custom_field_definitions SET label = 'Mode' WHERE entity_type = 'applications' AND label = 'Work mode'`);
    await one(`UPDATE user_lists SET title = 'Channels' WHERE title = 'Source channels'`);
    await one(`UPDATE organization_kinds SET name = 'Bootcamp' WHERE name = 'Academy/bootcamp'`);
    await one(`UPDATE contact_kinds SET name = 'Hiring Mgr' WHERE name = 'Hiring manager'`);
    await one(`UPDATE hiring_roles SET name = 'hiring manager' WHERE name = 'Hiring manager'`);
    await allInstalled(one);
    const db = await read(client);

    await migrate();

    expect(await db.labels("organizations")).toEqual(["careers page"]);
    expect(await db.labels("contacts")).toEqual(["Met via"]);
    expect(await db.labels("applications")).toContain("Mode");
    expect(await db.labels("applications")).toContain(names.employmentType);
    expect(await db.titles()).toEqual(expect.arrayContaining(["how we met", "Channels", lists.employmentTypes.title]));
    expect(await db.optionsOf("how we met")).toEqual(["Former colleague", "Friend of a friend"]);
    expect(await db.optionsOf(lists.employmentTypes.title)).toEqual(["Full time", "part-time"]);
    expect(await db.builtIn("organization_kinds")).toEqual(expect.arrayContaining(["Bootcamp", "Recruiting Agency"]));
    expect(await db.builtIn("contact_kinds")).toContain("Hiring Mgr");
    expect(await db.builtIn("hiring_roles")).toContain("hiring manager");
  });
});

test("a clash leaves the user's names and values as they were and the rest renamed", async () => {
  await migratedBefore("0053", async (one, client, migrate) => {
    const starterList = await addList(one, "How we met", ["Former colleague"]);
    await addList(one, "HOW YOU MET", ["Former colleague"]);
    await addListField(one, "contacts", "How we met", starterList);
    await addField(one, "contacts", "how you met", "text");
    const contactNotes = await addField(one, "contacts", "Notes", "text");
    const orgNotes = await addField(one, "organizations", "notes", "longText");
    const colors = await addList(one, "Colors", ["Navy"]);
    await addField(one, "contacts", "Introduced by", "relation", { target: "contacts", several: false });
    const dana = (await one(`INSERT INTO contacts (name, custom) VALUES ('Dana', $1) RETURNING id`, [JSON.stringify({ [contactNotes]: "Met at a meetup" })])).id;
    const acme = (await one(`INSERT INTO organizations (name, custom) VALUES ('Acme', $1) RETURNING id`, [JSON.stringify({ [orgNotes]: "Hiring in spring" })])).id;
    await allInstalled(one);
    const db = await read(client);

    await migrate();

    expect(await db.labels("contacts")).toEqual(expect.arrayContaining(["How we met", "how you met", "Notes", names.introducedBy]));
    expect(await db.labels("organizations")).toEqual(["notes"]);
    expect(await db.titles()).toEqual(expect.arrayContaining(["How we met", "HOW YOU MET", "Colors"]));
    expect(await db.optionsOf("How we met")).toEqual([howWeMet[0]]);
    expect(await db.optionsOf("HOW YOU MET")).toEqual(["Former colleague"]);
    expect(await db.optionsOf("Colors")).toEqual(["Navy"]);
    expect((await one(`SELECT id FROM user_lists WHERE title = 'Colors'`)).id).toBe(colors);
    expect((await one(`SELECT custom FROM contacts WHERE id = $1`, [dana])).custom).toEqual({ [contactNotes]: "Met at a meetup" });
    expect((await one(`SELECT custom FROM organizations WHERE id = $1`, [acme])).custom).toEqual({ [orgNotes]: "Hiring in spring" });
  });
});

test("the app refuses a new field named Notes on Contacts or Organizations and a new list titled Colors, and still saves one made before", async () => {
  testApp = await createTestApp();
  const { app, database } = testApp;
  const inject = (method: "POST" | "PATCH", url: string, payload: object) => app.inject({ method, url, payload });
  const notes = copy.terms.notes.title;
  const colors = copy.terms.palette.title;

  for (const entityType of ["contacts", "organizations"]) {
    const refused = await inject("POST", "/api/custom-fields", { entityType, label: notes.toUpperCase(), kind: "text" });
    expect(refused.statusCode).toBe(400);
    expect(refused.json().errors.label).toBe(copy.fields.errors.nameTaken);
  }
  const list = await inject("POST", "/api/option-lists", { title: colors.toLowerCase() });
  expect(list.statusCode).toBe(400);
  expect(list.json().message).toBe(listTitleTaken);

  const [field] = (
    await withoutJournal(database.db, (tx) =>
      tx.execute(sql`INSERT INTO custom_field_definitions (entity_type, label, position, kind) VALUES ('contacts', ${notes}, 99, 'text') RETURNING id`),
    )
  ).rows;
  const [own] = (await withoutJournal(database.db, (tx) => tx.execute(sql`INSERT INTO user_lists (title) VALUES (${colors}) RETURNING id`))).rows;
  expect((await inject("PATCH", `/api/custom-fields/${field?.id}`, { showInTable: true })).statusCode).toBe(200);
  expect((await inject("POST", `/api/option-lists/${own?.id}`, { name: "Navy" })).statusCode).toBe(200);
});
