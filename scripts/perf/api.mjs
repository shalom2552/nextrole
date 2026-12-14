import { readFileSync, writeFileSync } from "node:fs";
import { appParts, buildApp } from "../../apps/api/src/app.ts";
import { createDatabase } from "../../apps/api/src/db/database.ts";
import {
  datedQuery,
  daysAfter,
  goalWeekQuery,
  occurrencePath,
  openTasksQuery,
  remindersQuery,
  routineBlockPath,
  routineDeletePath,
  routinePath,
  routineQuery,
  settingDefaults,
  todayQuery,
} from "../../packages/shared/src/index.ts";
import { config, measuredName, reset, sizeArg, withClient } from "./db.mjs";
import { waitForApi } from "./wait.mjs";

const size = sizeArg(process.argv[2]);
const out = process.argv[3];
const base = "http://nextrole-perf-api:3000";
const counter = "http://nextrole-perf-api:3999";
const runs = 5;
const bulkSize = 500;
const requestLimit = Number(process.env.PERF_READY_MS || 180000);

async function registeredRoutes() {
  const app = buildApp(createDatabase(config(measuredName(size))), { logger: false }, appParts);
  const routes = new Set(["GET /api/health"]);
  app.addHook("onRoute", (route) => {
    for (const method of [route.method].flat()) if (method !== "HEAD") routes.add(`${method} ${route.url}`);
  });
  await app.ready();
  await app.close();
  return routes;
}

const apiFree = () => waitForApi(base, (text) => console.log(`  ${text}`));

async function request(method, path, body) {
  await fetch(`${counter}/reset`);
  const started = performance.now();
  let response;
  let buffer;
  try {
    response = await fetch(`${base}${path}`, {
      method,
      headers: body === undefined ? {} : { "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(requestLimit),
    });
    buffer = await response.arrayBuffer();
  } catch (error) {
    const ms = performance.now() - started;
    await apiFree();
    return { status: 0, ms, bytes: 0, statements: null, top: [], json: { error: error.cause?.message ?? error.message } };
  }
  const ms = performance.now() - started;
  const { statements, top } = await (await fetch(counter)).json();
  const text = new TextDecoder().decode(buffer);
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {}
  return { status: response.status, ms, bytes: buffer.byteLength, statements, top, json };
}

async function ok(method, path, body) {
  const result = await request(method, path, body);
  if (result.status >= 300) throw new Error(`${method} ${path} -> ${result.status} ${JSON.stringify(result.json)}`);
  return result.json;
}

const median = (values) => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
};

const results = [];
const covered = new Set();
async function measure(route, label, run, { warm = route.startsWith("GET"), before, after } = {}) {
  covered.add(route);
  const samples = [];
  let failed = null;
  const refused = (sample) => `${sample.status} ${JSON.stringify(sample.json).slice(0, 200)}`;
  try {
    if (warm) {
      const sample = await run(-1);
      if (sample.status >= 300 || sample.status === 0) failed = { failed: `warm-up ${refused(sample)}`, failedAfterMs: Math.round(sample.ms) };
    }
    for (let i = 0; i < runs && !failed; i++) {
      for (let waited = 0; Number(readFileSync("/proc/loadavg", "utf8").split(" ")[0]) >= Number(process.env.PERF_MAX_LOAD || 3) && waited < 60; waited++)
        await new Promise((r) => setTimeout(r, 5000));
      if (before) await before(i);
      const sample = await run(i);
      if (sample.status >= 300 || sample.status === 0) {
        failed = { failed: refused(sample), failedAfterMs: Math.round(sample.ms) };
        break;
      }
      samples.push(sample);
      if (after) await after(i, sample);
    }
  } catch (error) {
    failed = { failed: error.message.split("\n")[0].slice(0, 200), failedAfterMs: null };
  }
  const ms = samples.map((s) => s.ms);
  const middle = samples.find((s) => s.ms === median(ms));
  const round = (n) => (n === undefined ? null : Math.round(n * 10) / 10);
  const entry = {
    route,
    case: label,
    ms: round(median(ms)),
    min: samples.length ? round(Math.min(...ms)) : null,
    max: samples.length ? round(Math.max(...ms)) : null,
    bytes: median(samples.map((s) => s.bytes)) ?? null,
    statements: median(samples.map((s) => s.statements)) ?? null,
    top: middle?.top.filter(([, n]) => n > 1) ?? [],
    ...(failed && { n: samples.length, ...failed }),
  };
  results.push(entry);
  console.log(
    failed
      ? `  FAILED after ${failed.failedAfterMs ?? "?"} ms  ${route}  ${label}: ${failed.failed}`
      : `${entry.ms.toFixed(1).padStart(8)} ms ${String(entry.bytes).padStart(9)} B ${String(entry.statements).padStart(5)} sql  ${route}  ${label}`,
  );
  return samples;
}

const get = (path) => () => request("GET", path);

const load = readFileSync("/proc/loadavg", "utf8").trim();
const routes = await registeredRoutes();
await reset(size);
for (let i = 0; i < 20 && (await request("GET", "/api/health")).status !== 200; i++) await new Promise((r) => setTimeout(r, 250));

const picks = await withClient(measuredName(size), async (client) => {
  const one = async (sql) => (await client.query(sql)).rows[0];
  return {
    applications: Number((await one("SELECT count(*) FROM applications")).count),
    bigOrg: (await one("SELECT organization_id AS id, count(*) FROM applications GROUP BY 1 ORDER BY 2 DESC, 1 LIMIT 1")).id,
    longApp: (await one("SELECT application_id AS id FROM application_stage_history GROUP BY 1 ORDER BY count(*) DESC, 1 LIMIT 1")).id,
    mentioned: (await one("SELECT to_id AS id FROM mentions GROUP BY 1 ORDER BY count(*) DESC, 1 LIMIT 1")).id,
    busyContact: (await one("SELECT contact_id AS id FROM contact_application_links GROUP BY 1 ORDER BY count(*) DESC, 1 LIMIT 1")).id,
    timelineContact: (await one("SELECT target_id AS id FROM interactions_contacts_links GROUP BY 1 ORDER BY count(*) DESC, 1 LIMIT 1")).id,
    timelineOrg: (await one("SELECT target_id AS id FROM interactions_organizations_links GROUP BY 1 ORDER BY count(*) DESC, 1 LIMIT 1")).id,
    timelineApp: (await one("SELECT target_id AS id FROM interactions_applications_links GROUP BY 1 ORDER BY count(*) DESC, 1 LIMIT 1")).id,
    mentioningNote: (await one("SELECT from_id AS id FROM mentions WHERE from_type = 'notes' GROUP BY 1 ORDER BY count(*) DESC, 1 LIMIT 1")).id,
    openNote: (await one("SELECT id FROM notes WHERE reminder_at IS NOT NULL AND reminder_repeat = 'never' AND state = 'open' ORDER BY id LIMIT 1")).id,
  };
});
const expected = { s: 300, l: 3000, xl: 50000 }[size];
if (Math.abs(picks.applications - expected) > expected * 0.1) throw new Error(`perf_${size} has ${picks.applications} applications; is the instance started on ${size}?`);

const types = ["organizations", "contacts", "applications", "interactions", "notes", "blocks", "tasks"];
async function listOf(type) {
  const result = await request("GET", `/api/entities/${type}`);
  if (result.status === 200) return result.json;
  console.log(`GET /api/entities/${type} -> ${result.status}; picking ${type} from the database instead`);
  const { rows } = await withClient(measuredName(size), (client) => client.query(`SELECT id${type === "applications" ? ", stage_id" : ""} FROM ${type} ORDER BY id`));
  return rows.map((row) => ({ id: row.id, values: { stage: row.stage_id } }));
}
const lists = Object.fromEntries(await Promise.all(types.map(async (type) => [type, await listOf(type)])));
const stages = await ok("GET", "/api/option-lists/stages");
const stageId = (name) => stages.find((s) => s.name === name).id;
const appFields = await ok("GET", "/api/custom-fields?entityType=applications");
const orgFields = await ok("GET", "/api/custom-fields?entityType=organizations");
const priority = appFields.find((f) => f.label === "Priority");
const priorities = await ok("GET", `/api/option-lists/${priority.list}`);
const contact = lists.contacts[Math.floor(lists.contacts.length / 2)];
const inApplied = lists.applications.filter((a) => a.values.stage === stageId("Applied"));

await measure("GET /api/health", "", get("/api/health"));
await measure("GET /api/settings", "", get("/api/settings"));
for (const type of types) await measure("GET /api/entities/:slug", type, get(`/api/entities/${type}`));
await measure("GET /api/entities/:slug/:id", "organization with most applications", get(`/api/entities/organizations/${picks.bigOrg}`));
await measure("GET /api/entities/:slug/:id", "contact", get(`/api/entities/contacts/${contact.id}`));
await measure("GET /api/entities/:slug/:id", "application", get(`/api/entities/applications/${picks.longApp}`));
await measure("GET /api/entities/:slug/:id", "note with most mentions", get(`/api/entities/notes/${picks.mentioningNote}`));
await measure("GET /api/notes/choices", "picker, no search", get("/api/notes/choices?limit=20"));
await measure("GET /api/notes/choices", "picker, 'offer'", get("/api/notes/choices?search=offer&limit=20"));
await measure("GET /api/notes/choices", "picker, no match (reads every body)", get("/api/notes/choices?search=zzqx&limit=20"));
await measure("GET /api/reminders", "", get(remindersQuery("UTC")));
const today = new Date().toISOString().slice(0, 10);
const datedAround = (before, after) => get(datedQuery({ from: daysAfter(today, -before), to: daysAfter(today, after), timeZone: "UTC" }));
await measure("GET /api/dated", "week", datedAround(3, 3));
await measure("GET /api/dated", "month (42 days)", datedAround(20, 21));
await measure("GET /api/today", "Show 5", get(todayQuery({ show: 5, today, timeZone: "UTC", weekStart: settingDefaults.weekStart })));
await measure("GET /api/today", "Show 20", get(todayQuery({ show: 20, today, timeZone: "UTC", weekStart: settingDefaults.weekStart })));
await measure("GET /api/tasks/open", "", get(openTasksQuery("UTC")));
await measure("GET /api/goals/week", "", get(goalWeekQuery({ day: today, timeZone: "UTC", weekStart: settingDefaults.weekStart })));
const mostTasks = (type) => {
  const counts = new Map();
  for (const task of lists.tasks) for (const link of task.values?.links ?? []) if (link.type === type) counts.set(link.id, (counts.get(link.id) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? lists[type][0].id;
};
await measure("GET /api/entities/applications/:id/tasks", "most Tasks", get(`/api/entities/applications/${mostTasks("applications")}/tasks`));
await measure("GET /api/entities/contacts/:id/tasks", "most Tasks", get(`/api/entities/contacts/${mostTasks("contacts")}/tasks`));
await measure("GET /api/entities/:slug/:id/references", "organization with most applications", get(`/api/entities/organizations/${picks.bigOrg}/references`));
await measure("GET /api/entities/organizations/:id/applications", "organization with most applications", get(`/api/entities/organizations/${picks.bigOrg}/applications`));
await measure("GET /api/entities/:slug/:id/references", "contact", get(`/api/entities/contacts/${picks.busyContact}/references`));
await measure("GET /api/entities/applications/:id/stage-history", "longest history", get(`/api/entities/applications/${picks.longApp}/stage-history`));
await measure("GET /api/entities/contacts/:id/interactions", "most Interactions", get(`/api/entities/contacts/${picks.timelineContact}/interactions`));
await measure("GET /api/entities/organizations/:id/interactions", "most Interactions", get(`/api/entities/organizations/${picks.timelineOrg}/interactions`));
await measure("GET /api/entities/applications/:id/interactions", "most Interactions", get(`/api/entities/applications/${picks.timelineApp}/interactions`));
await measure("GET /api/interactions/recent", "", get("/api/interactions/recent"));
await measure("GET /api/entities/:slug/:id", "contact with most Interactions (Last Contact)", get(`/api/entities/contacts/${picks.timelineContact}`));
await measure("GET /api/links/contact-organizations", "organization with most applications", get(`/api/links/contact-organizations?organization=${picks.bigOrg}`));
await measure("GET /api/links/contact-organizations", "contact", get(`/api/links/contact-organizations?contact=${contact.id}`));
await measure("GET /api/links/contact-applications", "application", get(`/api/links/contact-applications?application=${picks.longApp}`));
await measure("GET /api/links/contact-applications", "busiest contact", get(`/api/links/contact-applications?contact=${picks.busyContact}`));
await measure("GET /api/mentions", "most mentioned record", get(`/api/mentions?to=${picks.mentioned}`));
await measure("GET /api/search", "picker, empty term, organizations", get("/api/search?q=&types=organizations&limit=20&offset=0"));
await measure("GET /api/search", "picker, 'an', all types", get("/api/search?q=an&types=organizations%2Ccontacts%2Capplications&limit=20&offset=0"));
await measure("GET /api/search", "'labs', contacts, page 2", get("/api/search?q=labs&types=organizations%2Ccontacts%2Capplications&limit=20&offset=20"));
const notificationPath = "/api/notifications?timeZone=UTC";
await measure("GET /api/notifications", "", get(notificationPath));
await measure("GET /api/waiting", "", get("/api/waiting"));
const followUpPair = [
  { type: "contacts", id: lists.contacts[0].id },
  { type: "applications", id: lists.applications[0].id },
];
const followUpMany = [
  ...lists.contacts.slice(0, bulkSize / 2).map((c) => ({ type: "contacts", id: c.id })),
  ...lists.applications.slice(0, bulkSize / 2).map((a) => ({ type: "applications", id: a.id })),
];
const followUpOn = (i) => ({ at: new Date(Date.UTC(2030, 0, 2 + i, 9)).toISOString(), timed: true, note: `Perf ${i}` });
const setFollowUps = (records, followUp) => request("PATCH", "/api/follow-ups", { records, followUp });
const undoLatest = () => ok("POST", "/api/changes/undo-latest", {});
await measure("PATCH /api/follow-ups", "set, a Contact and an Application", (i) => setFollowUps(followUpPair, followUpOn(i)), { after: undoLatest });
await measure("PATCH /api/follow-ups", "clear, a Contact and an Application", () => setFollowUps(followUpPair, null), {
  before: (i) => ok("PATCH", "/api/follow-ups", { records: followUpPair, followUp: followUpOn(i) }),
  after: () => undoLatest().then(undoLatest),
});
await measure("PATCH /api/follow-ups", `set, ${followUpMany.length} Contacts and Applications`, (i) => setFollowUps(followUpMany, followUpOn(i)), { after: undoLatest });
await measure("GET /api/entities/applications/stage-counts", "", get("/api/entities/applications/stage-counts"));
let firstNotification;
await measure("POST /api/notifications/state", "mark one read", async (i) => {
  firstNotification ??= (await ok("GET", notificationPath)).notifications[0];
  return request("POST", "/api/notifications/state", { timeZone: "UTC", items: [{ key: firstNotification.key, cause: firstNotification.cause }], read: i % 2 === 0 });
});
await measure("GET /api/views", "applications", get("/api/views?entityType=applications"));
const savedViews = Object.fromEntries(await Promise.all(["applications", "contacts"].map(async (type) => [type, await ok("GET", `/api/views?entityType=${type}`)])));
const cutOf = (type, find, show) => () => request("GET", `/api/views/${savedViews[type].find(find).id}/cut?show=${show}&today=${new Date().toISOString().slice(0, 10)}&timeZone=UTC`);
const named = (name) => (view) => view.name === name;
await measure("GET /api/views/:id/cut", "applications Active, table, Show 20", cutOf("applications", named("Active"), 20));
await measure("GET /api/views/:id/cut", "applications By stage, grouped table, Show 5", cutOf("applications", named("By stage"), 5));
await measure(
  "GET /api/views/:id/cut",
  "Pipeline, board, Show 5",
  cutOf("applications", (view) => view.key === "pipeline", 5),
);
await measure("GET /api/views/:id/cut", "contacts Recruiters, table, Show 5", cutOf("contacts", named("Recruiters"), 5));
await measure("GET /api/custom-fields", "all types", get("/api/custom-fields"));
await measure("GET /api/custom-fields", "applications", get("/api/custom-fields?entityType=applications"));
for (const type of ["applications", "organizations", "contacts", "interactions", "notes"]) await measure("GET /api/custom-fields/filled", type, get(`/api/custom-fields/filled?entityType=${type}`));
await measure("GET /api/option-lists", "user lists", get("/api/option-lists"));
await measure("GET /api/option-lists/:slug", "stages", get("/api/option-lists/stages"));
await measure("GET /api/option-lists/:slug", "roles", get("/api/option-lists/roles"));
await measure("GET /api/option-lists/:slug", "palette", get("/api/option-lists/palette"));
await measure("GET /api/option-lists/:slug/:id/usages", "stage Applied", get(`/api/option-lists/stages/${stageId("Applied")}/usages`));
await measure("GET /api/option-lists/:slug/:id/usages", "priority High", get(`/api/option-lists/${priority.list}/${priorities[0].id}/usages`));

const created = [];
await measure("POST /api/entities/:slug", "contact, name only", async (i) => {
  const result = await request("POST", "/api/entities/contacts", { name: `Perf contact ${i}` });
  if (i >= 0) created.push(result.json?.data?.id);
  return result;
});
const createdApps = [];
await measure("POST /api/entities/:slug", "application (adds first Stage history entry)", async () => {
  const result = await request("POST", "/api/entities/applications", { organization: picks.bigOrg, stage: stageId("Applied") });
  createdApps.push(result.json?.data?.id);
  return result;
});
const madeInteractions = [];
await measure(
  "POST /api/entities/:slug",
  "interaction, one contact",
  async (i) => {
    const result = await request("POST", "/api/entities/interactions", { kind: "call", contacts: [contact.id] });
    if (i >= 0) madeInteractions.push(result.json?.data?.id);
    return result;
  },
  { warm: true },
);
await measure("PATCH /api/entities/:slug/:id", "save an interaction's notes", (i) =>
  request("PATCH", `/api/entities/interactions/${madeInteractions[0]}`, { notes: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: `Perf note ${i}` }] }] } }),
);
await measure("PATCH /api/entities/:slug/:id", "mark a Reminder done", () => request("PATCH", `/api/entities/notes/${picks.openNote}`, { state: "done" }), { after: undoLatest });
await measure("DELETE /api/entities/:slug/:id", "interaction", (i) => request("DELETE", `/api/entities/interactions/${madeInteractions[i]}`, {}));
const orphaned = [];
await measure("DELETE /api/entities/:slug/:id", "contact with orphaned Interactions", (i) => request("DELETE", `/api/entities/contacts/${orphaned[i]}`, {}), {
  before: async (i) => {
    orphaned[i] = (await ok("POST", "/api/entities/contacts", { name: `Perf orphan ${i}` })).data.id;
    for (let n = 0; n < 5; n++) await ok("POST", "/api/entities/interactions", { kind: "message", contacts: [orphaned[i]] });
  },
});
await measure("PATCH /api/entities/:slug/:id", "save a field (contact email)", (i) => request("PATCH", `/api/entities/contacts/${contact.id}`, { email: `perf${i}@example.com` }));
await measure("PATCH /api/entities/:slug/:id", "save notes", (i) =>
  request("PATCH", `/api/entities/contacts/${contact.id}`, { notes: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: `Perf note ${i}` }] }] } }),
);
await measure("PATCH /api/entities/:slug/:id", "change Stage (a different application each run)", (i) =>
  request("PATCH", `/api/entities/applications/${inApplied[i].id}`, { stage: stageId("Interviewing") }),
);
await measure("POST /api/changes/undo-latest", "undo a Stage change", () => request("POST", "/api/changes/undo-latest", {}), {
  before: (i) => ok("PATCH", `/api/entities/applications/${inApplied[i + runs].id}`, { stage: stageId("Interviewing") }),
});
await measure("POST /api/changes/redo-latest", "redo a Stage change", () => request("POST", "/api/changes/redo-latest", {}), {
  before: (i) => ok("PATCH", `/api/entities/applications/${inApplied[i + 2 * runs].id}`, { stage: stageId("Interviewing") }).then(() => ok("POST", "/api/changes/undo-latest", {})),
});
const changeIds = [];
await measure("POST /api/changes/:id/undo", "undo a field save by id", async (i) => request("POST", `/api/changes/${changeIds[i]}/undo`, {}), {
  before: async (i) => {
    changeIds[i] = (await ok("PATCH", `/api/entities/contacts/${contact.id}`, { phone: `+1 415 555 ${2000 + i}` })).change.id;
  },
});
await measure("POST /api/entities/:slug/:id/duplicate", "application", () => request("POST", `/api/entities/applications/${picks.longApp}/duplicate`, {}));
await measure("DELETE /api/entities/:slug/:id", "contact with no links", (i) => request("DELETE", `/api/entities/contacts/${created[i]}`, {}));
await measure("DELETE /api/entities/:slug/:id", "application", (i) => request("DELETE", `/api/entities/applications/${createdApps[i]}`, {}));
await measure("DELETE /api/entities/:slug/:id", "organization with most applications, then undo", () => request("DELETE", `/api/entities/organizations/${picks.bigOrg}`, {}), {
  after: () => ok("POST", "/api/changes/undo-latest", {}),
});
await measure("POST /api/changes/undo-latest", "undo delete of organization with most applications", () => request("POST", "/api/changes/undo-latest", {}), {
  before: () => ok("DELETE", `/api/entities/organizations/${picks.bigOrg}`, {}),
});

const bulkIds = lists.applications.slice(0, bulkSize).map((a) => a.id);
const bulkLabel = `${bulkIds.length} applications`;
await measure("POST /api/entities/:slug/references", bulkLabel, () => request("POST", "/api/entities/applications/references", { ids: bulkIds }));
await measure("POST /api/entities/:slug/references", `${Math.min(bulkSize, lists.contacts.length)} contacts`, () =>
  request("POST", "/api/entities/contacts/references", { ids: lists.contacts.slice(0, bulkSize).map((c) => c.id) }),
);
await measure(
  "PATCH /api/entities/:slug",
  `bulk set Stage, ${bulkLabel}`,
  (i) => request("PATCH", "/api/entities/applications", { ids: bulkIds, values: { stage: stageId(i % 2 ? "Offer" : "Interviewing") } }),
  {
    after: () => ok("POST", "/api/changes/undo-latest", {}),
  },
);
await measure(
  "PATCH /api/entities/:slug",
  `bulk set a custom field, ${bulkLabel}`,
  (i) => request("PATCH", "/api/entities/applications", { ids: bulkIds, values: { [priority.id]: priorities[i % 2].id } }),
  {
    after: () => ok("POST", "/api/changes/undo-latest", {}),
  },
);
await measure("POST /api/changes/undo-latest", `undo bulk set Stage, ${bulkLabel}`, () => request("POST", "/api/changes/undo-latest", {}), {
  before: (i) => ok("PATCH", "/api/entities/applications", { ids: bulkIds, values: { stage: stageId(i % 2 ? "Offer" : "Interviewing") } }),
});
await measure("POST /api/entities/:slug/delete", `bulk delete, ${bulkLabel}`, () => request("POST", "/api/entities/applications/delete", { ids: bulkIds }), {
  after: () => ok("POST", "/api/changes/undo-latest", {}),
});
await measure("POST /api/changes/undo-latest", `undo bulk delete, ${bulkLabel}`, () => request("POST", "/api/changes/undo-latest", {}), {
  before: () => ok("POST", "/api/entities/applications/delete", { ids: bulkIds }),
});
await measure("POST /api/changes/redo-latest", `redo bulk delete, ${bulkLabel}`, () => request("POST", "/api/changes/redo-latest", {}), {
  before: () => ok("POST", "/api/entities/applications/delete", { ids: bulkIds }).then(() => ok("POST", "/api/changes/undo-latest", {})),
  after: () => ok("POST", "/api/changes/undo-latest", {}),
});

const historyUrl = `/api/entities/applications/${picks.longApp}/stage-history`;
const entries = [];
await measure(
  "POST /api/entities/applications/:id/stage-history",
  "add a past entry",
  async (i) => {
    const result = await request("POST", historyUrl, { stageId: stageId("Interviewing"), enteredAt: `2026-0${((i + 2) % 9) + 1}-1${(i + 2) % 9}T10:00:00.000Z` });
    entries.push(result.json?.data?.entries?.find((e) => e.enteredAt.startsWith(`2026-0${((i + 2) % 9) + 1}-1${(i + 2) % 9}`))?.id);
    return result;
  },
  { warm: true },
);
await measure("PATCH /api/entities/applications/:id/stage-history/:entryId", "move an entry's date", (i) =>
  request("PATCH", `${historyUrl}/${entries[i + 1]}`, { enteredAt: `2026-0${((i + 3) % 9) + 1}-1${(i + 3) % 9}T11:00:00.000Z` }),
);
await measure("DELETE /api/entities/applications/:id/stage-history/:entryId", "", (i) => request("DELETE", `${historyUrl}/${entries[i + 1]}`, {}));

for (const [slug, body] of [
  ["contact-organizations", (i) => ({ contactId: lists.contacts[i + 1].id, organizationId: picks.bigOrg })],
  ["contact-applications", (i) => ({ contactId: lists.contacts[i + 1].id, applicationId: picks.longApp })],
]) {
  const made = [];
  await measure(
    `POST /api/links/${slug}`,
    "",
    async (i) => {
      const result = await request("POST", `/api/links/${slug}`, body(i + 1));
      made.push(result.json?.data?.id);
      return result;
    },
    { warm: true },
  );
  const roleList = slug === "contact-organizations" ? "roles" : "hiring-roles";
  const roleIds = (await ok("GET", `/api/option-lists/${roleList}`)).map((o) => o.id);
  await measure(`PATCH /api/links/${slug}/:id`, "set role", (i) => request("PATCH", `/api/links/${slug}/${made[i + 1]}`, { roleId: roleIds[i % roleIds.length] }));
  await measure(`DELETE /api/links/${slug}/:id`, "", (i) => request("DELETE", `/api/links/${slug}/${made[i + 1]}`, {}));
}

const asSaved = (options) => options.map(({ id, name, color, extras }) => ({ id, name, color, extras }));
await measure("POST /api/option-lists/:slug", "quick-add a role", (i) => request("POST", "/api/option-lists/roles", { name: `Perf role ${i}` }), { warm: true });
await measure("PUT /api/option-lists/:slug", "reorder roles (swap first two)", async () => {
  const current = await ok("GET", "/api/option-lists/roles");
  const [a, b, ...rest] = asSaved(current);
  return request("PUT", "/api/option-lists/roles", { options: [b, a, ...rest], deleted: [], replacements: {} });
});
await measure(
  "PUT /api/option-lists/:slug",
  "delete a used role, move its records",
  async (i) => {
    const current = asSaved(await ok("GET", "/api/option-lists/roles"));
    const gone = current[i + 1];
    return request("PUT", "/api/option-lists/roles", { options: current.filter((o) => o !== gone), deleted: [gone.id], replacements: { [gone.id]: current[0].id } });
  },
  { after: () => ok("POST", "/api/changes/undo-latest", {}) },
);
const madeLists = [];
await measure(
  "POST /api/option-lists",
  "new user list",
  async (i) => {
    const result = await request("POST", "/api/option-lists", { title: `Perf list ${i}` });
    madeLists.push(result.json?.data?.id);
    return result;
  },
  { warm: true },
);
await measure("PATCH /api/option-lists/:slug", "rename user list", (i) => request("PATCH", `/api/option-lists/${madeLists[i + 1]}`, { title: `Perf list renamed ${i}` }));
await measure("DELETE /api/option-lists/:slug", "unused user list", (i) => request("DELETE", `/api/option-lists/${madeLists[i + 1]}`, {}));

const madeFields = [];
await measure(
  "POST /api/custom-fields",
  "text field on contacts",
  async (i) => {
    const result = await request("POST", "/api/custom-fields", { entityType: "contacts", label: `Perf field ${i}`, kind: "text" });
    madeFields.push(result.json?.data?.id);
    return result;
  },
  { warm: true },
);
await measure("PATCH /api/custom-fields/:id", "rename", (i) => request("PATCH", `/api/custom-fields/${madeFields[i + 1]}`, { label: `Perf renamed ${i}` }));
const ticker = orgFields.find((f) => f.label === "Stock ticker");
await measure("POST /api/custom-fields/:id/preview", "text to long text, organizations", () => request("POST", `/api/custom-fields/${ticker.id}/preview`, { kind: "longText" }));
await measure("PATCH /api/custom-fields/:id", "change kind with values (text and long text in turn)", (i) =>
  request("PATCH", `/api/custom-fields/${ticker.id}`, { kind: i % 2 ? "text" : "longText", lost: [] }),
);
const contactFieldIds = (await ok("GET", "/api/custom-fields?entityType=contacts")).map((f) => f.id);
await measure("PUT /api/custom-fields/order", "reverse contact fields", (i) =>
  request("PUT", "/api/custom-fields/order", { entityType: "contacts", ids: i % 2 ? contactFieldIds : [...contactFieldIds].reverse() }),
);
await measure("DELETE /api/custom-fields/:id", "unused field", (i) => request("DELETE", `/api/custom-fields/${madeFields[i + 1]}`, {}));

const madeViews = [];
await measure(
  "POST /api/views",
  "",
  async (i) => {
    const result = await request("POST", "/api/views", { entityType: "applications", name: `Perf view ${i}`, state: { search: "labs" } });
    madeViews.push(result.json?.data?.id);
    return result;
  },
  { warm: true },
);
await measure("PATCH /api/views/:id", "rename", (i) => request("PATCH", `/api/views/${madeViews[i + 1]}`, { name: `Perf view renamed ${i}` }));
await measure("DELETE /api/views/:id", "", (i) => request("DELETE", `/api/views/${madeViews[i + 1]}`, {}));
const layout = await ok("GET", "/api/dashboard");
const sticky = layout.widgets.find((widget) => widget.kind === "stickyNote");
await measure("PUT /api/dashboard", "whole layout, columns 3 and back", (i) => request("PUT", "/api/dashboard", i % 2 ? layout : { ...layout, columns: 3 }));
await measure("PATCH /api/dashboard", "Sticky Note's Note, off and back", (i) =>
  request("PATCH", "/api/dashboard", { options: { id: sticky.id, options: { note: i % 2 ? sticky.options.note : null } } }),
);
await measure("GET /api/dashboard", "saved layout", get("/api/dashboard"));
await measure("PATCH /api/profile", "headline", (i) => request("PATCH", "/api/profile", { headline: `Perf headline ${i % 2}` }));
await measure("GET /api/profile", "", get("/api/profile"));
const grace = (await ok("GET", "/api/settings")).stageGraceMinutes;
await measure("PATCH /api/settings", "stage grace minutes", (i) => request("PATCH", "/api/settings", { stageGraceMinutes: i % 2 ? grace : grace + 1 }));

const routineList = await ok("GET", routineQuery("UTC"));
const nextOn = (block) => Array.from({ length: 7 }, (_, by) => daysAfter(today, by + 1)).find((on) => block.days.includes(new Date(`${on}T00:00:00Z`).getUTCDay()));
await measure("GET /api/routine", `${routineList.length} Routine Blocks`, get(routineQuery("UTC")));
await measure("PATCH /api/entities/blocks/:id/days/:day", "a Routine day renamed (a deleted day and a new Block)", (i) =>
  request("PATCH", occurrencePath("blocks", routineList[i].id, nextOn(routineList[i])), { scope: "day", values: { name: `Perf day ${i}` }, timeZone: "UTC" }),
);
await measure("PATCH /api/routine/:id", "past days (splits off the past)", (i) => request("PATCH", routineBlockPath(routineList[i].id), { values: { name: `Perf routine ${i}` }, timeZone: "UTC" }));
await measure("DELETE /api/routine/:id", "past days (ends yesterday)", (i) => request("DELETE", routineDeletePath(routineList[i + 5].id, "UTC")));
const madeRoutine = [];
await measure("POST /api/routine", "", async (i) => {
  const result = await request("POST", routinePath, { values: { name: `Perf new ${i}`, color: null, start: "07:00", end: "07:30", days: [1, 3] }, timeZone: "UTC" });
  madeRoutine.push(result.json?.data?.id);
  return result;
});
await measure("PATCH /api/routine/:id", "no past days (in place)", (i) => request("PATCH", routineBlockPath(madeRoutine[i]), { values: { start: "06:00" }, timeZone: "UTC" }));
await measure("DELETE /api/routine/:id", "no past days (deleted)", (i) => request("DELETE", routineDeletePath(madeRoutine[i], "UTC")));

const missed = [...routes].filter((route) => !covered.has(route));
const extra = [...covered].filter((route) => !routes.has(route));
if (extra.length) console.log(`\nmeasured but not registered (rename in api.mjs): ${extra.join(", ")}`);
console.log(missed.length ? `\nNOT MEASURED: ${missed.join(", ")}` : `\nall ${routes.size} registered routes measured`);
writeFileSync(out, JSON.stringify({ measure: "api", size, measuredAt: new Date().toISOString(), load, runs, picks, missed, results }, null, 2));
