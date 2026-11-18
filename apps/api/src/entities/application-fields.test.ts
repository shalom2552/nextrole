import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import type { CustomFieldDefinition, Option, UserOptionList } from "@nextrole/shared";
import pg from "pg";
import { afterAll, beforeAll, expect, test } from "vitest";
import { createDatabase } from "../db/database.js";
import { createTestDatabase, type TestDatabase } from "../db/test-database.js";
import { unjournaledSetting } from "../journal/install.js";
import { createTestApp, type TestApp } from "../test-app.js";

let testApp: TestApp;

beforeAll(async () => {
  testApp = await createTestApp();
});

afterAll(async () => {
  await testApp.close();
});

async function request<T>(method: "GET" | "POST", url: string, payload?: object): Promise<T> {
  const response = await testApp.app.inject({ method, url, payload });
  expect(response.statusCode, response.body).toBe(200);
  return response.json();
}

const fields = () => request<CustomFieldDefinition[]>("GET", "/api/custom-fields?entityType=applications");

test("a fresh install gives Applications seven custom fields, in order, the first five shown in the table", async () => {
  const lists = await request<UserOptionList[]>("GET", "/api/option-lists");
  const listId = (title: string) => lists.find((list) => list.title === title)?.id;

  expect((await fields()).map(({ label, kind, showInTable, ...rest }) => ({ label, kind, showInTable, ...("list" in rest && { list: rest.list }), ...("target" in rest && { target: rest.target }) }))).toEqual([
    { label: "Location", kind: "list", showInTable: true, list: "locations" },
    { label: "Work mode", kind: "list", showInTable: true, list: listId("Work modes") },
    { label: "Salary", kind: "salary", showInTable: true },
    { label: "Source", kind: "list", showInTable: true, list: listId("Source channels") },
    { label: "Referred by", kind: "relation", showInTable: true, target: "contacts" },
    { label: "Referring organization", kind: "relation", showInTable: false, target: "organizations" },
    { label: "Posting", kind: "url", showInTable: false },
  ]);
  const names = async (title: string) => (await request<Option[]>("GET", `/api/option-lists/${listId(title)}`)).map((option) => option.name);
  expect(await names("Work modes")).toEqual(["Onsite", "Hybrid", "Remote"]);
  expect(await names("Source channels")).toEqual(["Referral", "LinkedIn", "Academy", "Agency", "Direct", "Meetup"]);
});

test("an Application holds its Salary, Source and Referred by in the preinstalled fields", async () => {
  const byLabel = new Map((await fields()).map((field) => [field.label, field]));
  const id = (label: string) => byLabel.get(label)?.id as string;
  const source = byLabel.get("Source");
  const referral = (await request<Option[]>("GET", `/api/option-lists/${source?.kind === "list" ? source.list : ""}`))[0]?.id;
  const acme = (await request<{ data: { id: string } }>("POST", "/api/entities/organizations", { name: "Acme" })).data.id;
  const dana = (await request<{ data: { id: string } }>("POST", "/api/entities/contacts", { name: "Dana" })).data.id;
  const values = { [id("Salary")]: { amount: 9500, period: "month" }, [id("Source")]: referral, [id("Referred by")]: dana };

  const { data } = await request<{ data: { values: Record<string, unknown> } }>("POST", "/api/entities/applications", { organization: acme, ...values });

  expect(data.values).toMatchObject(values);
});

// The migration that made them moves what the old columns held, so it runs on a database that has them.
type Row = pg.QueryResult["rows"][number];

async function beforeTheMove(run: (one: (query: string, values?: unknown[]) => Promise<Row>, client: pg.Client, migrate: () => Promise<void>) => Promise<void>) {
  const database: TestDatabase = await createTestDatabase();
  const folder = await mkdtemp(join(tmpdir(), "migrations-"));
  try {
    await cp(fileURLToPath(new URL("../../drizzle", import.meta.url)), folder, { recursive: true });
    const journalPath = join(folder, "meta", "_journal.json");
    const journal = JSON.parse(await readFile(journalPath, "utf8"));
    journal.entries = journal.entries.filter((entry: { tag: string }) => entry.tag < "0044");
    await writeFile(journalPath, JSON.stringify(journal));
    const before = createDatabase(database.config, { migrationsFolder: folder });
    await before.migrate();
    await before.close();

    const client = new pg.Client({ ...database.config, options: `-c ${unjournaledSetting}=on` });
    await client.connect();
    try {
      const one = async (query: string, values: unknown[] = []): Promise<Row> => (await client.query(query, values)).rows[0];
      const migrate = async () => {
        const after = createDatabase(database.config);
        try {
          await after.migrate();
        } finally {
          await after.close();
        }
      };
      await run(one, client, migrate);
    } finally {
      await client.end();
    }
  } finally {
    await rm(folder, { recursive: true });
    await database.drop();
  }
}

test("the move copies each Application's values into its custom fields and points saved views at them", async () => {
  await beforeTheMove(async (one, client, migrate) => {
    const acme = (await one(`INSERT INTO organizations (name) VALUES ('Acme') RETURNING id`)).id;
    const dana = (await one(`INSERT INTO contacts (name) VALUES ('Dana') RETURNING id`)).id;
    const stage = (await one(`SELECT id FROM stages ORDER BY position LIMIT 1`)).id;
    const city = (await one(`INSERT INTO locations (name, position, color_id) SELECT 'Berlin', 0, id FROM palette LIMIT 1 RETURNING id`)).id;
    const hybrid = (await one(`SELECT id FROM work_modes WHERE name = 'Hybrid'`)).id;
    const referral = (await one(`SELECT id FROM source_channels WHERE name = 'Referral'`)).id;
    const full = (
      await one(
        `INSERT INTO applications (organization_id, stage_id, location_id, work_mode_id, salary_amount, salary_period, source_id, referrer_id, referring_organization_id, posting)
         VALUES ($1, $2, $3, $4, 120000, 'year', $5, $6, $1, 'https://acme.example.com/jobs/1') RETURNING id`,
        [acme, stage, city, hybrid, referral, dana],
      )
    ).id;
    const bare = (await one(`INSERT INTO applications (organization_id, stage_id) VALUES ($1, $2) RETURNING id`, [acme, stage])).id;
    const state = { search: "", filters: [{ field: "workMode", type: "options", ids: [hybrid] }], sort: { field: "salary", direction: "desc" }, group: "source", viewType: "table", columns: ["role", "posting"] };
    await client.query(`INSERT INTO saved_views (entity_type, name, state) VALUES ('applications', 'Mine', $1)`, [JSON.stringify(state)]);

    await migrate();

    const ids = Object.fromEntries(
      (await client.query(`SELECT label, id FROM custom_field_definitions WHERE entity_type = 'applications'`)).rows.map((row) => [row.label, row.id]),
    );
    const custom = async (id: string) => (await one(`SELECT custom FROM applications WHERE id = $1`, [id])).custom;
    expect(await custom(full)).toEqual({
      [ids.Location]: city,
      [ids["Work mode"]]: hybrid,
      [ids.Salary]: { amount: 120000, period: "year" },
      [ids.Source]: referral,
      [ids["Referred by"]]: dana,
      [ids["Referring organization"]]: acme,
      [ids.Posting]: "https://acme.example.com/jobs/1",
    });
    expect(await custom(bare)).toEqual({});
    expect(await one(`SELECT count(*)::int AS n FROM user_list_options WHERE id IN ($1, $2)`, [hybrid, referral])).toEqual({ n: 2 });
    expect((await one(`SELECT state FROM saved_views WHERE name = 'Mine'`)).state).toEqual({
      ...state,
      filters: [{ field: ids["Work mode"], type: "options", ids: [hybrid] }],
      sort: { field: ids.Salary, direction: "desc" },
      group: ids.Source,
      columns: ["role", ids.Posting],
    });
  });
});

test("the move points the user's own fields that pick Work modes or Source channels at the new lists", async () => {
  await beforeTheMove(async (one, client, migrate) => {
    const field = async (entityType: string, label: string, list: string) =>
      (
        await one(`INSERT INTO custom_field_definitions (entity_type, label, position, kind, settings) VALUES ($1, $2, 0, 'list', $3) RETURNING id`, [
          entityType,
          label,
          JSON.stringify({ list, several: true }),
        ])
      ).id;
    const prefers = await field("contacts", "Prefers", "work-modes");
    const foundVia = await field("organizations", "Found via", "source-channels");
    const where = await field("contacts", "Where", "locations");

    await migrate();

    const lists = Object.fromEntries((await client.query(`SELECT title, id FROM user_lists`)).rows.map((row) => [row.title, row.id]));
    const read = (id: string) => one(`SELECT settings, user_list_id FROM custom_field_definitions WHERE id = $1`, [id]);
    expect(await read(prefers)).toEqual({ settings: { list: lists["Work modes"], several: true }, user_list_id: lists["Work modes"] });
    expect(await read(foundVia)).toEqual({ settings: { list: lists["Source channels"], several: true }, user_list_id: lists["Source channels"] });
    expect(await read(where)).toEqual({ settings: { list: "locations", several: true }, user_list_id: null });
  });
});

test("the move stops with a message naming what to rename when a name it needs is taken", async () => {
  await beforeTheMove(async (one, _client, migrate) => {
    await one(`INSERT INTO custom_field_definitions (entity_type, label, position, kind) VALUES ('applications', 'salary', 0, 'text')`);
    await expect(migrate()).rejects.toMatchObject({ cause: { message: expect.stringMatching(/Applications field "salary"/) } });
  });
  await beforeTheMove(async (one, _client, migrate) => {
    await one(`INSERT INTO user_lists (title) VALUES ('WORK MODES')`);
    await expect(migrate()).rejects.toMatchObject({ cause: { message: expect.stringMatching(/list "WORK MODES"/) } });
  });
});
