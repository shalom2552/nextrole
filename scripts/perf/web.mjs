import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright";
import { phone, phoneThrottling, throttle } from "./phone.mjs";
import { waitForApi } from "./wait.mjs";

const [size, out, only = ""] = process.argv.slice(2);
const BASE = "http://nextrole-perf-web:5174";
const COUNTER = "http://nextrole-perf-api:3999";
const API = "http://nextrole-perf-api:3000";
const RUNS = Number(process.env.PERF_RUNS || 5);
const profileName = process.env.PERF_PROFILE || "phone";
if (!["phone", "desktop"].includes(profileName)) throw new Error(`PERF_PROFILE must be phone or desktop, got ${profileName}`);
const desktop = profileName === "desktop";
const profile = desktop ? { viewport: { width: 1440, height: 900 } } : phone;
const throttling = desktop || process.env.PERF_THROTTLE === "0" ? null : phoneThrottling;

function instrument() {
  const perf = { longtasks: [], events: [], loafs: [], fetches: [], readyAt: null, flow: null, probe: null };
  window.__perf = perf;
  try {
    new PerformanceObserver((list) => perf.longtasks.push(...list.getEntries().map((e) => ({ start: e.startTime, duration: e.duration })))).observe({ type: "longtask", buffered: true });
  } catch {}
  try {
    new PerformanceObserver((list) =>
      perf.events.push(
        ...list
          .getEntries()
          .filter((e) => e.interactionId)
          .map((e) => ({ name: e.name, start: e.startTime, duration: e.duration, interaction: e.interactionId })),
      ),
    ).observe({ type: "event", durationThreshold: 16, buffered: true });
  } catch {}
  try {
    new PerformanceObserver((list) =>
      perf.loafs.push(
        ...list.getEntries().map((e) => ({
          start: e.startTime,
          duration: e.duration,
          blocking: e.blockingDuration,
          scripts: e.scripts.map((s) => ({
            duration: s.duration,
            invoker: s.invoker,
            source: `${s.sourceFunctionName || "?"} ${(s.sourceURL || "").replace(location.origin, "")}:${s.sourceCharPosition}`,
          })),
        })),
      ),
    ).observe({ type: "long-animation-frame", buffered: true });
  } catch {}
  const lists = /^\/(applications|contacts|organizations|interactions|tasks)$/;
  const record = /^\/(applications|contacts|organizations|interactions|tasks)\/(?!new$)[^/]+$/;
  perf.ready = () => {
    const main = document.querySelector("main");
    if (!main) return false;
    if (document.querySelector("main [data-slot=skeleton], main [aria-busy=true], [role=dialog] [data-slot=skeleton], [role=dialog] [aria-busy=true]")) return false;
    const path = location.pathname;
    if (path === "/pipeline" || (lists.test(path) && main.querySelector("[data-slot=kanban]"))) return !!main.querySelector("[data-slot=kanban-card], [data-slot=kanban-column]");
    if (lists.test(path)) return !!main.querySelector("[data-slot=stacked-row], [data-slot=table-frame] tbody tr");
    if (path === "/calendar" && new URLSearchParams(location.search).get("view") === "month") return !!main.querySelector("[data-slot=calendar]:not([aria-busy=true]) [data-slot=calendar-month-cell]");
    if (path === "/planner") return !!main.querySelector("[data-slot=calendar]:not([aria-busy=true]) [data-slot=calendar-day]");
    if (path === "/notes") return !!main.querySelector("[data-note-card]");
    if (/^\/fields\/[^/]+\/[^/]+$/.test(path)) return !!document.querySelector("[role=dialog], [data-slot=side-panel]");
    if (/^\/notes\/(?!new$)[^/]+$/.test(path)) return !!main.querySelector("[data-slot=record-header]") && !!main.querySelector(".ProseMirror");
    if (record.test(path)) return !!main.querySelector("[data-slot=record-header]") && !!main.querySelector("[data-slot=record-properties]");
    if (path.endsWith("/new")) return !!main.querySelector("[data-slot=record-header]");
    if (/^\/(settings|fields)/.test(path)) return !!main.querySelector("[data-slot=config-page]");
    return !!main.querySelector("h1") && main.textContent.trim().length > 20;
  };
  const check = () => {
    if (perf.readyAt === null && perf.ready()) {
      perf.readyAt = -1;
      requestAnimationFrame(() => {
        perf.readyAt = performance.now();
        perf.readyDom = document.getElementsByTagName("*").length;
      });
    }
    const flow = perf.flow;
    if (flow && flow.t0 !== null && flow.doneAt === null && !flow.pending && flow.done()) {
      flow.pending = true;
      requestAnimationFrame(() => (flow.doneAt = performance.now()));
    }
  };
  perf.check = check;
  new MutationObserver((records) => {
    const flow = perf.flow;
    if (flow?.watch && records.some((r) => r.target.closest?.(flow.watch) || r.target.parentElement?.closest(flow.watch))) flow.lastMutation = performance.now();
    check();
  }).observe(document, { subtree: true, childList: true, attributes: true, characterData: true });
  const fetch = window.fetch;
  window.fetch = async function (...args) {
    const [input, init] = args;
    const entry = { url: typeof input === "string" ? input : input.url, method: init?.method ?? input?.method ?? "GET", start: performance.now(), end: null };
    perf.fetches.push(entry);
    try {
      return await fetch.apply(this, args);
    } finally {
      entry.end = performance.now();
      setTimeout(check);
    }
  };
  perf.arm = (doneSource, watch) => {
    const flow = { t0: null, doneAt: null, pending: false, lastMutation: null, watch, fetchFrom: perf.fetches.length };
    flow.done = new Function("flow", "perf", `return (${doneSource})(flow, perf)`).bind(null, flow, perf);
    perf.flow = flow;
    const timer = setInterval(() => (flow.doneAt === null ? check() : clearInterval(timer)), 25);
  };
  addEventListener(
    "keydown",
    (event) => {
      const probe = perf.probe;
      if (!probe?.on || !probe.typing || !event.isTrusted) return;
      const at = event.timeStamp;
      requestAnimationFrame(() => {
        const channel = new MessageChannel();
        channel.port1.onmessage = () => probe.keys.push(performance.now() - at);
        channel.port2.postMessage(0);
      });
    },
    true,
  );
  perf.probeStart = (doneSource, watch, typing) => {
    const probe = { on: true, typing, from: performance.now(), to: null, frames: [], keys: [], events: perf.events.length };
    perf.probe = probe;
    const tick = (t) => {
      if (!probe.on) return;
      probe.frames.push(t);
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    if (doneSource) perf.arm(doneSource, watch);
  };
  perf.probeStop = async () => {
    const probe = perf.probe;
    if (!probe) return null;
    probe.on = false;
    probe.to = performance.now();
    await new Promise((r) => setTimeout(r, 300));
    perf.probe = null;
    const flow = perf.flow;
    perf.flow = null;
    const spread = (values) => {
      const sorted = values.toSorted((a, b) => a - b);
      const at = (q) => (sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))] : null);
      return { n: sorted.length, median: at(0.5), p95: at(0.95), worst: sorted.at(-1) ?? null };
    };
    const gaps = probe.frames.slice(1).map((t, i) => t - probe.frames[i]);
    const share = (ms) => (gaps.length ? gaps.filter((gap) => gap > ms).length / gaps.length : null);
    const inWindow = (e) => e.start + e.duration >= probe.from && e.start <= probe.to;
    const loafs = perf.loafs.filter(inWindow);
    const worst = loafs.toSorted((a, b) => b.duration - a.duration)[0];
    const interactions = new Map();
    for (const e of perf.events.slice(probe.events)) interactions.set(e.interaction, Math.max(interactions.get(e.interaction) ?? 0, e.duration));
    const frames = spread(gaps);
    const keys = spread(probe.keys);
    return {
      windowMs: probe.to - probe.from,
      frames: frames.n,
      frameMedian: frames.median,
      frameP95: frames.p95,
      frameWorst: frames.worst,
      over16: share(20),
      over50: share(50),
      keys: probe.typing ? keys.n : null,
      keyMedian: keys.median,
      keyP95: keys.p95,
      keyWorst: keys.worst,
      inpMs: Math.max(0, ...interactions.values()),
      answerMs: flow && flow.t0 !== null && flow.lastMutation !== null ? flow.lastMutation - flow.t0 : null,
      loafCount: loafs.length,
      loafBlockingMs: loafs.reduce((total, l) => total + l.blocking, 0),
      loafWorstMs: worst?.duration ?? 0,
      worstScript:
        worst?.scripts
          .toSorted((a, b) => b.duration - a.duration)
          .slice(0, 2)
          .map((s) => `${Math.round(s.duration)} ms ${s.invoker} ${s.source}`)
          .join("; ") ?? null,
      longTaskMs: perf.longtasks.filter(inWindow).reduce((total, t) => total + t.duration, 0),
      apiCalls: perf.fetches.filter((f) => f.start >= probe.from && f.url.includes("/api/")).length,
    };
  };
  for (const type of ["pointerdown", "keydown", "click"]) {
    addEventListener(
      type,
      (event) => {
        if (perf.flow && perf.flow.t0 === null && event.isTrusted) perf.flow.t0 = event.timeStamp;
      },
      true,
    );
  }
}

const maxLoad = Number(process.env.PERF_MAX_LOAD || 4);
let loadedSamples = 0;
async function quiet() {
  const started = Date.now();
  while (Number(readFileSync("/proc/loadavg", "utf8").split(" ")[0]) >= maxLoad) {
    if (Date.now() - started > 20 * 60_000) {
      loadedSamples++;
      return;
    }
    await new Promise((r) => setTimeout(r, 5000));
  }
}

const median = (values) => {
  const sorted = values.filter((v) => typeof v === "number").sort((a, b) => a - b);
  return sorted.length ? sorted[Math.floor(sorted.length / 2)] : null;
};
const round = (n) => (n === null ? null : Math.round(n));

async function open({ probes = false } = {}) {
  const dir = mkdtempSync(join(tmpdir(), "perf-"));
  const context = await chromium.launchPersistentContext(dir, {
    channel: "chromium",
    ...profile,
    args: [`--unsafely-treat-insecure-origin-as-secure=${BASE}`, ...(probes ? ["--js-flags=--expose-gc"] : [])],
  });
  await context.addInitScript(instrument);
  const page = context.pages()[0] ?? (await context.newPage());
  page.setDefaultTimeout(60000);
  const net = await watchNetwork(context, page);
  const close = async () => {
    await context.close().catch(() => {});
    rmSync(dir, { recursive: true, force: true });
  };
  return { context, page, net, close };
}

async function watchNetwork(context, page) {
  const cdp = await context.newCDPSession(page);
  await cdp.send("Network.enable");
  if (throttling) await throttle(cdp, throttling);
  const net = { cdp, requests: [], inflight: new Map(), lastActivity: Date.now() };
  cdp.on("Network.requestWillBeSent", (e) => {
    if (e.request.url.startsWith("data:")) return;
    const entry = { url: e.request.url, method: e.request.method, bytes: 0, status: null, from: null };
    net.requests.push(entry);
    net.inflight.set(e.requestId, entry);
    net.lastActivity = Date.now();
  });
  cdp.on("Network.responseReceived", (e) => {
    const entry = net.inflight.get(e.requestId);
    if (entry) {
      entry.status = e.response.status;
      entry.from = e.response.fromServiceWorker ? "sw" : e.response.fromDiskCache ? "disk" : e.response.fromPrefetchCache ? "prefetch" : "net";
    }
  });
  const finish = (e) => {
    const entry = net.inflight.get(e.requestId);
    if (entry) entry.bytes = e.encodedDataLength ?? 0;
    net.inflight.delete(e.requestId);
    net.lastActivity = Date.now();
  };
  cdp.on("Network.loadingFinished", finish);
  cdp.on("Network.loadingFailed", finish);
  net.reset = () => {
    net.requests = [];
    net.lastActivity = Date.now();
  };
  net.idle = async (quietMs = 1000, maxMs = 30000) => {
    const started = Date.now();
    while (Date.now() - started < maxMs) {
      if (net.inflight.size === 0 && Date.now() - net.lastActivity >= quietMs) return;
      await new Promise((r) => setTimeout(r, 50));
    }
  };
  net.summary = () => {
    const wire = net.requests.filter((r) => r.from === "net" || r.from === null);
    const api = net.requests.filter((r) => new URL(r.url).pathname.startsWith("/api/"));
    return {
      requests: net.requests.length,
      overWire: wire.length,
      bytes: wire.reduce((total, r) => total + r.bytes, 0),
      fromServiceWorker: net.requests.filter((r) => r.from === "sw").length,
      fromCache: net.requests.filter((r) => r.from === "disk").length,
      notModified: net.requests.filter((r) => r.status === 304).length,
      api: api.map((r) => `${r.method} ${new URL(r.url).pathname}${new URL(r.url).search}`),
      largest: wire
        .toSorted((a, b) => b.bytes - a.bytes)
        .slice(0, 5)
        .map((r) => `${Math.round(r.bytes / 1024)} KiB ${new URL(r.url).pathname}`),
    };
  };
  return net;
}

const readyLimit = Number(process.env.PERF_READY_MS || 180000);
const failure = (error, started) => ({ failed: error.message.split("\n")[0], failedAfterMs: Date.now() - started });
const stuck = (error) => error.message.includes(`Timeout ${readyLimit}ms`) || /crash|closed/i.test(error.message);
let picked;

async function loadScreen(session, path) {
  const { page, net } = session;
  net.reset();
  await fetch(`${COUNTER}/reset`);
  await page.goto(BASE + path, { waitUntil: "commit" });
  const origin = await (await page.waitForFunction(() => window.__perf?.readyAt > 0 && performance.timeOrigin, null, { timeout: readyLimit, polling: 100 })).jsonValue();
  await net.idle();
  const perf = await page.evaluate((origin) => {
    const p = window.__perf;
    if (performance.timeOrigin !== origin) throw new Error("the page reloaded itself after ready");
    const before = p.longtasks.filter((t) => t.start < p.readyAt);
    return {
      readyMs: p.readyAt,
      longTaskMs: before.reduce((t, x) => t + x.duration, 0),
      blockingMs: before.reduce((t, x) => t + Math.max(0, x.duration - 50), 0),
      domNodes: p.readyDom,
      apiTimeline: p.fetches.filter((f) => f.url.includes("/api/")).map((f) => `${Math.round(f.start)}-${Math.round(f.end ?? -1)} ${f.method} ${f.url.replace(location.origin, "")}`),
    };
  }, origin);
  const { statements } = await (await fetch(COUNTER)).json();
  return { ...perf, statements, ...net.summary() };
}

function summarize(all) {
  const samples = all.filter((s) => !s.failed);
  const failed = all.filter((s) => s.failed);
  const keys = [
    "readyMs",
    "longTaskMs",
    "blockingMs",
    "requests",
    "overWire",
    "bytes",
    "statements",
    "notModified",
    "fromServiceWorker",
    "fromCache",
    "domNodes",
    "ms",
    "settledMs",
    "inpMs",
    "apiCalls",
  ];
  const result = { n: samples.length };
  if (failed.length) Object.assign(result, { failed: failed.length, failedAfterMs: Math.max(...failed.map((s) => s.failedAfterMs)), failure: failed[0].failed });
  for (const key of keys) if (samples.some((s) => typeof s[key] === "number")) result[key] = round(median(samples.map((s) => s[key])));
  const times = samples.map((s) => s.readyMs ?? s.ms).filter((v) => typeof v === "number");
  if (times.length) Object.assign(result, { min: round(Math.min(...times)), max: round(Math.max(...times)) });
  result.apiOnce = samples.at(-1)?.api;
  result.largest = samples.at(-1)?.largest;
  result.apiTimeline = samples.at(-1)?.apiTimeline;
  return result;
}

async function getJson(path) {
  const response = await fetch(BASE + path, { signal: AbortSignal.timeout(60000) });
  if (!response.ok) throw new Error(`${path}: ${response.status}`);
  return response.json();
}

const apiFree = () => waitForApi(API, (text) => results.errors.push(text));

async function pickFromApi() {
  const apps = await getJson("/api/entities/applications");
  const byOrg = new Map();
  for (const a of apps) byOrg.set(a.values.organization, (byOrg.get(a.values.organization) ?? 0) + 1);
  const bigOrg = [...byOrg].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0][0];
  const app = apps.find((a) => a.values.organization === bigOrg);
  const contact = (await getJson("/api/entities/contacts"))[0];
  const byContact = new Map();
  const contactLinks = new Map();
  for (const i of await getJson("/api/entities/interactions")) {
    for (const id of i.values.contacts) {
      byContact.set(id, (byContact.get(id) ?? 0) + 1);
      contactLinks.set(id, { count: (contactLinks.get(id)?.count ?? 0) + 1, name: i.related[id].oneLine });
    }
  }
  const busyContact = [...byContact].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0][0];
  const busyContactName = [...contactLinks.values()].sort((a, b) => b.count - a.count || (a.name < b.name ? -1 : 1))[0].name;
  return { bigOrg, app, contact, busyContact, busyContactName, appIds: apps.map((a) => a.id), from: "api" };
}

async function picks() {
  if (picked) return picked;
  try {
    picked = await pickFromApi();
  } catch (error) {
    results.errors.push(`picking records from the api failed (${error.message.split("\n")[0]}); picked from the database instead`);
    await apiFree();
    picked = { ...JSON.parse(readFileSync(process.env.PERF_PICKS, "utf8")), from: "database" };
  }
  results.picks = picked.from;
  return picked;
}

async function screens() {
  const { bigOrg, app, contact, busyContact } = await picks();
  const listId = (await getJson("/api/option-lists"))[0]?.id;
  const field = (await getJson("/api/custom-fields"))[0];
  const task = (await getJson("/api/entities/tasks"))[0];
  const stickyNote = (await getJson("/api/dashboard")).widgets.find((widget) => widget.kind === "stickyNote")?.options.note;
  const settingsSections = [...readFileSync("/app/apps/web/src/settings/layout.ts", "utf8").matchAll(/id: "([a-z-]+)"/g)].map((m) => `/settings/${m[1]}`);
  const fieldsSections = [
    "/fields/organizations",
    "/fields/contacts",
    "/fields/applications",
    "/fields/interactions",
    "/fields/notes",
    "/fields/stages",
    "/fields/lists",
    "/fields/colors",
    "/fields/built-in",
  ];
  return [
    { path: "/", label: "/ (startup, Dashboard)" },
    { path: "/calendar" },
    { path: "/calendar?view=day" },
    { path: "/calendar?view=week" },
    { path: "/calendar?view=month" },
    { path: "/planner" },
    { path: "/pipeline" },
    { path: "/organizations" },
    { path: `/organizations/${bigOrg}`, label: "/organizations/:id (most applications)" },
    { path: "/organizations/new" },
    { path: "/contacts" },
    { path: `/contacts/${contact.id}`, label: "/contacts/:id" },
    { path: `/contacts/${busyContact}`, label: "/contacts/:id (most Interactions)" },
    { path: "/contacts/new" },
    { path: "/interactions" },
    { path: "/interactions/new" },
    { path: "/applications" },
    { path: "/applications?type=kanban" },
    { path: `/applications/${app.id}`, label: "/applications/:id" },
    { path: "/applications/new" },
    { path: "/tasks" },
    ...(task ? [{ path: `/tasks/${task.id}`, label: "/tasks/:id" }] : []),
    { path: "/tasks/new" },
    { path: "/notes" },
    { path: "/notes?show=notes" },
    { path: "/notes?show=reminders" },
    ...(stickyNote ? [{ path: `/notes/${stickyNote}`, label: "/notes/:id (the Sticky Note's, with mentions)" }] : []),
    { path: "/notes/new" },
    ...settingsSections.map((path) => ({ path })),
    ...fieldsSections.map((path) => ({ path })),
    ...(listId ? [{ path: `/fields/lists/${listId}`, label: "/fields/lists/:id (list sheet)" }] : []),
    ...(field ? [{ path: `/fields/${field.entityType}/${field.id}`, label: `/fields/${field.entityType}/:id (field sheet)` }] : []),
  ];
}

const results = {
  measure: "web",
  size,
  profile: desktop ? "desktop 1440x900, no throttling" : throttling ? "phone 412x915, CPU 6x, Slow 4G" : "phone 412x915, no throttling",
  base: BASE,
  runs: RUNS,
  screens: [],
  flows: [],
  probes: [],
  errors: [],
};
const load = () => readFileSync("/proc/loadavg", "utf8").trim();
results.loadAtStart = load();
const mode = (await (await fetch(`${BASE}/`)).text()).includes("/@vite/client") ? "dev" : "prod";
results.build = mode;
const filters = only.split(",");
const flowFilters = filters.filter((f) => f.startsWith("flows")).map((f) => f.replace(/^flows:?/, ""));
const probeFilters = filters.filter((f) => f.startsWith("probes")).map((f) => f.replace(/^probes:?/, ""));
const screenFilters = filters.filter((f) => !f.startsWith("flows") && !f.startsWith("probes"));
const screensWanted = only === "" || screenFilters.length > 0;
const flowsWanted = only === "" || flowFilters.length > 0;
const probesWanted = probeFilters.length > 0;
const matches = (label, list) => list.some((f) => ["", "screens"].includes(f) || (f.startsWith("=") ? label === f.slice(1) : label.includes(f)));
const want = (label) => only === "" || matches(label, flowFilters);
const wantScreen = (label) => only === "" || matches(label, screenFilters);
const wantProbe = (label) => matches(label, probeFilters);

const coldInDev = ["/ (startup, Dashboard)", "/applications", "/applications/:id"];
if (screensWanted) {
  const all = (await screens()).filter((screen) => wantScreen(screen.label ?? screen.path));
  const cold = new Map();
  for (const screen of all) {
    const label = screen.label ?? screen.path;
    if (mode === "dev" && !desktop && !coldInDev.includes(label)) continue;
    if (process.env.PERF_COLD === "0") continue;
    const samples = [];
    for (let i = 0; i < RUNS; i++) {
      await quiet();
      const session = await open();
      const started = Date.now();
      try {
        samples.push(await loadScreen(session, screen.path));
      } catch (error) {
        samples.push(failure(error, started));
        results.errors.push(`${label} cold run ${i}: ${error.message.split("\n")[0]}`);
        if (stuck(error)) {
          await apiFree();
          break;
        }
      } finally {
        await session.close();
      }
    }
    cold.set(label, summarize(samples));
  }
  let session = await open();
  try {
    await loadScreen(session, "/");
    await session.page.evaluate(() => Promise.race([navigator.serviceWorker?.ready, new Promise((r) => setTimeout(r, 15000))]));
  } catch (error) {
    results.errors.push(`warm-up /: ${error.message.split("\n")[0]}`);
  }
  for (const screen of all) {
    const label = screen.label ?? screen.path;
    const samples = [];
    for (let i = 0; i < RUNS; i++) {
      await quiet();
      const started = Date.now();
      try {
        samples.push(await loadScreen(session, screen.path));
      } catch (error) {
        samples.push(failure(error, started));
        results.errors.push(`${label} warm run ${i}: ${error.message.split("\n")[0]}`);
        if (stuck(error)) {
          await session.close();
          await apiFree();
          session = await open();
          break;
        }
      }
    }
    const entry = { screen: label, cold: cold.get(label) ?? null, warm: summarize(samples), load: load() };
    results.screens.push(entry);
    const c = entry.cold ?? {};
    const kib = (n) => String(Math.round((n ?? 0) / 1024)).padStart(6);
    console.log(
      `${label.padEnd(44)} cold ${String(c.readyMs ?? (c.failed ? "fail" : "-")).padStart(6)} ms ${String(c.overWire ?? "-").padStart(4)} req ${kib(c.bytes)} KiB  warm ${String(entry.warm.readyMs ?? (entry.warm.failed ? "fail" : "-")).padStart(6)} ms ${String(entry.warm.overWire ?? "-").padStart(4)} req ${kib(entry.warm.bytes)} KiB  api ${entry.warm.apiOnce?.length ?? "-"}  dom ${entry.warm.domNodes ?? "-"}`,
    );
    writeFileSync(out, JSON.stringify(results, null, 2));
  }
  await session.close();
}

const readyAt = (path) => `(flow) => location.pathname ${path instanceof RegExp ? `.match(${path})` : `=== ${JSON.stringify(path)}`} && window.__perf.ready()`;
const answered = (method, pathPart) =>
  `(flow, perf) => perf.fetches.slice(flow.fetchFrom).some((f) => f.method === ${JSON.stringify(method)} && f.url.includes(${JSON.stringify(pathPart)}) && f.end !== null)`;
const settled = `(flow) => flow.lastMutation !== null && performance.now() - flow.lastMutation > 500`;

async function flow(session, name, { setup, act, done, watch, runs = RUNS, settle = false, phoneOnly = false }) {
  if (!want(name) || (phoneOnly && desktop)) return;
  const { page, net } = session;
  const samples = [];
  for (let i = 0; i < runs; i++) {
    const started = Date.now();
    try {
      if (setup) await setup(i);
      await quiet();
      await net.idle(300, 15000);
      net.reset();
      await page.evaluate(([source, selector]) => window.__perf.arm(source, selector), [done, watch ?? null]);
      await act(i);
      await page.waitForFunction(() => window.__perf.flow?.doneAt !== null, null, { timeout: readyLimit, polling: 50 });
      await net.idle(1000, 30000);
      const sample = await page.evaluate((settle) => {
        const p = window.__perf;
        const f = p.flow;
        const end = settle ? f.lastMutation : f.doneAt;
        const fetches = p.fetches.slice(f.fetchFrom).filter((x) => x.url.includes("/api/"));
        const lastFetch = Math.max(end, ...fetches.map((x) => x.end ?? 0));
        p.flow = null;
        return {
          ms: end - f.t0,
          settledMs: lastFetch - f.t0,
          inpMs: Math.max(0, ...p.events.filter((e) => e.start >= f.t0 - 1).map((e) => e.duration)),
          apiCalls: fetches.length,
          longTaskMs: p.longtasks.filter((t) => t.start >= f.t0 && t.start < end).reduce((total, t) => total + t.duration, 0),
          apiTimeline: fetches.map((x) => `${Math.round(x.start - f.t0)}-${Math.round((x.end ?? NaN) - f.t0)} ${x.method} ${x.url.replace(location.origin, "")}`),
        };
      }, settle);
      samples.push({ ...sample, ...net.summary() });
    } catch (error) {
      samples.push(failure(error, started));
      results.errors.push(`${name} run ${i}: ${error.message.split("\n")[0]}`);
      await page
        .evaluate(() => {
          if (window.__perf) window.__perf.flow = null;
        })
        .catch(() => {});
      if (stuck(error)) {
        await apiFree();
        break;
      }
    }
  }
  const firstDone = samples.find((s) => !s.failed);
  const entry = { flow: name, ...summarize(samples), first: firstDone ? round(firstDone.ms) : null, load: load() };
  results.flows.push(entry);
  console.log(
    `${name.padEnd(52)} ${String(entry.ms ?? (entry.failed ? "fail" : "-")).padStart(6)} ms (first ${String(entry.first).padStart(5)})  settled ${String(entry.settledMs).padStart(6)} ms  INP ${String(entry.inpMs).padStart(4)} ms  api ${entry.apiCalls}`,
  );
  writeFileSync(out, JSON.stringify(results, null, 2));
}

async function goto(session, path) {
  await session.page.goto(BASE + path, { waitUntil: "commit" });
  await session.page.waitForFunction(() => window.__perf?.readyAt > 0, null, { timeout: readyLimit, polling: 100 });
  await session.net.idle(500);
}

const displayButton = (page) => page.getByRole("button", { name: /^Display\b/ });

const displayBoxes = { sort: /^Sort\b/, group: /^(Group\b|No Grouping$)/ };
const displayBox = (page, row) => page.locator("[role=dialog] button, [data-slot=side-menu] [role=menuitem]").and(page.getByLabel(displayBoxes[row]));
const displayChoice = (page, name) => page.getByRole("option", { name, exact: true }).or(page.getByRole("menuitemradio", { name, exact: true }));

const unpicked = { sort: "Relevance", group: "No Grouping" };

async function display(session, path, row, option) {
  const { page, net } = session;
  const opener = displayBox(page, row);
  await goto(session, path);
  await displayButton(page).click();
  if ((await opener.textContent()).endsWith(option)) {
    await opener.click();
    await displayChoice(page, unpicked[row]).click();
    await net.idle(500, 30000);
    await goto(session, path);
    await displayButton(page).click();
  }
  await opener.click();
  await displayChoice(page, option).waitFor();
  await page.waitForTimeout(400);
}

if (flowsWanted) {
  const session = await open();
  const { page } = session;
  const tap = (locator) => locator.click();
  const visit = (path) => goto(session, path).catch((error) => results.errors.push(`flows: open ${path}: ${error.message.split("\n")[0]}`));
  try {
    await goto(session, "/applications");
    await page.evaluate(() => Promise.race([navigator.serviceWorker?.ready, new Promise((r) => setTimeout(r, 15000))]));
  } catch (error) {
    results.errors.push(`flows warm-up /applications: ${error.message.split("\n")[0]}`);
  }
  const {
    contact: { id: contactId },
    appIds,
    busyContactName: busyContact,
  } = await picks();

  await flow(session, "move between lists: More > Contacts (not loaded yet)", {
    phoneOnly: true,
    setup: async () => {
      await goto(session, "/applications");
      await tap(page.getByRole("button", { name: "More", exact: true }));
      await page.locator("[role=dialog] a[href='/contacts']").waitFor();
      await page.waitForTimeout(400);
    },
    act: () => tap(page.locator("[role=dialog] a[href='/contacts']")),
    done: readyAt("/contacts"),
  });
  await flow(session, "move between lists: More > Applications (loaded before)", {
    phoneOnly: true,
    setup: async () => {
      if (!page.url().endsWith("/contacts")) await goto(session, "/contacts");
      await tap(page.getByRole("button", { name: "More", exact: true }));
      await page.locator("[role=dialog] a[href='/applications']").waitFor();
      await page.waitForTimeout(400);
    },
    act: async () => {
      await tap(page.locator("[role=dialog] a[href='/applications']"));
    },
    done: readyAt("/applications"),
    runs: RUNS,
  });
  await visit("/applications");
  await flow(session, "open a record from the Applications list", {
    phoneOnly: true,
    setup: async () => {
      if (!page.url().endsWith("/applications")) await goto(session, "/applications");
    },
    act: (i) => tap(page.locator("[data-slot=stacked-row] a").nth(i * 3)),
    done: readyAt(/^\/applications\/[^/]+$/),
  });
  await flow(session, "go back to the list (Back)", {
    phoneOnly: true,
    setup: async (i) => {
      await goto(session, "/applications");
      await tap(page.locator("[data-slot=stacked-row] a").nth(i * 3 + 1));
      await page.waitForFunction(() => /^\/applications\/[^/]+$/.test(location.pathname) && window.__perf.ready());
      await session.net.idle(500);
    },
    act: () => tap(page.getByRole("button", { name: "Back", exact: true })),
    done: readyAt("/applications"),
  });
  await visit(`/contacts/${contactId}`);
  await flow(session, "save a field (Contact email, Enter)", {
    setup: async (i) => {
      const email = page.locator("textarea[name=contacts-email]");
      await email.click();
      await email.fill(`perf.${i}@example.com`);
    },
    act: () => page.keyboard.press("Enter"),
    done: answered("PATCH", "/api/entities/contacts/"),
  });
  await flow(session, "undo (Ctrl+Z after a save)", {
    setup: async (i) => {
      const phone = page.locator("textarea[name=contacts-phone]");
      await phone.click();
      await phone.fill(`+1 415 555 ${3000 + i}`);
      await page.keyboard.press("Enter");
      await session.net.idle(500);
      await page.locator("main h1").click();
    },
    act: () => page.keyboard.press("Control+z"),
    done: answered("POST", "/api/changes/undo-latest"),
  });
  await flow(session, "create a record (Contact, Save)", {
    setup: async (i) => {
      await goto(session, "/contacts/new");
      await page.locator("textarea[name=contacts-name]").fill(`Perf new ${i}`);
    },
    act: () => tap(page.getByRole("button", { name: "Save", exact: true })),
    done: readyAt(/^\/contacts\/(?!new)[^/]+$/),
  });
  await visit(`/applications/${appIds[0]}`);
  await flow(session, "open a picker (Stage)", {
    setup: () => page.keyboard.press("Escape"),
    act: () => tap(page.getByRole("combobox", { name: "Stage" })),
    done: `() => document.querySelectorAll("[role=option]").length > 3`,
  });
  await flow(session, "open a picker (Organization, searches the api)", {
    setup: () => page.keyboard.press("Escape").then(() => page.waitForTimeout(400)),
    act: () => tap(page.getByRole("button", { name: "Organization", exact: true })),
    done: `() => document.querySelectorAll("[role=option]").length > 3 && !document.querySelector("[role=dialog] [aria-busy=true], [role=dialog] [data-slot=skeleton]")`,
  });
  await page.keyboard.press("Escape");
  await flow(session, "change Stage (pick in the Stage picker)", {
    setup: async () => {
      await page.keyboard.press("Escape");
      await page.waitForTimeout(400);
      await tap(page.getByRole("combobox", { name: "Stage" }));
      await page.locator("[role=option]").nth(3).waitFor();
      await page.waitForTimeout(400);
    },
    act: (i) => tap(page.getByRole("option", { name: i % 2 ? "Offer" : "Interviewing", exact: true })),
    done: answered("PATCH", "/api/entities/applications/"),
  });
  const contactsCount = () => page.locator("[data-slot=list-toolbar] [aria-live=polite]").textContent();
  await flow(session, "type in list search (Contacts, 'an')", {
    setup: async () => {
      await goto(session, "/contacts");
      await page.getByRole("textbox", { name: "Search" }).click();
      await page.evaluate(async (before) => (window.__before = before), await contactsCount());
    },
    act: () => page.keyboard.type("an", { delay: 150 }),
    done: `(flow) => document.querySelector("[data-slot=list-toolbar] [aria-live=polite]")?.textContent !== window.__before && flow.lastMutation !== null && performance.now() - flow.lastMutation > 300`,
    watch: "[data-slot=table-frame]",
    settle: true,
  });
  const openCommandMenu = async () => {
    await page.keyboard.press("Control+k");
    await page.getByRole("combobox", { name: "Search or Create" }).waitFor();
  };
  await flow(session, "open Search or Create", {
    setup: () => goto(session, "/contacts"),
    act: openCommandMenu,
    done: `(flow) => document.querySelector("[role=dialog] [role=combobox]") !== null && performance.now() - flow.t0 > 500`,
  });
  await flow(session, "type in Search or Create ('an', 50 ms a key)", {
    setup: async () => {
      await goto(session, "/contacts");
      await openCommandMenu();
    },
    act: () => page.keyboard.type("an", { delay: 50 }),
    done: `(flow, perf) => ${answered("GET", "/api/search")}(flow, perf) && flow.lastMutation !== null && performance.now() - flow.lastMutation > 300`,
    watch: "[role=dialog]",
    settle: true,
  });
  await flow(session, "sort (Contacts by Email)", {
    setup: () => display(session, "/contacts", "sort", "Email"),
    act: () => tap(displayChoice(page, "Email")),
    done: settled,
    watch: "[data-slot=table-frame]",
    settle: true,
  });
  await flow(session, "group (Contacts by Kind)", {
    setup: () => display(session, "/contacts", "group", "Kind"),
    act: () => tap(displayChoice(page, "Kind")),
    done: settled,
    watch: "[data-slot=table-frame]",
    settle: true,
  });
  await flow(session, "filter (Contacts, Kind is Recruiter)", {
    setup: async () => {
      await goto(session, "/contacts");
      await tap(page.getByRole("button", { name: "Filter", exact: true }));
      await tap(page.getByRole("option", { name: "Kind", exact: true }));
      await page.getByRole("option", { name: "Recruiter" }).waitFor();
      await page.waitForTimeout(400);
    },
    act: () => tap(page.getByRole("option", { name: "Recruiter" })),
    done: settled,
    watch: "[data-slot=table-frame]",
    settle: true,
  });
  await flow(session, "group (Interactions by Contacts)", {
    setup: () => display(session, "/interactions", "group", "Contacts"),
    act: () => tap(displayChoice(page, "Contacts")),
    done: settled,
    watch: "[data-slot=table-frame]",
    settle: true,
  });
  await flow(session, "filter (Interactions, Contacts is one Contact)", {
    setup: async () => {
      await goto(session, "/interactions");
      await tap(page.getByRole("button", { name: "Filter", exact: true }));
      await tap(page.getByRole("option", { name: "Contacts", exact: true }));
      await page.getByRole("option", { name: busyContact, exact: true }).first().waitFor();
      await page.waitForTimeout(400);
    },
    act: () => tap(page.getByRole("option", { name: busyContact, exact: true }).first()),
    done: settled,
    watch: "[data-slot=table-frame]",
    settle: true,
  });
  await flow(session, "group (Applications by Organization)", {
    setup: () => display(session, "/applications", "group", "Organization"),
    act: () => tap(displayChoice(page, "Organization")),
    done: settled,
    watch: "[data-slot=table-frame]",
    settle: true,
  });
  await flow(session, "switch view (Applications, By stage)", {
    setup: () => goto(session, "/applications"),
    act: () => tap(page.getByRole("tab", { name: "By stage" })),
    done: settled,
    watch: "[data-slot=table-frame]",
    settle: true,
  });
  await flow(session, "select a row (Applications)", {
    setup: () => goto(session, "/applications"),
    act: () => tap(page.locator("[data-select=row]").nth(0)),
    done: `() => !!document.querySelector("[data-slot=bulk-bar]")`,
  });
  await flow(session, "bulk action: 3 rows Move to stage Offer", {
    setup: async (i) => {
      await goto(session, "/applications");
      for (const n of [0, 1, 2]) await tap(page.locator("[data-select=row]").nth(n + i * 3));
      await tap(page.locator("[data-slot=bulk-bar]").getByRole("button", { name: "Move to stage" }));
      await page.getByRole("option", { name: "Offer", exact: true }).waitFor();
      await page.waitForTimeout(400);
    },
    act: () => tap(page.getByRole("option", { name: "Offer", exact: true })),
    done: answered("PATCH", "/api/entities/applications"),
  });
  await flow(session, "open Settings (More > Settings)", {
    phoneOnly: true,
    setup: async () => {
      await goto(session, "/applications");
      await tap(page.getByRole("button", { name: "More", exact: true }));
      await page.locator("[role=dialog] a[href='/settings/general']").waitFor();
      await page.waitForTimeout(400);
    },
    act: () => tap(page.locator("[role=dialog] a[href='/settings/general']")),
    done: readyAt("/settings/general"),
  });
  await flow(session, "open the Dashboard from the Pipeline (Applications loaded before)", {
    setup: () => goto(session, "/pipeline"),
    act: () => tap(page.locator("a[href='/']").filter({ visible: true }).first()),
    done: readyAt("/"),
  });
  await flow(session, "switch segment (Notes, All to Reminders)", {
    setup: () => goto(session, "/notes"),
    act: () => tap(page.locator("[data-slot=segmented-choice]", { hasText: "Reminders" })),
    done: settled,
    watch: "main",
    settle: true,
  });
  await flow(session, "type in search (Notes, 'offer')", {
    setup: async () => {
      await goto(session, "/notes");
      await page.getByRole("textbox", { name: "Search" }).click();
    },
    act: () => page.keyboard.type("offer", { delay: 150 }),
    done: settled,
    watch: "main",
    settle: true,
  });
  await flow(session, "Fields & lists (Organizations > Applications tab)", {
    setup: () => goto(session, "/fields/organizations"),
    act: () => tap(page.locator("main a[href='/fields/applications']").first()),
    done: readyAt("/fields/applications"),
  });
  const now = Date.now();
  const block = (await getJson("/api/entities/blocks")).sort((a, b) => Math.abs(Date.parse(a.values.start.at) - now) - Math.abs(Date.parse(b.values.start.at) - now))[0];
  if (block) await visit(`/calendar?day=${block.values.start.at.slice(0, 10)}&block=${block.id}`);
  await flow(session, "calendar: move a Block (start time, Enter)", {
    setup: () =>
      page.locator("input[name=blocks-start]").evaluate((input) => {
        const clock = input.value === "07:00" ? "07:30" : "07:00";
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, clock);
        input.dispatchEvent(new Event("input", { bubbles: true }));
        input.focus();
      }),
    act: () => page.keyboard.press("Enter"),
    done: answered("PATCH", "/api/entities/blocks/"),
  });
  const series = (await getJson("/api/entities/blocks")).find((each) => each.values.series === null && each.values.start.repeat === "weekly");
  if (series) {
    const first = Date.parse(series.values.start.at);
    const weeks = Math.max(3, Math.ceil((now - first) / (7 * 86_400_000)));
    const on = new Date(first + weeks * 7 * 86_400_000).toISOString().slice(0, 10);
    await visit(`/calendar?day=${on}&block=${series.id}&on=${on}`);
    await flow(session, "calendar: move one day of a repeating Block (start time, Enter)", {
      setup: () =>
        page.locator("input[name=blocks-start]").evaluate((input) => {
          const clock = input.value === "07:00" ? "07:30" : "07:00";
          Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, clock);
          input.dispatchEvent(new Event("input", { bubbles: true }));
          input.focus();
        }),
      act: () => page.keyboard.press("Enter"),
      done: answered("PATCH", "/days/"),
    });
  }
  await session.close();
}

const probeKeys = [
  "scrolledPx",
  "frameMedian",
  "frameP95",
  "frameWorst",
  "over16",
  "over50",
  "frames",
  "keyMedian",
  "keyP95",
  "keyWorst",
  "keys",
  "inpMs",
  "answerMs",
  "loafCount",
  "loafBlockingMs",
  "loafWorstMs",
  "longTaskMs",
  "apiCalls",
  "windowMs",
];

function summarizeProbe(all) {
  const samples = all.filter((s) => !s.failed);
  const failed = all.filter((s) => s.failed);
  const result = { n: samples.length, spread: {} };
  if (failed.length) Object.assign(result, { failed: failed.length, failedAfterMs: Math.max(...failed.map((s) => s.failedAfterMs)), failure: failed[0].failed });
  const fix = (key, value) => (key.startsWith("over") ? Math.round(value * 1000) / 1000 : Math.round(value * 10) / 10);
  for (const key of probeKeys) {
    const values = samples.map((s) => s[key]).filter((v) => typeof v === "number");
    if (!values.length) continue;
    result[key] = fix(key, median(values));
    result.spread[key] = [fix(key, Math.min(...values)), fix(key, Math.max(...values))];
  }
  result.worstScript = samples.toSorted((a, b) => b.loafWorstMs - a.loafWorstMs)[0]?.worstScript ?? null;
  return result;
}

async function probe(session, name, { setup, act, answer = null, typing = false, skip = null }) {
  if (!wantProbe(name)) return;
  if (skip) {
    results.probes.push({ probe: name, skipped: skip });
    console.log(`${name.padEnd(64)} skipped: ${skip}`);
    return;
  }
  const { page, net } = session;
  const samples = [];
  for (let i = -1; i < RUNS; i++) {
    const started = Date.now();
    try {
      await setup(i);
      await quiet();
      await net.idle(300, 15000);
      await page.evaluate(() => window.gc?.());
      await page.waitForTimeout(300);
      await page.evaluate(([source, selector, typing]) => window.__perf.probeStart(source, selector, typing), [answer && settled, answer, typing]);
      const extra = await act(i);
      if (answer) await page.waitForFunction(() => window.__perf.flow?.doneAt !== null, null, { timeout: readyLimit, polling: 50 });
      const sample = await page.evaluate(() => window.__perf.probeStop());
      if (i >= 0) samples.push({ ...sample, ...extra });
    } catch (error) {
      samples.push(failure(error, started));
      results.errors.push(`${name} run ${i < 0 ? "warm-up" : i}: ${error.message.split("\n")[0]}`);
      await page.evaluate(() => window.__perf?.probeStop()).catch(() => {});
      if (stuck(error)) {
        await apiFree();
        break;
      }
    }
  }
  const entry = { probe: name, ...summarizeProbe(samples), load: load() };
  results.probes.push(entry);
  const v = (key, unit = "") => (entry[key] === undefined ? "-" : `${key.startsWith("over") ? Math.round(entry[key] * 100) : entry[key]}${unit}`);
  console.log(
    `${name.padEnd(64)} frames ${v("frameMedian")}/${v("frameP95")}/${v("frameWorst")} ms  >16.7 ${v("over16", "%")} >50 ${v("over50", "%")}  keys ${v("keyMedian")}/${v("keyP95")} ms  answer ${v("answerMs")} ms  LoAF blocking ${v("loafBlockingMs")} ms${entry.failed ? `  failed ${entry.failed}` : ""}`,
  );
  writeFileSync(out, JSON.stringify(results, null, 2));
}

if (probesWanted) {
  const session = await open({ probes: true });
  const { page, net } = session;
  const tap = (locator) => locator.click();
  const { bigOrg, busyContact } = await picks();
  const at = async (path) => {
    if (new URL(page.url()).pathname !== path) await goto(session, path);
  };
  const top = async (selector) => {
    await page.evaluate((selector) => {
      scrollTo(0, 0);
      for (const el of document.querySelectorAll(`${selector}, ${selector} *`)) if (el.scrollTop) el.scrollTop = 0;
    }, selector);
    await page.waitForTimeout(500);
  };
  const calm = () =>
    page.evaluate(
      () =>
        new Promise((resolve) => {
          const started = performance.now();
          const check = () =>
            document.getAnimations().every((a) => a.playState !== "running" || a.effect?.getTiming().iterations === Number.POSITIVE_INFINITY) || performance.now() - started > 3000
              ? resolve()
              : setTimeout(check, 16);
          check();
        }),
    );
  const scroll = async (selector, distance, wholePage = false) => {
    const target = await page.evaluate(
      ([selector, wholePage]) => {
        const root = document.querySelector(selector);
        if (!root) throw new Error(`nothing matches ${selector}`);
        const room = (el) => el.scrollHeight - el.clientHeight - el.scrollTop;
        const scrolls = (el) => /(auto|scroll)/.test(getComputedStyle(el).overflowY) && room(el) > 10;
        const el = (!wholePage && [root, ...root.querySelectorAll("*")].filter(scrolls).sort((a, b) => room(b) - room(a))[0]) || document.scrollingElement;
        window.__perfScroller = el;
        const box = (el === document.scrollingElement ? root : el).getBoundingClientRect();
        const [left, right, top, bottom] = [Math.max(box.left, 0), Math.min(box.right, innerWidth), Math.max(box.top, 0), Math.min(box.bottom, innerHeight)];
        return { x: Math.round((left + right) / 2), y: Math.round((top + bottom) / 2), top: Math.round(top), bottom: Math.round(bottom), room: room(el), from: el.scrollTop };
      },
      [selector, wholePage],
    );
    const wanted = Math.min(distance, target.room);
    if (desktop) {
      await net.cdp.send("Input.synthesizeScrollGesture", { x: target.x, y: target.y, yDistance: -wanted, speed: 1500, gestureSourceType: "mouse" });
    } else {
      const length = Math.min(600, target.bottom - target.top - 40);
      if (length < 100) throw new Error(`${selector} shows only ${target.bottom - target.top} px to swipe in`);
      for (let swiped = 0; swiped < wanted; swiped += length) {
        const start = target.bottom - 20;
        await net.cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: target.x, y: start }] });
        for (let moved = 25; moved <= length; moved += 25) {
          await net.cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: target.x, y: start - moved }] });
          await page.waitForTimeout(16);
        }
        await page.waitForTimeout(100);
        await net.cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      }
    }
    return { scrolledPx: (await page.evaluate(() => window.__perfScroller.scrollTop)) - target.from };
  };
  const longest = () =>
    page.evaluate(() => {
      const columns = [...document.querySelectorAll("main [data-slot=kanban-column]")];
      const room = (column) => Math.max(0, ...[...column.querySelectorAll("*")].map((el) => el.scrollHeight - el.clientHeight));
      for (const column of columns) column.removeAttribute("data-perf-target");
      const column = columns.sort((a, b) => room(b) - room(a))[0];
      column.setAttribute("data-perf-target", "");
      column.scrollIntoView({ block: "nearest", inline: "start" });
    });

  await probe(session, "list: scroll (Applications)", {
    setup: async () => {
      await at("/applications");
      await top("main");
    },
    act: () => scroll("main", 6000),
  });
  await probe(session, "list: type in search (Applications)", {
    typing: true,
    setup: async () => {
      await goto(session, "/applications");
      const box = page.getByRole("textbox", { name: "Search" });
      await box.click();
      await box.fill("");
      await page.waitForTimeout(500);
    },
    act: async () => {
      await page.keyboard.type("engineer", { delay: 150 });
      await page.waitForTimeout(500);
    },
  });
  await probe(session, "list: open and close the Display menu (Applications)", {
    setup: () => at("/applications"),
    act: async () => {
      await tap(displayButton(page));
      await displayBox(page, "sort").waitFor();
      await calm();
      await page.keyboard.press("Escape");
      await displayBox(page, "sort").waitFor({ state: "hidden" });
      await calm();
    },
  });
  await probe(session, "list: filter (Applications, Stage is Interviewing)", {
    setup: async () => {
      await goto(session, "/applications");
      await tap(page.getByRole("button", { name: "Filter", exact: true }));
      await tap(page.getByRole("option", { name: "Stage", exact: true }));
      await page.getByRole("option", { name: "Interviewing", exact: true }).waitFor();
      await page.waitForTimeout(400);
    },
    act: () => tap(page.getByRole("option", { name: "Interviewing", exact: true })),
    answer: "main",
  });
  await probe(session, "list: sort (Applications by Organization)", {
    setup: () => display(session, "/applications", "sort", "Organization"),
    act: () => tap(displayChoice(page, "Organization")),
    answer: "main",
  });
  await probe(session, "board: scroll the longest column (Pipeline)", {
    setup: async () => {
      await at("/pipeline");
      await longest();
      await top("[data-perf-target]");
    },
    act: () => scroll("[data-perf-target]", 4000),
  });
  await probe(session, "board: drag a card across two columns, then Escape (Pipeline)", {
    skip: desktop ? null : "the board has no touch drag (MouseSensor only)",
    setup: async () => {
      await at("/pipeline");
      await top("main");
    },
    act: async () => {
      const columns = page.locator("main [data-slot=kanban-column]");
      const from = await columns.nth(0).locator("[data-slot=kanban-card]").first().boundingBox();
      const to = await columns.nth(2).boundingBox();
      const [x0, y0, x1, y1] = [from.x + from.width / 2, from.y + Math.min(from.height / 2, 20), to.x + to.width / 2, to.y + to.height / 3];
      await page.mouse.move(x0, y0);
      await page.mouse.down();
      for (let step = 1; step <= 60; step++) {
        await page.mouse.move(x0 + ((x1 - x0) * step) / 60, y0 + ((y1 - y0) * step) / 60);
        await page.waitForTimeout(16);
      }
      await page.keyboard.press("Escape");
      await page.mouse.up();
      await calm();
    },
  });
  await probe(session, "record: scroll (Contact with most Interactions)", {
    setup: async () => {
      await at(`/contacts/${busyContact}`);
      await top("main");
    },
    act: () => scroll("main", 4000),
  });
  await probe(session, "record: type in a field (Contact email)", {
    typing: true,
    setup: async () => {
      await at(`/contacts/${busyContact}`);
      const field = page.locator("textarea[name=contacts-email]");
      await field.click();
      await field.fill("");
      await page.waitForTimeout(500);
    },
    act: async () => {
      await page.keyboard.type("perf.typing@example.com", { delay: 150 });
      await page.waitForTimeout(500);
    },
  });
  await probe(session, "record: open and close a menu and a dialog (Organization, More Actions > Delete > Cancel)", {
    setup: () => at(`/organizations/${bigOrg}`),
    act: async () => {
      await tap(page.getByRole("button", { name: "More Actions", exact: true }).first());
      const remove = page.getByRole("menuitem", { name: "Delete Organization", exact: true });
      await remove.waitFor();
      await calm();
      await tap(remove);
      const dialog = page.getByRole("alertdialog");
      await dialog.waitFor();
      await calm();
      await tap(dialog.getByRole("button", { name: "Cancel", exact: true }));
      await dialog.waitFor({ state: "hidden" });
      await calm();
    },
  });
  await probe(session, "list: scroll (Notes cards)", {
    setup: async () => {
      await at("/notes");
      await top("main");
    },
    act: () => scroll("main", 6000),
  });
  await probe(session, "dashboard: scroll", {
    skip: desktop ? "nothing to scroll" : null,
    setup: async () => {
      await at("/");
      await top("main");
    },
    act: () => scroll("main", 3000, true),
  });
  await session.close();
}

results.loadAtEnd = load();
results.samplesTakenUnderLoad = loadedSamples;
results.maxLoad = maxLoad;
writeFileSync(out, JSON.stringify(results, null, 2));
if (results.errors.length) console.log(`\n${results.errors.length} errors:\n${results.errors.join("\n")}`);
