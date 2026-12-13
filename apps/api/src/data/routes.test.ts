import { mkdir, mkdtemp, rm, utimes, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  archiveCountsPath,
  blockValues,
  copy,
  type DataSummary,
  dataPath,
  defaultDashboard,
  deleteRecordsPath,
  type EntityRecord,
  entityTypes,
  type ExportFile,
  exportApp,
  exportFormat,
  exportPath,
  importLimitBytes,
  importPath,
  occurrencePath,
  resetPath,
  type SavedView,
  type ViewCut,
  starterFields,
} from "@nextrole/shared";
import { afterEach, expect, test, vi } from "vitest";
import { notificationStates } from "../db/schema.js";
import { withoutJournal } from "../journal/journal.js";
import { createTestApp, optionNamed, type TestApp } from "../test-app.js";

const apps: TestApp[] = [];

afterEach(async () => {
  vi.unstubAllEnvs();
  await Promise.all(apps.splice(0).map((app) => app.close()));
});

async function freshApp(): Promise<TestApp> {
  const app = await createTestApp();
  apps.push(app);
  return app;
}

async function answer<T>(app: TestApp, method: "GET" | "POST" | "PATCH", url: string, payload?: object): Promise<T> {
  const response = await app.app.inject({ method, url, payload });
  expect(response.statusCode, response.body).toBe(200);
  return response.json();
}

const create = async (app: TestApp, slug: string, values: object) => (await answer<{ data: EntityRecord }>(app, "POST", `/api/entities/${slug}`, values)).data;

async function seeded(): Promise<TestApp> {
  const app = await freshApp();
  const acme = await create(app, "organizations", { name: "Acme" });
  const old = await create(app, "organizations", { name: "Old Co" });
  await answer(app, "POST", `/api/entities/organizations/${old.id}/archive`, {});
  await answer(app, "POST", "/api/custom-fields", { entityType: "contacts", label: "Nickname", kind: "text" });
  const fields = await answer<{ id: string; label: string }[]>(app, "GET", "/api/custom-fields?entityType=contacts");
  const nickname = fields.find((field) => field.label === "Nickname");
  const dana = await create(app, "contacts", { name: "Dana Levi", ...(nickname && { [nickname.id]: "Dee" }) });
  await answer(app, "POST", "/api/links/contact-organizations", { contactId: dana.id, organizationId: acme.id, roleId: await optionNamed(app, "roles", "Recruiter") });
  await create(app, "applications", { organization: acme.id });
  await create(app, "notes", { title: "Call Dana" });
  await create(app, "tasks", { title: "Thank Dana", day: { at: "2026-12-08T15:00:00.000Z", timed: true }, state: "done", links: [{ type: "contacts", id: dana.id }] });
  await create(app, "blocks", {
    name: "Outreach",
    ...blockValues({ start: "2026-12-08T09:00:00.000Z", end: "2026-12-08T10:00:00.000Z" }),
    color: await optionNamed(app, "palette", copy.starter.options.palette.teal),
    links: [{ type: "contacts", id: dana.id }],
    notes: { type: "doc", content: [{ type: "paragraph", content: [{ type: "mention", attrs: { type: "contacts", id: dana.id, label: "Dana Levi" } }] }] },
  });
  await answer(app, "PATCH", "/api/settings", { quietDays: 9 });
  await answer(app, "PATCH", "/api/profile", { fullName: "Sam Okafor" });
  await answer(app, "POST", "/api/views", { entityType: "contacts", name: "Recruiters", state: {} });
  return app;
}

const exported = (app: TestApp) => answer<ExportFile>(app, "GET", exportPath);

const importInto = (app: TestApp, file: unknown) => app.app.inject({ method: "POST", url: importPath, payload: file as object });

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const madeKeys = new Set(["id", "created_at", "updated_at"]);

function shapeOf(value: unknown): unknown {
  if (typeof value === "string") return uuid.test(value) ? "uuid" : value;
  if (Array.isArray(value)) return value.map(shapeOf);
  if (typeof value === "object" && value !== null) {
    return Object.fromEntries(
      Object.entries(value)
        .filter(([key]) => !madeKeys.has(key))
        .map(([key, inner]) => [key, shapeOf(inner)]),
    );
  }
  return value;
}

const shapes = (file: ExportFile) => Object.fromEntries(Object.entries(file.tables).map(([name, rows]) => [name, rows.map((row) => JSON.stringify(shapeOf(row))).toSorted()]));

async function pagesAnswer(app: TestApp) {
  const today = "2026-12-04";
  const views = (await Promise.all(entityTypes.map((type) => answer<SavedView[]>(app, "GET", `/api/views?entityType=${type.slug}`)))).flat();
  const reads = [
    ...entityTypes.map((type) => `/api/entities/${type.slug}`),
    "/api/settings",
    "/api/profile",
    "/api/dashboard",
    "/api/custom-fields?entityType=contacts",
    "/api/option-lists",
    "/api/notifications?timeZone=UTC",
    "/api/search?q=a",
    archiveCountsPath,
    dataPath,
    exportPath,
    ...views.map((view) => `/api/views/${view.id}/cut?${new URLSearchParams({ show: "5", today, timeZone: "UTC" })}`),
  ];
  for (const url of reads) {
    const response = await app.app.inject({ method: "GET", url });
    expect(response.statusCode, `${url}: ${response.body}`).toBe(200);
  }
  const undo = await app.app.inject({ method: "POST", url: "/api/changes/undo-latest", payload: {} });
  expect(undo.json().nothing).toBe(copy.changes.undo.nothingToUndoError);
}

test("an export imported into another install gives the same tables and records, over colliding starter options", async () => {
  const source = await seeded();
  const file = await exported(source);
  const target = await seeded();

  const response = await importInto(target, file);

  expect(response.statusCode, response.body).toBe(200);
  expect(response.json()).toEqual({ data: null, change: null });
  const again = await exported(target);
  expect(again.tables).toEqual(file.tables);
  expect(again.records).toEqual(file.records);
  await pagesAnswer(target);
});

test("an import gives a column the file's rows do not carry its database default", async () => {
  const app = await seeded();
  const file = await exported(app);
  const older = file.tables.organizations?.map(({ custom: _, ...row }) => row);

  const response = await importInto(app, { ...file, tables: { ...file.tables, organizations: older } });

  expect(response.statusCode, response.body).toBe(200);
  expect((await exported(app)).tables.organizations).toEqual(file.tables.organizations?.map((row) => ({ ...row, custom: {} })));
});

test("an import of an export from before the Dashboard was one layout gives the default Dashboard", async () => {
  const app = await seeded();
  const fresh = await answer<unknown>(app, "GET", "/api/dashboard");
  const file = await exported(app);
  const older = [{ id: crypto.randomUUID(), preset: "balanced", widgets: [] }];

  const response = await importInto(app, { ...file, tables: { ...file.tables, dashboard: older } });

  expect(response.statusCode, response.body).toBe(200);
  expect(await answer(app, "GET", "/api/dashboard")).toEqual(fresh);
});

test("an import of an export from before Links gives each Task and Block its Application and Contact as Links, and a Tasks view shows Links where it showed them", async () => {
  const app = await seeded();
  await answer(app, "POST", "/api/views", { entityType: "tasks", name: "By Contact", state: {} });
  const series = await create(app, "blocks", {
    name: "Daily",
    ...blockValues({ start: "2026-12-07T09:00:00.000Z", end: "2026-12-07T10:00:00.000Z" }, { at: "2026-12-07T09:00:00.000Z", timed: true, repeat: "daily", days: [], anchor: null }),
  });
  await answer(app, "PATCH", occurrencePath("blocks", series.id, "2026-12-08"), { scope: "day", values: { name: "Daily, moved" }, timeZone: "UTC" });
  const file = await exported(app);
  const { record_links: _, ...tables } = file.tables;
  const contact = file.tables.contacts?.[0]?.id;
  const application = file.tables.applications?.[0]?.id;
  const withOld = (row: Record<string, unknown>) => ({ ...row, application_id: application, contact_id: contact });
  const olderViews = tables.saved_views?.map((row) =>
    row.name === "By Contact"
      ? {
          ...row,
          state: { columns: ["title", "contact", "application"], filters: [{ field: "contact", type: "options", ids: [contact] }], sort: { field: "application", direction: "asc" }, group: "contact" },
        }
      : row,
  );
  const older = { ...tables, tasks: tables.tasks?.map(withOld), blocks: tables.blocks?.map(withOld), saved_views: olderViews };

  const response = await importInto(app, { ...file, tables: older });

  expect(response.statusCode, response.body).toBe(200);
  await pagesAnswer(app);
  const both = [
    { type: "applications", id: application },
    { type: "contacts", id: contact },
  ];
  const [task] = await answer<EntityRecord[]>(app, "GET", "/api/entities/tasks");
  expect(task?.values.links).toEqual(both);
  const blocks = (await exported(app)).tables.record_links?.filter((row) => row.holder_type === "blocks") ?? [];
  const day = tables.blocks?.find((row) => row.series_id === series.id)?.id;
  expect(blocks.map((row) => row.holder_id).toSorted()).toEqual(
    [series.id, series.id, tables.blocks?.find((row) => row.name === "Outreach")?.id, tables.blocks?.find((row) => row.name === "Outreach")?.id].toSorted(),
  );
  expect(blocks.some((row) => row.holder_id === day)).toBe(false);
  const views = await answer<SavedView[]>(app, "GET", "/api/views?entityType=tasks");
  expect(views.find((view) => view.name === "By Contact")?.state).toMatchObject({
    columns: ["title", "links"],
    filters: [{ field: "links", type: "options", ids: [contact] }],
    sort: { field: "day", direction: "asc" },
    group: null,
  });
});

test("an import of an export naming things since removed loads, and the pages drop what no longer exists", async () => {
  const app = await seeded();
  await answer(app, "POST", "/api/views", { entityType: "applications", name: "Old Waiting", state: {} });
  const file = await exported(app);
  const settingsRows = file.tables.settings?.map((row) => ({ ...row, notify_reply: false }));
  const waitingOnMe = { id: crypto.randomUUID(), kind: "waitingOnMe", options: { show: 5 }, width: 1, home: "main", stack: 0 };
  const layout = { ...defaultDashboard, widgets: [...defaultDashboard.widgets, waitingOnMe] };

  const waitingState = {
    filters: [{ field: "waiting", type: "fixed", values: ["waitingOnMe"] }],
    sort: { field: "waiting", direction: "desc" },
    group: "waiting",
    columns: ["email", "waiting"],
    hiddenColumns: ["waitingOnMe"],
  };
  const applicationsState = {
    filters: [{ field: "waiting", type: "fixed", values: ["waitingOnMe", "quiet", "waitingOnThem"] }],
    sort: { field: "waiting", direction: "asc" },
    group: "waiting",
    hiddenColumns: ["waitingOnThem", "notStarted", "quiet"],
    cardFields: ["waiting", "goneField", "applied"],
  };
  const stateOf = (name: unknown) => (name === "Recruiters" ? waitingState : name === "Old Waiting" ? applicationsState : null);
  const views = file.tables.saved_views?.map((row) => ({ ...row, state: stateOf(row.name) ?? row.state }));

  const response = await importInto(app, { ...file, tables: { ...file.tables, settings: settingsRows, dashboard: [{ id: crypto.randomUUID(), layout }], saved_views: views } });

  expect(response.statusCode, response.body).toBe(200);
  await pagesAnswer(app);
  const contactViews = await answer<SavedView[]>(app, "GET", "/api/views?entityType=contacts");
  const recruiters = contactViews.find((view) => view.name === "Recruiters");
  const cut = await answer<ViewCut>(app, "GET", `/api/views/${recruiters?.id}/cut?${new URLSearchParams({ show: "5", today: "2026-12-04", timeZone: "UTC" })}`);
  expect(cut.state).toMatchObject({ filters: [], sort: { field: "relevance" }, group: null, columns: ["email"], hiddenColumns: [] });
  expect(cut.matched).toBe(1);
  const applicationViews = await answer<SavedView[]>(app, "GET", "/api/views?entityType=applications");
  const oldWaiting = applicationViews.find((view) => view.name === "Old Waiting");
  const board = await answer<ViewCut>(app, "GET", `/api/views/${oldWaiting?.id}/cut?${new URLSearchParams({ show: "5", today: "2026-12-04", timeZone: "UTC" })}`);
  expect(board.state).toMatchObject({
    filters: [{ field: "waiting", type: "fixed", values: ["quiet"] }],
    sort: { field: "waiting", direction: "asc" },
    group: "waiting",
    hiddenColumns: ["quiet"],
    cardFields: ["applied", "waiting"],
  });
  expect(await answer(app, "GET", "/api/settings")).not.toHaveProperty("notifyReply");
  expect(await answer(app, "GET", "/api/dashboard")).toEqual(layout);
});

test("the export names the file and holds readable records with text values, archived ones too", async () => {
  const app = await seeded();

  const response = await app.app.inject({ method: "GET", url: exportPath });

  expect(response.headers["content-disposition"]).toMatch(/^attachment; filename="nextrole-export-\d{4}-\d{2}-\d{2}\.json"$/);
  const file: ExportFile = response.json();
  expect(file).toMatchObject({ app: exportApp, format: exportFormat });
  expect(file.records.organizations?.map((record) => record.Name).toSorted()).toEqual(["Acme", "Old Co"]);
  expect(file.records.contacts).toEqual([expect.objectContaining({ Name: "Dana Levi", Nickname: "Dee" })]);
  expect(file.records.applications).toEqual([expect.objectContaining({ Organization: "Acme" })]);
  expect(file.records["contact-organizations"]).toEqual([{ Contact: "Dana Levi", Organization: "Acme", Role: "Recruiter" }]);
  expect(file.records.blocks).toEqual([expect.objectContaining({ Name: "Outreach", Color: copy.starter.options.palette.teal, Links: "Dana Levi", Notes: expect.stringContaining("Dana Levi") })]);
  expect(file.tables.blocks).toHaveLength(1);
  expect(Object.keys(file.tables)).toContain("installed_starter_fields");
  expect(Object.keys(file.tables)).not.toContain("changes");
});

test("a refused import names the table and leaves the data as it was", async () => {
  const app = await seeded();
  const before = await exported(app);
  const [application] = before.tables.applications ?? [];
  const file = { ...before, tables: { ...before.tables, applications: [{ ...application, organization_id: crypto.randomUUID() }] } };

  const response = await importInto(app, file);

  expect(response.statusCode).toBe(400);
  expect(response.json().message).toBe(copy.server.data.foreignKeyError("applications"));
  expect((await exported(app)).tables).toEqual(before.tables);
});

test("an import refuses a file that is not an export of this app, with one message per problem", async () => {
  const app = await freshApp();
  const { tables } = await exported(app);
  const valid = { app: exportApp, format: exportFormat, exportedAt: new Date().toISOString(), records: {}, tables };
  const [palette] = tables.palette ?? [];
  const withRow = (name: string, row: object) => ({ ...valid, tables: { ...tables, [name]: [row] } });
  const cases: [unknown, string][] = [
    [{ app: "other", format: exportFormat, tables }, copy.server.data.notExportError],
    [{ app: exportApp, format: exportFormat + 1, tables }, copy.server.data.formatError],
    [{ app: exportApp, format: exportFormat, tables: [] }, copy.server.data.notExportError],
    [{ ...valid, tables: { widgets: [] } }, copy.server.data.tableError("widgets")],
    [{ ...valid, tables: { changes: [] } }, copy.server.data.tableError("changes")],
    [{ ...valid, tables: { palette: {} } }, copy.server.data.rowsError("palette")],
    [withRow("palette", { ...palette, id: "7" }), copy.server.data.rowIdError("palette")],
    [withRow("palette", { ...palette, name: null }), copy.server.data.notNullError("palette")],
    [withRow("palette", { ...palette, hex: "red" }), copy.server.data.checkError("palette")],
    [withRow("palette", { ...palette, position: "first" }), copy.server.data.valueError("palette")],
    [{ ...valid, tables: { ...tables, palette: [palette, { ...palette, id: crypto.randomUUID() }] } }, copy.server.data.uniqueError("palette")],
  ];
  for (const [file, message] of cases) {
    const response = await importInto(app, file);
    expect(response.statusCode, JSON.stringify(file).slice(0, 200)).toBe(400);
    expect(response.json().message).toBe(message);
  }

  const notJson = await app.app.inject({ method: "POST", url: importPath, headers: { "content-type": "application/json" }, payload: "not json" });
  expect(notJson.json().message).toBe(copy.server.data.notJsonError);
  const tooLarge = await app.app.inject({
    method: "POST",
    url: importPath,
    headers: { "content-type": "application/json" },
    payload: Buffer.alloc(importLimitBytes + 1, " "),
  });
  expect(tooLarge.json().message).toBe(copy.server.data.tooLargeError);
});

test("reset everything ends in what a fresh install has", async () => {
  const app = await seeded();
  const fresh = await exported(await freshApp());

  await withoutJournal(app.database.db, (tx) => tx.insert(notificationStates).values({ key: "digest:2026-12-04", kind: "digest", cause: "x", readAt: new Date() }));

  expect((await app.app.inject({ method: "POST", url: resetPath, payload: {} })).json()).toEqual({ data: null, change: null });

  expect(shapes(await exported(app))).toEqual(shapes(fresh));
  expect(await app.database.db.select().from(notificationStates)).toEqual([]);
  await pagesAnswer(app);
});

test("delete all records keeps lists, fields, views, settings, profile and starter marks", async () => {
  const app = await seeded();
  const before = await exported(app);

  await answer(app, "POST", deleteRecordsPath, {});

  const after = await exported(app);
  const recordTables = new Set([
    "organizations",
    "contacts",
    "applications",
    "interactions",
    "notes",
    "blocks",
    "tasks",
    "mentions",
    "record_links",
    "application_stage_history",
    "contact_organization_links",
    "contact_application_links",
    "interactions_contacts_links",
    "interactions_applications_links",
    "interactions_organizations_links",
  ]);
  for (const [name, rows] of Object.entries(after.tables)) expect(rows, name).toEqual(recordTables.has(name) ? [] : before.tables[name]);
  await pagesAnswer(app);
});

test("data counts every record, archived too, and the database size, with no backup outside compose", async () => {
  const app = await seeded();

  const summary = await answer<DataSummary>(app, "GET", dataPath);

  expect(summary.counts).toEqual(entityTypes.map((type) => ({ type: type.slug, count: { organizations: 2, contacts: 1, applications: 1, notes: 1, blocks: 1, tasks: 1 }[type.slug as string] ?? 0 })));
  expect(summary.databaseBytes).toBeGreaterThan(0);
  expect(summary.backup).toEqual({ at: null, location: null });
});

test("data reads the last backup's time from the mounted backup folder", async () => {
  const app = await freshApp();
  const folder = await mkdtemp(join(tmpdir(), "backups-"));
  try {
    await mkdir(join(folder, "last"));
    const file = join(folder, "last", `${process.env.PGDATABASE}-latest.sql.gz`);
    await writeFile(file, "");
    const at = new Date("2026-12-04T02:00:00.000Z");
    await utimes(file, at, at);
    vi.stubEnv("BACKUP_FOLDER", folder);
    vi.stubEnv("BACKUP_LOCATION", "./backups");

    const { backup } = await answer<DataSummary>(app, "GET", dataPath);

    expect(backup).toEqual({ at: at.toISOString(), location: "./backups" });
  } finally {
    await rm(folder, { recursive: true });
  }
});

test("an import adds a starter field the file never had and keeps out one the file deleted", async () => {
  const app = await freshApp();
  const { tables, ...file } = await exported(app);
  const label = (key: string) => starterFields.organizations.find((field) => field.key === key)?.label;
  const dropped = new Set([label("website"), label("linkedin")]);
  const isOrganizations = (row: Record<string, unknown>) => row.entity_type === "organizations";

  await importInto(app, {
    ...file,
    tables: {
      ...tables,
      custom_field_definitions: tables.custom_field_definitions?.filter((row) => !(isOrganizations(row) && dropped.has(row.label as string))),
      installed_starter_fields: tables.installed_starter_fields?.filter((row) => !(isOrganizations(row) && row.key === "website")),
    },
  });

  const labels = (await answer<{ label: string }[]>(app, "GET", "/api/custom-fields?entityType=organizations")).map((field) => field.label);
  expect(labels).toContain(label("website"));
  expect(labels).not.toContain(label("linkedin"));
  expect((await exported(app)).tables.installed_starter_fields).toHaveLength(tables.installed_starter_fields?.length ?? 0);
});
