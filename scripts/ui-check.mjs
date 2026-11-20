// Layout check on the live app: measures alignment rules on every page kind at five widths.
// Run: docker compose run --rm browser node scripts/ui-check.mjs [/path-part ...] [360,412,...]
// Exits 1 when it finds an issue. Reads only: every api request other than GET is blocked.
import { chromium } from "playwright";

const BASE = process.env.UI_CHECK_BASE || "http://api:3000";
const TYPES = ["organizations", "contacts", "applications"];
const ALL_WIDTHS = [360, 412, 768, 1024, 1440];
// Tailwind's `md`: below it the app lays out for a phone.
const MD = 768;

const args = process.argv.slice(2);
const pathFilters = args.filter((a) => a.startsWith("/"));
const widthArg = args.find((a) => /^\d+(,\d+)*$/.test(a));
const widths = widthArg ? widthArg.split(",").map(Number) : ALL_WIDTHS;

async function getJson(path) {
  const res = await fetch(`${BASE}${path}`);
  if (!res.ok) throw new Error(`${path}: ${res.status}`);
  return res.json();
}

async function firstId(path) {
  return (await getJson(path))[0]?.id;
}

// Sections in a config page's rail, read once at desktop width so new sections are picked up without editing this file.
async function railLinks(browser, path, prefix) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  let hrefs = [];
  try {
    await page.goto(BASE + path);
    await page.locator("[data-slot=config-page]").waitFor({ timeout: 10000 });
    await settle(page);
    // A page with one section shows no rail; its base path redirects to that section.
    hrefs = await page.evaluate(() => [...document.querySelectorAll("[data-slot=config-page] nav a")].map((a) => a.getAttribute("href")).concat(location.pathname));
  } catch (error) {
    failed.push(`${path} sections, rail not read: ${error.message.split("\n")[0]}`);
  }
  await page.close();
  return [...new Set(hrefs)].filter((h) => h?.startsWith(prefix) && h.split("/").length === 3);
}

async function targets(browser) {
  const list = [];
  for (const type of TYPES) {
    list.push({ path: `/${type}` });
    const id = await firstId(`/api/entities/${type}`);
    if (id) list.push({ path: `/${type}/${id}`, label: `/${type}/:id` });
    else console.log(`note: no ${type} record, record page not checked`);
    list.push({ path: `/${type}/new` });
  }
  for (const path of await railLinks(browser, "/settings", "/settings/")) list.push({ path });
  for (const path of await railLinks(browser, "/fields", "/fields/")) list.push({ path });
  const listId = await firstId("/api/option-lists");
  if (listId) list.push({ path: `/fields/lists/${listId}`, label: "/fields/lists/:id (list sheet)" });
  const field = (await getJson("/api/custom-fields"))[0];
  if (field) list.push({ path: `/fields/${field.entityType}/${field.id}`, label: `/fields/${field.entityType}/:id (field sheet)` });
  list.push({ path: "/fields/lists", label: "/fields/lists (New List dialog)", open: "New List" });
  return list.filter((t) => !pathFilters.length || pathFilters.some((f) => (t.label ?? t.path).includes(f) || t.path.includes(f)));
}

// Runs in the page. Returns [{ rule, what }], `what` already worded for the reader.
function measure() {
  const CONTROL = [
    "button", "a[data-variant]", "[data-slot=list-search]", "[data-slot=line-input]",
    "input:not([type=checkbox]):not([type=radio]):not([type=hidden])", "textarea",
    "[data-slot=select-trigger]", "[data-slot=option-picker-trigger]", "[data-slot=segmented-control]", "[data-slot=view-tabs]",
  ].join(", ");
  const tenths = (n) => Math.round(n * 10) / 10;
  const visible = (e) => {
    const r = e.getBoundingClientRect();
    const s = getComputedStyle(e);
    return r.width > 1 && r.height > 1 && s.visibility !== "hidden" && Number(s.opacity) > 0.05
      && !e.closest("[hidden], .sr-only, [data-slot=sidebar], [data-slot=tab-bar]");
  };
  const controls = [...document.querySelectorAll(CONTROL)].filter((e) => visible(e) && !e.parentElement.closest(CONTROL));
  const ROLE = { BUTTON: "button", A: "link", INPUT: "textbox", TEXTAREA: "textbox", SEARCH: "search" };
  const name = (e) => (e.getAttribute("aria-label") || e.querySelector("input")?.placeholder || e.textContent || e.getAttribute("placeholder") || "")
    .trim().replace(/\s+/g, " ").slice(0, 30);
  const desc = (e) => `${e.getAttribute("role") || ROLE[e.tagName] || e.dataset.slot || e.tagName.toLowerCase()} "${name(e)}"`;
  const kind = (e) => (e.matches("button[data-variant], a[data-variant]") ? "button"
    : e.matches("[data-slot=segmented-control], [data-slot=view-tabs]") ? "segmented"
    : e.matches("button, a") ? "other" : "field");
  const issues = [];
  const add = (rule, what) => issues.push({ rule, what });
  // Controls side by side share one vertical center.
  const sameCenter = (items) => {
    const centers = items.map((i) => i.c);
    const spread = Math.max(...centers) - Math.min(...centers);
    if (spread > 0.5) add("row-center", `${items.map((i) => `${desc(i.e)} center ${tenths(i.c)}`).join(", ")}; off by ${tenths(spread)}px`);
  };

  // Unscrolled left of an element: a tab row scrolled to its current tab would otherwise move the first tab off its edge.
  const restingLeft = (e) => {
    let left = e.getBoundingClientRect().left;
    for (let p = e.parentElement; p; p = p.parentElement) if (p.scrollLeft) left += p.scrollLeft;
    return left;
  };
  const textLeft = (el) => {
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.textContent.trim() ? 1 : 2) });
    const node = walker.nextNode();
    if (!node) return null;
    const range = document.createRange();
    range.selectNodeContents(node);
    return range.getBoundingClientRect().left;
  };
  const innerBox = (e) => {
    const r = e.getBoundingClientRect();
    const s = getComputedStyle(e);
    const left = r.left + e.clientLeft + Number.parseFloat(s.paddingLeft);
    return { left, right: r.left + e.clientLeft + e.clientWidth - Number.parseFloat(s.paddingRight) };
  };

  // Action rows: one vertical center; one height per kind.
  for (const row of document.querySelectorAll("[data-action-row]")) {
    if (!visible(row)) continue;
    const own = controls.filter((e) => row.contains(e) && e.closest("[data-action-row]") === row);
    if (own.length < 2) continue;
    const items = own.map((e) => {
      const r = e.getBoundingClientRect();
      return { e, c: r.top + r.height / 2, h: r.height };
    });
    sameCenter(items);
    for (const controlKind of ["button", "field", "segmented"]) {
      const same = items.filter((i) => kind(i.e) === controlKind);
      const heights = same.map((i) => i.h);
      if (same.length > 1 && Math.max(...heights) - Math.min(...heights) > 0.5) {
        add("row-height", `${controlKind}s ${same.map((i) => `${desc(i.e)} ${tenths(i.h)}px`).join(", ")}`);
      }
    }
  }

  // Any other row: controls that overlap vertically and meet in a flex row or grid at most 3 levels up share a center.
  const nearestCommon = (a, b) => {
    const up = [];
    for (let p = a.parentElement, i = 1; p && i <= 3; p = p.parentElement, i++) up.push(p);
    for (let p = b.parentElement, i = 1; p && i <= 3; p = p.parentElement, i++) if (up.includes(p)) return p;
    return null;
  };
  const isRow = (p) => {
    const s = getComputedStyle(p);
    return (s.display.includes("flex") && s.flexDirection.startsWith("row")) || s.display.includes("grid");
  };
  const rows = new Map();
  for (const a of controls) {
    const ra = a.getBoundingClientRect();
    for (const b of controls) {
      if (a === b) continue;
      const actionRow = a.closest("[data-action-row]");
      if (actionRow && actionRow === b.closest("[data-action-row]")) continue;
      const rb = b.getBoundingClientRect();
      if (Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top) < Math.min(ra.height, rb.height) * 0.5) continue;
      const p = nearestCommon(a, b);
      if (!p || !isRow(p)) continue;
      if (!rows.has(p)) rows.set(p, new Set());
      rows.get(p).add(a).add(b);
    }
  }
  for (const set of rows.values()) {
    sameCenter(
      [...set].map((e) => {
        const r = e.getBoundingClientRect();
        return { e, c: r.top + r.height / 2 };
      }),
    );
  }

  // Icon buttons: the glyph centered in its box.
  for (const b of controls.filter((e) => e.matches("[data-size^=icon]"))) {
    const svg = b.querySelector("svg");
    if (!svg || b.children.length > 1) continue;
    const rb = b.getBoundingClientRect();
    const rs = svg.getBoundingClientRect();
    const dx = rs.left + rs.width / 2 - (rb.left + rb.width / 2);
    const dy = rs.top + rs.height / 2 - (rb.top + rb.height / 2);
    if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5) add("icon-center", `${desc(b)} glyph off by x ${tenths(dx)}px, y ${tenths(dy)}px`);
  }

  // Clipping: by the viewport (unless inside a sideways scroller), or by the nearest ancestor that clips without scrolling.
  for (const e of controls) {
    const r = e.getBoundingClientRect();
    if (r.right > innerWidth + 0.5 || r.left < -0.5) {
      let scroller = false;
      for (let p = e.parentElement; p && !scroller; p = p.parentElement) scroller = /(auto|scroll)/.test(getComputedStyle(p).overflowX);
      if (!scroller) add("clip-viewport", `${desc(e)} spans ${tenths(r.left)} to ${tenths(r.right)}, viewport is ${innerWidth}`);
      continue;
    }
    for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) {
      const s = getComputedStyle(p);
      if (s.overflowX === "visible" && s.overflowY === "visible") continue;
      if (/(auto|scroll)/.test(s.overflowX + s.overflowY)) break;
      const pr = p.getBoundingClientRect();
      const over = Math.max(r.right - pr.right, pr.left - r.left, r.bottom - pr.bottom, pr.top - r.top);
      if (over > 0.5) add("clip-parent", `${desc(e)} cut by ${p.dataset.slot ?? p.tagName.toLowerCase()} by ${tenths(over)}px`);
      break;
    }
  }

  const scrollWidth = document.documentElement.scrollWidth;
  if (scrollWidth > innerWidth) add("page-scroll-x", `page is ${scrollWidth}px wide in a ${innerWidth}px viewport`);

  // Page edge: the bar's first glyph or text against the first column's.
  const header = document.querySelector("main header, [data-slot=sidebar-inset] header");
  if (header) {
    const back = header.querySelector("button svg");
    const title = header.querySelector("h1, nav");
    const bar = back ? back.getBoundingClientRect().left : title ? textLeft(title) : null;
    const toolbar = document.querySelector("[data-slot=list-toolbar]");
    // As a rail beside the panel its icons sit under the bar's first glyph; as a row of tabs above the panel the tabs'
    // fill starts on the panel's edge, which is the bar's.
    const navLink = document.querySelector("[data-slot=config-page] [data-slot=page-nav-link]");
    const navStart = navLink && (getComputedStyle(navLink.closest("ul")).flexDirection === "column" ? navLink.querySelector("svg") : navLink);
    const recordColumn = document.querySelector("main .max-w-record-main");
    let content = null;
    let what = "";
    if (toolbar) [content, what] = [toolbar.getBoundingClientRect().left, "list toolbar"];
    else if (navStart) [content, what] = [restingLeft(navStart), "config nav's first item"];
    else if (recordColumn) [content, what] = [innerBox(recordColumn).left, "record column"];
    if (bar !== null && content !== null && Math.abs(bar - content) > 0.5) {
      add("page-edge", `bar starts at ${tenths(bar)}, ${what} at ${tenths(content)}; off by ${tenths(bar - content)}px`);
    }
  }

  // Dialog and sheet footers: the last control ends on the body's right edge.
  for (const surface of document.querySelectorAll("[role=dialog], [data-slot=side-panel]")) {
    if (!visible(surface)) continue;
    for (const foot of surface.querySelectorAll("[data-action-row]")) {
      const body = foot.previousElementSibling;
      const last = controls.filter((e) => foot.contains(e)).at(-1);
      if (!body || !last || !visible(body)) continue;
      const bodyRight = innerBox(body).right;
      const right = last.getBoundingClientRect().right;
      if (Math.abs(right - bodyRight) > 0.5) {
        add("dialog-edge", `footer's last ${desc(last)} ends at ${tenths(right)}, body text edge at ${tenths(bodyRight)}; off by ${tenths(right - bodyRight)}px`);
      }
    }
  }
  return issues;
}

async function settle(page) {
  await page.waitForLoadState("networkidle", { timeout: 5000 }).catch(() => {});
  await page
    .waitForFunction(
      // Scroll-driven and endless animations never finish; only wait out the time-based ones.
      () => document.getAnimations().every((a) => a.playState !== "running" || a.timeline !== document.timeline || a.effect?.getTiming().iterations === Infinity),
      null,
      { timeout: 3000 },
    )
    .catch(() => {});
  await page.waitForTimeout(150);
}

const browser = await chromium.launch();
const started = Date.now();
const failed = [];
const pages = await targets(browser);
const found = [];
const blocked = new Set();
for (const width of widths) {
  const phone = width < MD;
  const context = await browser.newContext({ viewport: { width, height: 900 }, isMobile: phone, hasTouch: phone });
  await context.route("**/api/**", (route) => {
    const req = route.request();
    if (req.method() === "GET") return route.continue();
    blocked.add(`${req.method()} ${new URL(req.url()).pathname}`);
    return route.abort();
  });
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  for (const target of pages) {
    const label = target.label ?? target.path;
    // One retry: a builder's save makes the dev server reload the page mid-check.
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        await page.goto(BASE + target.path);
        await settle(page);
        if (target.open) {
          await page.getByRole("button", { name: target.open, exact: true }).filter({ visible: true }).first().click();
          await page.locator("[role=dialog]").first().waitFor();
          await settle(page);
        }
        for (const issue of await page.evaluate(measure)) found.push({ label, width, ...issue });
        break;
      } catch (error) {
        if (attempt === 2) failed.push(`${label} @${width}: ${error.message.split("\n")[0]}`);
      }
    }
  }
  await context.close();
}
await browser.close();

for (const i of found) console.log(`${i.label} @${i.width} ${i.rule}: ${i.what}`);
for (const f of failed) console.log(`could not check ${f}`);
if (blocked.size) console.log(`blocked writes (the app tried to save while being checked): ${[...blocked].join(", ")}`);
const counts = {};
for (const i of found) counts[i.rule] = (counts[i.rule] ?? 0) + 1;
console.log(`\n${found.length} issues on ${pages.length} pages x ${widths.length} widths in ${Math.round((Date.now() - started) / 1000)}s`);
for (const [rule, n] of Object.entries(counts)) console.log(`  ${rule}: ${n}`);
process.exit(found.length || failed.length ? 1 : 0);
