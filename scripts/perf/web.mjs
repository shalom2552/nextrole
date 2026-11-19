// Web measure on the perf instance: every screen cold and warm, then the main flows, under the phone profile (412x915,
// CPU 6x slower, Slow 4G: 150 ms round trip, 1.6 Mbps down, 750 kbps up), median of 5. "desktop" as the third
// argument runs the screens at 1440x900 without throttling, for sanity only.
// Run: scripts/perf/perf.sh web <s|l> <out.json> [screens | flows | flows:<name part> | /<path part> | desktop]
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium, devices } from "playwright";

const [size, out, only = ""] = process.argv.slice(2);
const BASE = "http://nextrole-perf-web:5174";
// Fewer runs (PERF_RUNS) only where a size makes 5 too slow; the report says how many each median took.
const RUNS = Number(process.env.PERF_RUNS || 5);
const desktop = only === "desktop";
const profile = desktop
  ? { viewport: { width: 1440, height: 900 } }
  : { viewport: { width: 412, height: 915 }, deviceScaleFactor: devices["Pixel 7"].deviceScaleFactor, isMobile: true, hasTouch: true, userAgent: devices["Pixel 7"].userAgent };
// PERF_THROTTLE=0 keeps the phone layout (flows need it) without throttling, for request counts only.
const throttling = desktop || process.env.PERF_THROTTLE === "0" ? null : { cpu: 6, latency: 150, down: (1.6 * 1e6) / 8, up: (750 * 1e3) / 8 };

// Runs in every page before its own scripts. A screen is ready when its real content is on screen: rows, a record with
// its details, a config page, and no skeleton or busy control left anywhere in it.
function instrument() {
  const perf = { longtasks: [], events: [], fetches: [], readyAt: null, flow: null };
  window.__perf = perf;
  try {
    new PerformanceObserver((list) => perf.longtasks.push(...list.getEntries().map((e) => ({ start: e.startTime, duration: e.duration })))).observe({ type: "longtask", buffered: true });
  } catch {}
  try {
    new PerformanceObserver((list) =>
      perf.events.push(...list.getEntries().filter((e) => e.interactionId).map((e) => ({ name: e.name, start: e.startTime, duration: e.duration }))),
    ).observe({ type: "event", durationThreshold: 16, buffered: true });
  } catch {}
  const lists = /^\/(applications|contacts|organizations)$/;
  const record = /^\/(applications|contacts|organizations)\/(?!new$)[^/]+$/;
  perf.ready = () => {
    const main = document.querySelector("main");
    if (!main) return false;
    if (document.querySelector("main [data-slot=skeleton], main [aria-busy=true], [role=dialog] [data-slot=skeleton], [role=dialog] [aria-busy=true]")) return false;
    const path = location.pathname;
    if (lists.test(path)) return !!main.querySelector("[data-slot=stacked-row], [data-slot=table-frame] tbody tr");
    if (/^\/fields\/[^/]+\/[^/]+$/.test(path)) return !!document.querySelector("[role=dialog], [data-slot=side-panel]");
    if (record.test(path)) return !!main.querySelector("[data-slot=record-header]") && !!main.querySelector("[data-slot=record-properties]");
    if (path.endsWith("/new")) return !!main.querySelector("[data-slot=record-header]");
    if (/^\/(settings|fields)/.test(path)) return !!main.querySelector("[data-slot=config-page]");
    return !!main.querySelector("h1") && main.textContent.trim().length > 20;
  };
  const check = () => {
    if (perf.readyAt === null && perf.ready()) {
      perf.readyAt = -1;
      // The DOM is counted in the ready frame: a dev page can reload itself after ready (new dependencies optimized, a
      // service worker update), and a later count read the next document's shell (76 elements on full lists).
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
  // A flow: `done` (source of a function) says when the flow's result is on screen. The clock starts at the first
  // input event after arming (its hardware timestamp), so the click's own handling counts.
  perf.arm = (doneSource, watch) => {
    const flow = { t0: null, doneAt: null, pending: false, lastMutation: null, watch, fetchFrom: perf.fetches.length };
    flow.done = new Function("flow", "perf", `return (${doneSource})(flow, perf)`).bind(null, flow, perf);
    perf.flow = flow;
    const timer = setInterval(() => (flow.doneAt === null ? check() : clearInterval(timer)), 25);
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

// Other work on the host (tests, another browser) slows a CPU-throttled page several times over. Each sample waits for
// the 1-minute load average to fall under PERF_MAX_LOAD (default 4; this run itself adds about 1.5), for up to 20
// minutes; a sample taken anyway is counted in samplesTakenUnderLoad.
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

async function open() {
  const dir = mkdtempSync(join(tmpdir(), "perf-"));
  const context = await chromium.launchPersistentContext(dir, {
    channel: "chromium",
    ...profile,
    args: [`--unsafely-treat-insecure-origin-as-secure=${BASE}`],
  });
  await context.addInitScript(instrument);
  const page = context.pages()[0] ?? (await context.newPage());
  page.setDefaultTimeout(60000);
  const net = await watchNetwork(context, page);
  const close = async () => {
    await context.close();
    rmSync(dir, { recursive: true, force: true });
  };
  return { context, page, net, close };
}

// Requests and bytes over the wire as Chrome's network stack sees them, through CDP, with the throttling on the same
// session.
async function watchNetwork(context, page) {
  const cdp = await context.newCDPSession(page);
  await cdp.send("Network.enable");
  if (throttling) {
    await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: throttling.latency, downloadThroughput: throttling.down, uploadThroughput: throttling.up });
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: throttling.cpu });
  }
  const net = { requests: [], inflight: new Map(), lastActivity: Date.now() };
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
      largest: wire.toSorted((a, b) => b.bytes - a.bytes).slice(0, 5).map((r) => `${Math.round(r.bytes / 1024)} KiB ${new URL(r.url).pathname}`),
    };
  };
  return net;
}

// A screen that never gets ready fails its sample after this long (PERF_READY_MS, default 3 minutes).
const readyLimit = Number(process.env.PERF_READY_MS || 180000);

async function loadScreen(session, path) {
  const { page, net } = session;
  net.reset();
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
      // When each api read started and ended, so chains (a read that waits for another) show.
      apiTimeline: p.fetches.filter((f) => f.url.includes("/api/")).map((f) => `${Math.round(f.start)}-${Math.round(f.end ?? -1)} ${f.method} ${f.url.replace(location.origin, "")}`),
    };
  }, origin);
  return { ...perf, ...net.summary() };
}

function summarize(samples) {
  const keys = ["readyMs", "longTaskMs", "blockingMs", "requests", "overWire", "bytes", "notModified", "fromServiceWorker", "fromCache", "domNodes", "ms", "settledMs", "inpMs", "apiCalls"];
  const result = { n: samples.length };
  for (const key of keys) if (samples.some((s) => typeof s[key] === "number")) result[key] = round(median(samples.map((s) => s[key])));
  const times = samples.map((s) => s.readyMs ?? s.ms).filter((v) => typeof v === "number");
  if (times.length) Object.assign(result, { min: round(Math.min(...times)), max: round(Math.max(...times)) });
  result.apiOnce = samples.at(-1)?.api;
  result.largest = samples.at(-1)?.largest;
  result.apiTimeline = samples.at(-1)?.apiTimeline;
  return result;
}

async function getJson(path) {
  const response = await fetch(BASE + path);
  if (!response.ok) throw new Error(`${path}: ${response.status}`);
  return response.json();
}

async function screens() {
  const apps = await getJson("/api/entities/applications");
  const byOrg = new Map();
  for (const a of apps) byOrg.set(a.values.organization, (byOrg.get(a.values.organization) ?? 0) + 1);
  const bigOrg = [...byOrg].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0][0];
  const app = apps.find((a) => a.values.organization === bigOrg);
  const contact = (await getJson("/api/entities/contacts"))[0];
  const listId = (await getJson("/api/option-lists"))[0]?.id;
  const field = (await getJson("/api/custom-fields"))[0];
  // Settings and Fields & lists sections from the source of their nav, as ui-check reads them from the rail.
  const settingsSections = [...readFileSync("/app/apps/web/src/settings/layout.ts", "utf8").matchAll(/id: "([a-z-]+)"/g)].map((m) => `/settings/${m[1]}`);
  const fieldsSections = ["/fields/organizations", "/fields/contacts", "/fields/applications", "/fields/stages", "/fields/lists", "/fields/colors", "/fields/built-in"];
  return [
    { path: "/", label: "/ (startup, Dashboard)" },
    { path: "/calendar" },
    { path: "/pipeline" },
    { path: "/organizations" },
    { path: `/organizations/${bigOrg}`, label: "/organizations/:id (most applications)" },
    { path: "/organizations/new" },
    { path: "/contacts" },
    { path: `/contacts/${contact.id}`, label: "/contacts/:id" },
    { path: "/contacts/new" },
    { path: "/applications" },
    { path: `/applications/${app.id}`, label: "/applications/:id" },
    { path: "/applications/new" },
    ...settingsSections.map((path) => ({ path })),
    ...fieldsSections.map((path) => ({ path })),
    ...(listId ? [{ path: `/fields/lists/${listId}`, label: "/fields/lists/:id (list sheet)" }] : []),
    ...(field ? [{ path: `/fields/${field.entityType}/${field.id}`, label: `/fields/${field.entityType}/:id (field sheet)` }] : []),
  ];
}

const results = { measure: "web", size, profile: desktop ? "desktop 1440x900, no throttling" : throttling ? "phone 412x915, CPU 6x, Slow 4G" : "phone 412x915, no throttling", base: BASE, runs: RUNS, screens: [], flows: [], errors: [] };
const load = () => readFileSync("/proc/loadavg", "utf8").trim();
results.loadAtStart = load();
const mode = (await (await fetch(`${BASE}/`)).text()).includes("/@vite/client") ? "dev" : "prod";
results.build = mode;
// Several filters may be given comma-separated: "flows:<name part>" picks flows, any other a screen ("=<label>" exactly).
const filters = only.split(",");
const flowFilters = filters.filter((f) => f.startsWith("flows")).map((f) => f.replace(/^flows:?/, ""));
const screenFilters = filters.filter((f) => !f.startsWith("flows"));
const screensWanted = only === "" || screenFilters.length > 0;
const flowsWanted = only === "" || flowFilters.length > 0;
const matches = (label, list) => list.some((f) => ["", "desktop", "screens"].includes(f) || (f.startsWith("=") ? label === f.slice(1) : label.includes(f)));
const want = (label) => only === "" || matches(label, flowFilters);
const wantScreen = (label) => only === "" || matches(label, screenFilters);

// Cold loads (a fresh profile each) for every screen on a production build. On the dev server every screen loads the
// same module graph (no route is split off), about 2 minutes each under the profile, so dev cold loads cover the
// startup screen, a list and a record only.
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
      try {
        samples.push(await loadScreen(session, screen.path));
      } catch (error) {
        results.errors.push(`${label} cold run ${i}: ${error.message.split("\n")[0]}`);
      } finally {
        await session.close();
      }
    }
    cold.set(label, summarize(samples));
  }
  // Warm: one profile that has opened the app before (service worker ready, HTTP cache filled), each screen loaded
  // RUNS times as the app reopened on it.
  const session = await open();
  await loadScreen(session, "/");
  await session.page.evaluate(() => Promise.race([navigator.serviceWorker?.ready, new Promise((r) => setTimeout(r, 15000))]));
  for (const screen of all) {
    const label = screen.label ?? screen.path;
    const samples = [];
    for (let i = 0; i < RUNS; i++) {
      await quiet();
      try {
        samples.push(await loadScreen(session, screen.path));
      } catch (error) {
        results.errors.push(`${label} warm run ${i}: ${error.message.split("\n")[0]}`);
      }
    }
    const entry = { screen: label, cold: cold.get(label) ?? null, warm: summarize(samples), load: load() };
    results.screens.push(entry);
    const c = entry.cold ?? {};
    const kib = (n) => String(Math.round((n ?? 0) / 1024)).padStart(6);
    console.log(
      `${label.padEnd(44)} cold ${String(c.readyMs ?? "-").padStart(6)} ms ${String(c.overWire ?? "-").padStart(4)} req ${kib(c.bytes)} KiB  warm ${String(entry.warm.readyMs).padStart(6)} ms ${String(entry.warm.overWire).padStart(4)} req ${kib(entry.warm.bytes)} KiB  api ${entry.warm.apiOnce?.length}  dom ${entry.warm.domNodes}`,
    );
    writeFileSync(out, JSON.stringify(results, null, 2));
  }
  await session.close();
}

// One flow: `setup` runs unmeasured before each run; `act` does the input; `done` says when its result is on screen.
// `watch` (a selector) makes `done` able to wait for the DOM under it to settle: flow.lastMutation is its last change.
const readyAt = (path) => `(flow) => location.pathname ${path instanceof RegExp ? `.match(${path})` : `=== ${JSON.stringify(path)}`} && window.__perf.ready()`;
const answered = (method, pathPart) =>
  `(flow, perf) => perf.fetches.slice(flow.fetchFrom).some((f) => f.method === ${JSON.stringify(method)} && f.url.includes(${JSON.stringify(pathPart)}) && f.end !== null)`;
const settled = `(flow) => flow.lastMutation !== null && performance.now() - flow.lastMutation > 500`;

async function flow(session, name, { setup, act, done, watch, runs = RUNS, settle = false }) {
  if (!want(name)) return;
  const { page, net } = session;
  const samples = [];
  for (let i = 0; i < runs; i++) {
    try {
      if (setup) await setup(i);
      await quiet();
      await net.idle(300, 15000);
      net.reset();
      await page.evaluate(([source, selector]) => window.__perf.arm(source, selector), [done, watch ?? null]);
      await act(i);
      await page.waitForFunction(() => window.__perf.flow?.doneAt !== null, null, { timeout: 60000, polling: 50 });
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
      results.errors.push(`${name} run ${i}: ${error.message.split("\n")[0]}`);
      await page
        .evaluate(() => {
          if (window.__perf) window.__perf.flow = null;
        })
        .catch(() => {});
    }
  }
  const entry = { flow: name, ...summarize(samples), first: samples[0] ? round(samples[0].ms) : null, load: load() };
  results.flows.push(entry);
  console.log(`${name.padEnd(52)} ${String(entry.ms).padStart(6)} ms (first ${String(entry.first).padStart(5)})  settled ${String(entry.settledMs).padStart(6)} ms  INP ${String(entry.inpMs).padStart(4)} ms  api ${entry.apiCalls}`);
  writeFileSync(out, JSON.stringify(results, null, 2));
}

async function goto(session, path) {
  await session.page.goto(BASE + path, { waitUntil: "commit" });
  await session.page.waitForFunction(() => window.__perf?.readyAt > 0, null, { timeout: readyLimit, polling: 100 });
  await session.net.idle(500);
}

if (flowsWanted) {
  const session = await open();
  const { page } = session;
  const tap = (locator) => locator.click();
  // Warm the instance: service worker in, caches filled, as a user who has the app open daily.
  await goto(session, "/applications");
  await page.evaluate(() => Promise.race([navigator.serviceWorker?.ready, new Promise((r) => setTimeout(r, 15000))]));
  const contactId = (await getJson("/api/entities/contacts"))[0].id;
  const appIds = (await getJson("/api/entities/applications")).map((a) => a.id);

  await flow(session, "move between lists: More > Contacts (not loaded yet)", {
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
  await goto(session, "/applications");
  await flow(session, "open a record from the Applications list", {
    setup: async () => {
      if (!page.url().endsWith("/applications")) await goto(session, "/applications");
    },
    act: (i) => tap(page.locator("[data-slot=stacked-row] a").nth(i * 3)),
    done: readyAt(/^\/applications\/[^/]+$/),
  });
  await flow(session, "go back to the list (Back)", {
    setup: async (i) => {
      await goto(session, "/applications");
      await tap(page.locator("[data-slot=stacked-row] a").nth(i * 3 + 1));
      await page.waitForFunction(() => /^\/applications\/[^/]+$/.test(location.pathname) && window.__perf.ready());
      await session.net.idle(500);
    },
    act: () => tap(page.getByRole("button", { name: "Back", exact: true })),
    done: readyAt("/applications"),
  });
  await goto(session, `/contacts/${contactId}`);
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
  await goto(session, `/applications/${appIds[0]}`);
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
    act: (i) => tap(page.getByRole("option", { name: i % 2 ? "Screening" : "Interviewing", exact: true })),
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
  const display = async (trigger, option) => {
    await goto(session, "/contacts");
    await tap(page.getByRole("button", { name: "Display", exact: true }));
    await tap(page.locator(`[data-sub-view-row=${trigger}]`));
    await page.getByRole("option", { name: option, exact: true }).waitFor();
    await page.waitForTimeout(400);
  };
  await flow(session, "sort (Contacts by Email)", {
    setup: () => display("sort", "Email"),
    act: () => tap(page.getByRole("option", { name: "Email", exact: true })),
    done: settled,
    watch: "[data-slot=table-frame]",
    settle: true,
  });
  await flow(session, "group (Contacts by Kind)", {
    setup: () => display("group", "Kind"),
    act: () => tap(page.getByRole("option", { name: "Kind", exact: true })),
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
    setup: async () => {
      await goto(session, "/applications");
      await tap(page.getByRole("button", { name: "More", exact: true }));
      await page.locator("[role=dialog] a[href='/settings/general']").waitFor();
      await page.waitForTimeout(400);
    },
    act: () => tap(page.locator("[role=dialog] a[href='/settings/general']")),
    done: readyAt("/settings/general"),
  });
  await flow(session, "Fields & lists (Organizations > Applications tab)", {
    setup: () => goto(session, "/fields/organizations"),
    act: () => tap(page.locator("main a[href='/fields/applications']").first()),
    done: readyAt("/fields/applications"),
  });
  await session.close();
}

results.loadAtEnd = load();
results.samplesTakenUnderLoad = loadedSamples;
results.maxLoad = maxLoad;
writeFileSync(out, JSON.stringify(results, null, 2));
if (results.errors.length) console.log(`\n${results.errors.length} errors:\n${results.errors.join("\n")}`);
