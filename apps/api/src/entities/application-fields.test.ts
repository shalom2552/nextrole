import { type CustomFieldDefinition, copy, type Option } from "@nextrole/shared";
import { afterAll, beforeAll, expect, test } from "vitest";
import { buildApp } from "../app.js";
import { createDatabase } from "../db/database.js";
import { type MigratedRun, migratedBefore } from "../db/test-database.js";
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

test("an Application holds its Salary, Source and Referred by in the preinstalled fields", async () => {
  const byLabel = new Map((await fields()).map((field) => [field.label, field]));
  const id = (label: string) => byLabel.get(label)?.id as string;
  const source = byLabel.get("Source");
  const referral = (await request<Option[]>("GET", `/api/option-lists/${source?.kind === "list" ? source.list : ""}`))[0]?.id;
  const acme = (await request<{ data: { id: string } }>("POST", "/api/entities/organizations", { name: "Acme" })).data.id;
  const dana = (await request<{ data: { id: string } }>("POST", "/api/entities/contacts", { name: "Dana" })).data.id;
  const values = { [id("Salary")]: { amount: 9500, period: "month" }, [id("Source")]: referral, [id(copy.starter.fields.referrer)]: dana };

  const { data } = await request<{ data: { values: Record<string, unknown> } }>("POST", "/api/entities/applications", { organization: acme, ...values });

  expect(data.values).toMatchObject(values);
});

// The migration that made them moves what the old columns held, so it runs on a database that has them.
const beforeTheMove = (run: MigratedRun) => migratedBefore("0044", run);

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
      [ids[copy.starter.fields.workMode]]: hybrid,
      [ids.Salary]: { amount: 120000, period: "year" },
      [ids.Source]: referral,
      [ids[copy.starter.fields.referrer]]: dana,
      [ids.Posting]: "https://acme.example.com/jobs/1",
    });
    expect(await custom(bare)).toEqual({});
    expect(await one(`SELECT count(*)::int AS n FROM user_list_options WHERE id IN ($1, $2)`, [hybrid, referral])).toEqual({ n: 2 });
    expect((await one(`SELECT state FROM saved_views WHERE name = 'Mine'`)).state).toEqual({
      ...state,
      filters: [{ field: ids[copy.starter.fields.workMode], type: "options", ids: [hybrid] }],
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
    expect(await read(prefers)).toEqual({ settings: { list: lists[copy.starter.lists.workModes.title], several: true }, user_list_id: lists[copy.starter.lists.workModes.title] });
    expect(await read(foundVia)).toEqual({ settings: { list: lists[copy.starter.lists.sourceChannels.title], several: true }, user_list_id: lists[copy.starter.lists.sourceChannels.title] });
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

test("Referring organization leaves the Application fields with its values and its install record; one the user renamed stays", async () => {
  await migratedBefore("0052", async (one, client, migrate) => {
    const referring = (await one(`SELECT id FROM custom_field_definitions WHERE entity_type = 'applications' AND label = 'Referring organization'`)).id;
    const kept = (
      await one(`INSERT INTO custom_field_definitions (entity_type, label, position, kind, settings) VALUES ('applications', 'Agency', 99, 'relation', $1) RETURNING id`, [
        JSON.stringify({ target: "organizations", several: false }),
      ])
    ).id;
    const acme = (await one(`INSERT INTO organizations (name) VALUES ('Acme') RETURNING id`)).id;
    const stage = (await one(`SELECT id FROM stages ORDER BY position LIMIT 1`)).id;
    const application = (
      await one(`INSERT INTO applications (organization_id, stage_id, custom) VALUES ($1, $2, $3) RETURNING id`, [acme, stage, JSON.stringify({ [referring]: acme, [kept]: acme })])
    ).id;

    await migrate();

    const labels = (await client.query(`SELECT label FROM custom_field_definitions WHERE entity_type = 'applications'`)).rows.map((row) => row.label);
    expect(labels).not.toContain("Referring organization");
    expect(labels).toContain("Agency");
    expect((await one(`SELECT custom FROM applications WHERE id = $1`, [application])).custom).toEqual({ [kept]: acme });
    const installed = (await client.query(`SELECT key FROM installed_starter_fields WHERE entity_type = 'applications'`)).rows.map((row) => row.key);
    expect(installed).not.toContain("referringOrganization");
  });
});

test("the Role move makes each distinct Role text an option of Roles, cut to an option name's length, and points its Applications at it", async () => {
  await migratedBefore("0049", async (one, client, migrate) => {
    const acme = (await one(`INSERT INTO organizations (name) VALUES ('Acme') RETURNING id`)).id;
    const stage = (await one(`SELECT id FROM stages ORDER BY position LIMIT 1`)).id;
    const application = async (role: string | null) =>
      (await one(`INSERT INTO applications (organization_id, stage_id, role) VALUES ($1, $2, $3) RETURNING id`, [acme, stage, role])).id;
    const backend = await application("Backend Engineer");
    const spaced = await application("  backend engineer ");
    const known = await application("engineer");
    const analyst = await application("Analyst");
    const blank = await application("   ");
    const none = await application(null);
    const long = `Design engineer ${"x".repeat(80)}`;
    const [cut, sameCut] = [await application(long), await application(`${long} II`)];
    const listed = (await client.query(`SELECT name FROM roles ORDER BY position`)).rows.map((row) => row.name);

    await migrate();

    const roleOf = async (id: string) => (await one(`SELECT r.name FROM applications a LEFT JOIN roles r ON r.id = a.role_id WHERE a.id = $1`, [id])).name;
    expect((await roleOf(backend)).toLowerCase()).toBe("backend engineer");
    expect(await roleOf(spaced)).toBe(await roleOf(backend));
    expect(await roleOf(known)).toBe("Engineer");
    expect(await roleOf(analyst)).toBe("Analyst");
    expect(await roleOf(blank)).toBeNull();
    expect(await roleOf(none)).toBeNull();
    expect(await roleOf(cut)).toBe(`${long.slice(0, 79)}…`);
    expect(await roleOf(sameCut)).toBe(await roleOf(cut));
    const roles = (await client.query(`SELECT name, color_id FROM roles ORDER BY position`)).rows;
    expect(roles.map((row) => row.name.toLowerCase())).toEqual([...listed.map((name) => name.toLowerCase()), "analyst", "backend engineer", `${long.slice(0, 79)}…`.toLowerCase()]);
    expect(roles.every((row) => row.color_id !== null)).toBe(true);
  });
});

test("a Role text cut to the name of a Role the list has already takes that Role", async () => {
  await migratedBefore("0049", async (one, client, migrate) => {
    const acme = (await one(`INSERT INTO organizations (name) VALUES ('Acme') RETURNING id`)).id;
    const stage = (await one(`SELECT id FROM stages ORDER BY position LIMIT 1`)).id;
    const long = `Design engineer ${"x".repeat(80)}`;
    const cut = `${long.slice(0, 79)}…`;
    const listed = (await one(`INSERT INTO roles (name, position, color_id) SELECT $1, 99, id FROM palette LIMIT 1 RETURNING id`, [cut.toUpperCase()])).id;
    const application = (await one(`INSERT INTO applications (organization_id, stage_id, role) VALUES ($1, $2, $3) RETURNING id`, [acme, stage, long])).id;

    await migrate();

    expect((await one(`SELECT role_id FROM applications WHERE id = $1`, [application])).role_id).toBe(listed);
    expect((await client.query(`SELECT id FROM roles WHERE lower(name) = lower($1)`, [cut])).rows).toEqual([{ id: listed }]);
  });
});

test("undoing a change made before the Role move puts the Application back with its Role", async () => {
  await migratedBefore("0049", async (one, client, migrate, config) => {
    const acme = (await one(`INSERT INTO organizations (name) VALUES ('Acme') RETURNING id`)).id;
    const [first, second] = (await client.query(`SELECT id FROM stages ORDER BY position LIMIT 2`)).rows.map((row) => row.id);
    const application = async (role: string) =>
      (await one(`INSERT INTO applications (organization_id, stage_id, role) VALUES ($1, $2, $3) RETURNING id`, [acme, first, role])).id;
    const stateOf = async (id: string) => (await one(`SELECT to_jsonb(a) AS row FROM applications a WHERE id = $1`, [id]))?.row ?? null;
    // As the journal's trigger records a write, which the migrations before the move have no trigger for.
    const recorded = async (id: string, write: string, createdAt = new Date()) => {
      const before = await stateOf(id);
      await client.query(write, [id]);
      const change = (await one(`INSERT INTO changes (label, created_at) VALUES ('Before the move', $1) RETURNING id`, [createdAt])).id;
      await client.query(`INSERT INTO change_rows (change_id, table_name, row_id, before, after) VALUES ($1, 'applications', $2, $3, $4)`, [change, id, before, await stateOf(id)]);
      return change;
    };
    const long = `Design engineer ${"x".repeat(80)}`;
    const moved = await application(long);
    const stageMove = await recorded(moved, `UPDATE applications SET stage_id = '${second}' WHERE id = $1`);
    const deleted = await application("Embedded development");
    const deletion = await recorded(deleted, `DELETE FROM applications WHERE id = $1`);
    const cleared = await application("  AI integration ");
    const clearing = await recorded(cleared, `UPDATE applications SET role = NULL WHERE id = $1`);
    const old = await application("Long gone");
    await recorded(old, `DELETE FROM applications WHERE id = $1`, new Date(Date.now() - 25 * 60 * 60 * 1000));

    await migrate();

    const database = createDatabase(config);
    const app = buildApp(database);
    try {
      const undo = (change: string) => app.inject({ method: "POST", url: `/api/changes/${change}/undo`, payload: {} });
      const roleOf = async (id: string) => (await one(`SELECT r.name FROM applications a LEFT JOIN roles r ON r.id = a.role_id WHERE a.id = $1`, [id]))?.name;
      for (const change of [stageMove, deletion, clearing]) expect((await undo(change)).statusCode).toBe(200);

      expect(await one(`SELECT stage_id FROM applications WHERE id = $1`, [moved])).toEqual({ stage_id: first });
      expect(await roleOf(moved)).toBe(`${long.slice(0, 79)}…`);
      expect(await roleOf(deleted)).toBe("Embedded development");
      expect(await roleOf(cleared)).toBe("AI integration");
      expect((await client.query(`SELECT 1 FROM roles WHERE name = 'Long gone'`)).rows).toEqual([]);
      expect((await client.query(`SELECT 1 FROM change_rows WHERE before ? 'role' OR after ? 'role'`)).rows).toEqual([]);
    } finally {
      await app.close();
      await database.close();
    }
  });
});
