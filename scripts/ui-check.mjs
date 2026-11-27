import { chromium } from "playwright";

const BASE = process.env.UI_CHECK_BASE || "http://api:3000";
const TYPES = ["organizations", "contacts", "applications", "interactions"];
const ALL_WIDTHS = [360, 412, 768, 1024, 1440];
const MD = 768;
const TALL = 900;
const SHORT = 600;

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

async function railLinks(browser, path, prefix) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  let hrefs = [];
  try {
    await page.goto(BASE + path);
    await page.locator("[data-slot=config-page]").waitFor({ timeout: 10000 });
    await settle(page);
    hrefs = await page.evaluate(() => [...document.querySelectorAll("[data-slot=config-page] nav a")].map((a) => a.getAttribute("href")).concat(location.pathname));
  } catch (error) {
    failed.push(`${path} sections, rail not read: ${error.message.split("\n")[0]}`);
  }
  await page.close();
  return [...new Set(hrefs)].filter((h) => h?.startsWith(prefix) && h.split("/").length === 3);
}

async function targets(browser) {
  const list = [{ path: "/", label: "/ (Dashboard)" }, { path: "/", label: "/ (Dashboard edit mode)", press: "Edit Dashboard" }, { path: "/", label: "/ (Dashboard gallery)", press: "Edit Dashboard", open: "Add Widget" }, { path: "/", label: "/ (Dashboard layout menu)", press: "Edit Dashboard", open: "Dashboard Layout", desktop: true }];
  const logged = await getJson("/api/entities/interactions");
  const linked = (logged.find((record) => record.values.contacts.length && record.values.applications.length) ?? logged[0])?.values;
  for (const type of TYPES) {
    list.push({ path: `/${type}` });
    list.push({ path: `/${type}?type=kanban`, label: `/${type} (kanban)` });
    const id = linked?.[type]?.[0] ?? (await firstId(`/api/entities/${type}`));
    if (id) list.push({ path: `/${type}/${id}`, label: `/${type}/:id` });
    else console.log(`note: no ${type} record, record page not checked`);
    list.push({ path: `/${type}/new` });
  }
  list.push({ path: "/pipeline" });
  for (const [path, menu] of [["/pipeline", "Display"], ["/applications", "Display"], ["/applications?type=kanban", "Display"], ["/contacts", "Display"], ["/organizations", "Display"], ["/applications", "Filter"]]) {
    list.push({ path, label: `${path} (${menu} menu)`, menu });
  }
  list.push({ path: "/applications", label: "/applications (Set Field menu)", menu: "Set Field", select: true });
  for (const path of await railLinks(browser, "/settings", "/settings/")) list.push({ path });
  for (const path of await railLinks(browser, "/fields", "/fields/")) list.push({ path });
  const listId = await firstId("/api/option-lists");
  if (listId) list.push({ path: `/fields/lists/${listId}`, label: "/fields/lists/:id (list sheet)" });
  const field = (await getJson("/api/custom-fields"))[0];
  if (field) list.push({ path: `/fields/${field.entityType}/${field.id}`, label: `/fields/${field.entityType}/:id (field sheet)` });
  list.push({ path: "/fields/lists", label: "/fields/lists (New List dialog)", open: "New List" });
  list.push({ path: "/applications", label: "/applications (Notifications inbox)", open: /^Notifications/, hover: "[data-slot=notification-row]" });
  return list.filter((t) => !pathFilters.length || pathFilters.some((f) => (t.label ?? t.path).includes(f) || t.path.includes(f)));
}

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
  const sameCenter = (items) => {
    const centers = items.map((i) => i.c);
    const spread = Math.max(...centers) - Math.min(...centers);
    if (spread > 0.5) add("row-center", `${items.map((i) => `${desc(i.e)} center ${tenths(i.c)}`).join(", ")}; off by ${tenths(spread)}px`);
  };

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
  const rootOf = (joined, e) => {
    while (joined.get(e) !== e) e = joined.get(e);
    return e;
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
      if (!rows.has(p)) rows.set(p, new Map());
      const joined = rows.get(p);
      for (const e of [a, b]) if (!joined.has(e)) joined.set(e, e);
      joined.set(rootOf(joined, a), rootOf(joined, b));
    }
  }
  for (const joined of rows.values()) {
    const visualRows = Map.groupBy(joined.keys(), (e) => rootOf(joined, e));
    for (const row of visualRows.values()) {
      sameCenter(
        row.map((e) => {
          const r = e.getBoundingClientRect();
          return { e, c: r.top + r.height / 2 };
        }),
      );
    }
  }

  for (const b of controls.filter((e) => e.matches("[data-size^=icon]"))) {
    const svg = b.querySelector("svg");
    if (!svg || b.children.length > 1) continue;
    const rb = b.getBoundingClientRect();
    const rs = svg.getBoundingClientRect();
    const dx = rs.left + rs.width / 2 - (rb.left + rb.width / 2);
    const dy = rs.top + rs.height / 2 - (rb.top + rb.height / 2);
    if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5) add("icon-center", `${desc(b)} glyph off by x ${tenths(dx)}px, y ${tenths(dy)}px`);
  }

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

  const ONE_LINE = [
    "[data-slot=list-toolbar]", "button", "a[data-variant]", "[role=tab]", "[data-slot=segmented-control]", "[data-slot=view-tabs]",
    "[data-slot=page-nav-link]", "[data-slot=table-head]", "[data-slot=table-cell]", "[data-slot=stacked-row]", "[data-slot=card-row]",
    "[data-slot=option-row]", "[data-slot=kanban-column] h2", "[data-slot=kanban-card]", "[data-slot=card-header]",
  ].join(", ");
  const MAY_WRAP = "[data-slot=record-properties], [data-slot$=-title]:not([data-slot=card-title]), [data-slot$=-description], [data-slot=command-item]";
  const lineOwner = (n) => {
    let p = n.parentElement;
    while (p.parentElement && getComputedStyle(p).display === "inline") p = p.parentElement;
    return p;
  };
  const lines = new Map();
  for (const zone of document.querySelectorAll(ONE_LINE)) {
    if (!visible(zone)) continue;
    const walker = document.createTreeWalker(zone, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.textContent.trim() ? 1 : 2) });
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      if (n.parentElement.closest(MAY_WRAP) || !visible(n.parentElement)) continue;
      const owner = lineOwner(n);
      if (lines.has(owner)) {
        if (!lines.get(owner).nodes.includes(n)) lines.get(owner).nodes.push(n);
      } else lines.set(owner, { zone, nodes: [n] });
    }
  }
  for (const [owner, { zone, nodes }] of lines) {
    const rects = nodes.flatMap((n) => {
      const range = document.createRange();
      range.selectNodeContents(n);
      return [...range.getClientRects()].filter((r) => r.width > 0.5 && r.height > 0.5);
    });
    const bands = [];
    for (const r of rects) {
      const band = bands.find((b) => Math.min(b.bottom, r.bottom) - Math.max(b.top, r.top) >= Math.min(b.bottom - b.top, r.height) * 0.5);
      if (band) [band.top, band.bottom] = [Math.min(band.top, r.top), Math.max(band.bottom, r.bottom)];
      else bands.push({ top: r.top, bottom: r.bottom });
    }
    if (bands.length < 2) continue;
    const text = nodes.map((n) => n.textContent).join("").trim().replace(/\s+/g, " ").slice(0, 40);
    const inner = owner.closest(ONE_LINE) ?? zone;
    const where = inner.dataset.slot ?? inner.getAttribute("role") ?? inner.tagName.toLowerCase();
    add("text-wrap", `"${text}" in ${where} is on ${bands.length} lines, ${tenths(owner.getBoundingClientRect().width)}px wide`);
  }

  for (const input of document.querySelectorAll("input:is([type=date], [type=time], [type=datetime-local])")) {
    if (visible(input) && getComputedStyle(input).appearance !== "none") add("date-box", `${desc(input)}: the date box keeps its native look, so Android draws its own arrow`);
  }
  for (const clear of document.querySelectorAll("[data-slot=date-input] > button")) {
    const input = clear.parentElement.querySelector(":scope > input");
    if (!input || !visible(input)) continue;
    const at = () => [innerBox(input).right, clear.getBoundingClientRect().left];
    const [restEnd, restClear] = at();
    const had = document.activeElement;
    input.focus({ preventScroll: true });
    const [focusEnd, focusClear] = at();
    if (had instanceof HTMLElement) had.focus({ preventScroll: true });
    else input.blur();
    const under = Math.max(restEnd - restClear, focusEnd - focusClear);
    if (under > 0.5) add("date-box", `${desc(clear)}: the date box's content runs ${tenths(under)}px under it`);
    if (Math.abs(focusEnd - restEnd) > 0.5 || Math.abs(focusClear - restClear) > 0.5) add("date-box", `${desc(clear)}: the date box moves ${tenths(focusEnd - restEnd)}px when it takes focus`);
  }

  const scrollWidth = document.documentElement.scrollWidth;
  if (scrollWidth > innerWidth) add("page-scroll-x", `page is ${scrollWidth}px wide in a ${innerWidth}px viewport`);

  const header = document.querySelector("main header, [data-slot=sidebar-inset] header");
  if (header) {
    const back = header.querySelector("button[data-edge=start] svg");
    const title = header.querySelector("h1, nav");
    const bar = back ? back.getBoundingClientRect().left : title ? textLeft(title) : null;
    const toolbar = document.querySelector("[data-slot=list-toolbar]");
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

function measureMenu() {
  const panel = [...document.querySelectorAll("[role=dialog][data-state=open]")].at(-1);
  if (!panel) return null;
  const box = panel.getBoundingClientRect();
  const shown = (e) => e.checkVisibility() && e.getBoundingClientRect().height > 0 && !e.closest(".sr-only");
  const scrollsDown = (e) => {
    const style = getComputedStyle(e);
    if (!/auto|scroll/.test(style.overflowY)) return false;
    if (style.overflowX === "visible") return true;
    const set = e.style.overflowX;
    e.style.overflowX = "visible";
    const own = getComputedStyle(e).overflowY;
    e.style.overflowX = set;
    return /auto|scroll/.test(own);
  };
  const scrollers = [panel, ...panel.querySelectorAll("*")].filter((e) => shown(e) && scrollsDown(e));
  const leaves = [...panel.querySelectorAll("*")].filter((e) => e.children.length === 0 && shown(e));
  const below = (e) => {
    const s = getComputedStyle(e);
    return Number.parseFloat(s.paddingBottom) + Number.parseFloat(s.borderBottomWidth);
  };
  const room = (from) => {
    let bottom = box.bottom;
    for (let e = from; e; e = e === panel ? null : e.parentElement) bottom -= below(e);
    return bottom;
  };
  const gaps = leaves.map((e) => {
    const scroller = scrollers.find((s) => s !== panel && s.contains(e));
    const [bottom, from] = scroller ? [scroller.getBoundingClientRect().bottom, scroller.parentElement] : [e.getBoundingClientRect().bottom, e.parentElement];
    return room(from) - bottom;
  });
  return {
    sheet: panel.dataset.slot === "drawer-content" || panel.hasAttribute("data-vaul-drawer-direction"),
    top: box.top,
    bottom: box.bottom,
    height: box.height,
    room: innerHeight,
    empty: Math.min(...gaps),
    scrollers: scrollers.length,
    unfaded: scrollers.filter((e) => e.scrollHeight - e.clientHeight - e.scrollTop > 1 && !(e.dataset.more ?? "").includes("end")).length,
    search: !!panel.querySelector("[cmdk-input]:not([hidden] *)")?.checkVisibility(),
  };
}

async function walkMenu(page, { menu, select }) {
  const issues = [];
  const add = (rule, what) => issues.push({ rule, what });
  const check = async (where, typing = true) => {
    await settle(page);
    const m = await page.evaluate(measureMenu);
    if (!m) return add("menu-page", `${where}: no open menu`);
    const name = `${menu} ${where}`;
    if (m.scrollers > 1) add("menu-page", `${name} has ${m.scrollers} scroll areas, not one`);
    if (m.unfaded) add("menu-page", `${name} cuts content with no fade at the end`);
    if (m.top < -0.5 || m.bottom > m.room + 0.5) add("menu-page", `${name} runs out of the window (${Math.round(m.top)} to ${Math.round(m.bottom)} of ${m.room})`);
    if (m.empty > 12) add("menu-page", `${name} has ${Math.round(m.empty)}px empty under its content`);
    if (m.empty < -1) add("menu-page", `${name} cuts ${Math.round(-m.empty)}px of content outside its scroll area`);
    if (!typing || !m.sheet || !m.search) return;
    const search = page.locator("[role=dialog] [cmdk-input]:visible").first();
    await search.fill("e");
    await settle(page);
    const typed = await page.evaluate(measureMenu);
    if (typed && (Math.abs(typed.top - m.top) > 0.5 || typed.height < m.height - 0.5)) add("menu-page", `${name}: typing in its search moves the sheet's top by ${Math.round(typed.top - m.top)}px`);
    await search.fill("");
  };
  if (select) await page.locator("[data-select=row]").filter({ visible: true }).first().click();
  await page.getByRole("button", { name: new RegExp(`^${menu}`) }).filter({ visible: true }).first().click();
  await page.locator("[role=dialog]").first().waitFor();
  await check("main page");
  const rows = await page.locator("[role=dialog] [data-sub-view-row]:visible, [role=dialog] [cmdk-item]:visible").count();
  for (let at = 0; at < rows; at++) {
    const row = page.locator("[role=dialog] [data-sub-view-row]:visible, [role=dialog] [cmdk-item]:visible").nth(at);
    const what = ((await row.getAttribute("data-sub-view-row")) ?? (await row.textContent()) ?? "").trim().slice(0, 20);
    await row.click();
    await check(`page "${what}"`);
    await page.keyboard.press("Escape");
    await check(`back from "${what}"`, false);
  }
  await page.keyboard.press("Escape");
  return issues;
}

async function settle(page) {
  await page.waitForLoadState("networkidle", { timeout: 5000 }).catch(() => {});
  await page
    .waitForFunction(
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
for (const [width, height] of widths.flatMap((width) => [[width, TALL], [width, SHORT]])) {
  const phone = width < MD;
  const shown = pages.filter((target) => (height === TALL || target.menu) && !(phone && target.desktop));
  if (shown.length === 0) continue;
  const context = await browser.newContext({ viewport: { width, height }, isMobile: phone, hasTouch: phone });
  await context.route("**/api/**", (route) => {
    const req = route.request();
    if (req.method() === "GET") return route.continue();
    blocked.add(`${req.method()} ${new URL(req.url()).pathname}`);
    return route.abort();
  });
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  for (const target of shown) {
    const label = target.label ?? target.path;
    const size = height === TALL ? width : `${width}x${height}`;
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        await page.goto(BASE + target.path);
        await settle(page);
        if (target.press) {
          await page.getByRole("button", { name: target.press, exact: true }).filter({ visible: true }).first().click();
          await settle(page);
        }
        if (target.open) {
          await page.getByRole("button", { name: target.open, exact: true }).filter({ visible: true }).first().click();
          await page.locator("[role=dialog]").first().waitFor();
          await settle(page);
          if (target.hover && !phone) await page.locator(`[role=dialog] ${target.hover}`).first().hover().catch(() => {});
        }
        const issues = target.menu ? await walkMenu(page, target) : await page.evaluate(measure);
        for (const issue of issues) found.push({ label, width: size, ...issue });
        break;
      } catch (error) {
        if (attempt === 2) failed.push(`${label} @${size}: ${error.message.split("\n")[0]}`);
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
