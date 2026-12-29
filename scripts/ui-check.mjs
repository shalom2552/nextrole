import { chromium } from "playwright";

const BASE = process.env.UI_CHECK_BASE || "http://api:3000";
const TYPES = ["organizations", "contacts", "applications", "interactions", "notes", "tasks"];
const NO_BOARD = new Set(["notes"]);
const CALENDAR_TYPES = new Set(["contacts", "applications", "interactions", "tasks"]);
const ALL_WIDTHS = [360, 412, 768, 1024, 1440];
const MD = 768;
const TALL = 900;
const SHORT = 600;
const WORKERS = 6;
const CHUNK = 8;
const QUIET = 200;
const STILL = 3000;
const LOADING_CAP = 60000;

const args = process.argv.slice(2);
const pathFilters = args.filter((a) => a.startsWith("/"));
const widthArg = args.find((a) => /^\d+(,\d+)*$/.test(a));
const widths = widthArg ? widthArg.split(",").map(Number) : ALL_WIDTHS;
const themeArg = process.env.UI_CHECK_THEME || "both";
if (!["light", "dark", "both"].includes(themeArg)) {
  console.error(`UI_CHECK_THEME is light, dark or both, not "${themeArg}"`);
  process.exit(2);
}
const themes = themeArg === "both" ? ["dark", "light"] : [themeArg];
const LONG = process.env.UI_CHECK_LONG === "1";
const LONG_TAIL = " with a much longer name than any seed record has";

function lengthened(json) {
  if (Array.isArray(json)) return json.map(lengthened);
  if (!json || typeof json !== "object") return json;
  const out = {};
  for (const [key, value] of Object.entries(json)) {
    out[key] = (key === "name" || key === "title") && typeof value === "string" && value ? value + LONG_TAIL : lengthened(value);
  }
  return out;
}

async function getJson(path) {
  const res = await fetch(`${BASE}${path}`);
  if (!res.ok) throw new Error(`${path}: ${res.status}`);
  return res.json();
}

async function firstId(path) {
  return (await getJson(path))[0]?.id;
}

const dueNote = (notes) => notes.find((note) => note.values.reminder && note.values.state === "open") ?? notes[0];

const nameOf = (record) => [record.values.name, record.values.title, record.related?.[record.values.organization]?.title].find((text) => typeof text === "string") ?? "";

async function railLinks(browser, path, prefix) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  trackRequests(page);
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
  const list = [
    { path: "/", label: "/ (Dashboard)" },
    { path: "/", label: "/ (Dashboard edit mode)", press: "Edit Dashboard" },
    { path: "/", label: "/ (Dashboard options sheet)", press: "Edit Dashboard", open: "Dashboard Options", optional: true },
    { path: "/", label: "/ (Dashboard gallery)", press: "Edit Dashboard", open: "Add Widget" },
    { path: "/", label: "/ (Dashboard gallery, Choose Note)", press: "Edit Dashboard", open: "Add Widget", step: "Sticky Note" },
  ];
  const logged = await getJson("/api/entities/interactions");
  const linked = (logged.find((record) => record.values.contacts.length && record.values.applications.length) ?? logged[0])?.values;
  for (const type of TYPES) {
    list.push({ path: `/${type}` });
    if (!NO_BOARD.has(type)) list.push({ path: `/${type}?type=kanban`, label: `/${type} (kanban)` });
    if (CALENDAR_TYPES.has(type)) list.push({ path: `/${type}?type=calendar`, label: `/${type} (calendar)` });
    const records = await getJson(`/api/entities/${type}`);
    const id = linked?.[type]?.[0] ?? (type === "notes" ? dueNote(records) : records[0])?.id;
    if (id) list.push({ path: `/${type}/${id}`, label: `/${type}/:id` });
    else console.log(`note: no ${type} record, record page not checked`);
    const longest = records.toSorted((a, b) => nameOf(b).length - nameOf(a).length)[0];
    if (longest) list.push({ path: `/${type}/${longest.id}`, label: `/${type}/:id (longest name, lengthened)`, long: true });
    list.push({ path: `/${type}/new` });
  }
  for (const show of ["notes", "reminders"]) list.push({ path: `/notes?show=${show}`, label: `/notes (${show})` });
  list.push({ path: "/interactions?type=calendar&mode=week", label: "/interactions (calendar week)" });
  list.push({ path: "/interactions?type=calendar&mode=day", label: "/interactions (calendar day)" });
  list.push({ path: "/pipeline" });
  list.push({ path: "/calendar" }, { path: "/calendar", label: "/calendar (Show menu)", menu: "Show" });
  list.push({ path: "/calendar?view=day" }, { path: "/calendar?view=week" }, { path: "/calendar?view=month" });
  const now = Date.now();
  const block = (await getJson("/api/entities/blocks"))
    .filter((record) => record.values.color)
    .sort((a, b) => Math.abs(Date.parse(a.values.start.at) - now) - Math.abs(Date.parse(b.values.start.at) - now))[0];
  if (block) list.push({ path: `/calendar?day=${block.values.start.at.slice(0, 10)}&block=${block.id}`, label: "/calendar?block=:id (Block panel)" });
  const day = (from) => new Date(from).toISOString().slice(0, 10);
  const range = new URLSearchParams({ from: day(now), to: day(now + 6 * 86400000), timeZone: "UTC", weekStart: "monday" });
  const routine = (await getJson(`/api/dated?${range}`)).items.find((item) => item.routine);
  if (routine) list.push({ path: `/calendar?day=${routine.day}&block=${routine.id}&on=${routine.occurrence}`, label: "/calendar?block=:id&on=:day (Routine Block panel)" });
  else console.log("note: no Routine Block, its panel not checked");
  list.push({ path: "/planner" }, { path: "/planner?show=goals", label: "/planner (Goals)" });
  const planned = (await getJson("/api/routine?timeZone=UTC"))[0];
  if (planned) list.push({ path: `/planner?block=${planned.id}`, label: "/planner?block=:id (Routine Block panel)" });
  else console.log("note: no Routine Block, the Planner panel not checked");
  for (const [path, menu] of [
    ["/pipeline", "Display"],
    ["/applications", "Display"],
    ["/applications?type=kanban", "Display"],
    ["/contacts", "Display"],
    ["/organizations", "Display"],
    ["/applications", "Filter"],
  ]) {
    list.push({ path, label: `${path} (${menu} menu)`, menu });
  }
  list.push({ path: "/applications?type=table", label: "/applications (Set Field menu)", menu: "Set Field", select: true });
  for (const path of await railLinks(browser, "/settings", "/settings/")) list.push({ path });
  for (const path of await railLinks(browser, "/fields", "/fields/")) list.push({ path });
  const listId = await firstId("/api/option-lists");
  if (listId) list.push({ path: `/fields/lists/${listId}`, label: "/fields/lists/:id (list sheet)" });
  const field = (await getJson("/api/custom-fields"))[0];
  if (field) list.push({ path: `/fields/${field.entityType}/${field.id}`, label: `/fields/${field.entityType}/:id (field sheet)` });
  list.push({ path: "/fields/lists", label: "/fields/lists (New List dialog)", open: "New List" });
  list.push({ path: "/applications", label: "/applications (Notifications inbox)", open: /^Notifications/, hover: "[data-slot=notification-row]" });
  return list.filter((t) => {
    const path = t.path.split("?")[0];
    return !pathFilters.length || pathFilters.some((f) => path === f || path.startsWith(`${f}/`));
  });
}

function measure(viewport) {
  const CONTROL = [
    "button",
    "a[data-variant]",
    "[data-slot=list-search]",
    "[data-slot=line-input]",
    "input:not([type=checkbox]):not([type=radio]):not([type=hidden])",
    "textarea",
    "[data-slot=select-trigger]",
    "[data-slot=option-picker-trigger]",
    "[data-slot=segmented-control]",
    "[data-slot=view-tabs]",
  ].join(", ");
  const tenths = (n) => Math.round(n * 10) / 10;
  const visible = (e) => {
    const r = e.getBoundingClientRect();
    const s = getComputedStyle(e);
    return r.width > 1 && r.height > 1 && s.visibility !== "hidden" && Number(s.opacity) > 0.05 && !e.closest("[hidden], [data-beside], .sr-only, [data-slot=sidebar], [data-slot=tab-bar]");
  };
  const controls = [...document.querySelectorAll(CONTROL)].filter((e) => visible(e) && !e.parentElement.closest(CONTROL));
  const ROLE = { BUTTON: "button", A: "link", INPUT: "textbox", TEXTAREA: "textbox", SEARCH: "search" };
  const name = (e) => (e.getAttribute("aria-label") || e.querySelector("input")?.placeholder || e.textContent || e.getAttribute("placeholder") || "").trim().replace(/\s+/g, " ").slice(0, 30);
  const desc = (e) => `${e.getAttribute("role") || ROLE[e.tagName] || e.dataset.slot || e.tagName.toLowerCase()} "${name(e)}"`;
  const kind = (e) =>
    e.matches("button[data-variant], a[data-variant]") ? "button" : e.matches("[data-slot=segmented-control], [data-slot=view-tabs]") ? "segmented" : e.matches("button, a") ? "other" : "field";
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
      if (a.closest("[data-slot=record-name]") && b.closest("[data-slot=record-name]")) continue;
      if (a.closest("[data-slot=calendar-grid]") && b.closest("[data-slot=calendar-grid]")) continue;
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

  const touch = matchMedia("(pointer: coarse)").matches;
  const hitArea = (e) => {
    const r = e.getBoundingClientRect();
    const s = getComputedStyle(e, "::after");
    if (s.content === "none" || s.position !== "absolute") return { left: r.left, right: r.right };
    const width = Number.parseFloat(s.width);
    const inner = r.width - 2 * e.clientLeft;
    const start = s.left === "auto" ? inner - Number.parseFloat(s.right) - width : Number.parseFloat(s.left);
    const shift = s.translate.split(" ")[0];
    const left = r.left + e.clientLeft + start + (shift.endsWith("%") ? (Number.parseFloat(shift) / 100) * width : Number.parseFloat(shift) || 0);
    return { left, right: left + width };
  };
  const pressable = "button[data-variant], a[data-variant]";
  for (const b of controls.filter((e) => e.matches(pressable) && !e.parentElement.matches("[data-joined]"))) {
    const a = b.previousElementSibling;
    if (!a?.matches(pressable) || !controls.includes(a)) continue;
    const [ra, rb] = [a.getBoundingClientRect(), b.getBoundingClientRect()];
    if (rb.top >= ra.bottom || ra.top >= rb.bottom) continue;
    const gap = rb.left - ra.right;
    const rowGap = Number.parseFloat(getComputedStyle(b.parentElement).columnGap);
    if (rowGap > 0 && a.matches("[data-size^=icon]") && b.matches("[data-size^=icon]") && Math.abs(gap - rowGap) > 0.5) {
      add("button-gap", `${desc(b)} sits ${tenths(gap)}px after ${desc(a)}, not the row's ${tenths(rowGap)}px gap`);
    }
    const overlap = touch ? hitArea(a).right - hitArea(b).left : 0;
    if (overlap > 0.5) add("tap-overlap", `${desc(a)} and ${desc(b)} tap areas overlap by ${tenths(overlap)}px`);
  }

  for (const e of controls) {
    const r = e.getBoundingClientRect();
    if (r.right > viewport + 0.5 || r.left < -0.5) {
      let scroller = false;
      for (let p = e.parentElement; p && !scroller; p = p.parentElement) scroller = /(auto|scroll)/.test(getComputedStyle(p).overflowX);
      if (!scroller) add("clip-viewport", `${desc(e)} spans ${tenths(r.left)} to ${tenths(r.right)}, viewport is ${viewport}`);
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
    "[data-slot=list-toolbar]",
    "button",
    "a[data-variant]",
    "[role=tab]",
    "[data-slot=segmented-control]",
    "[data-slot=view-tabs]",
    "[data-slot=page-nav-link]",
    "[data-slot=table-head]",
    "[data-slot=table-cell]",
    "[data-slot=stacked-row]",
    "[data-slot=card-row]",
    "[data-slot=option-row]",
    "[data-slot=kanban-head]",
    "[data-slot=kanban-card]",
    "[data-slot=card-header]",
  ].join(", ");
  const MAY_WRAP =
    "[data-slot=tile-name], [data-slot=record-properties], [data-slot=record-name], [data-slot$=-title]:not([data-slot=card-title]), [data-slot$=-description], [data-slot=command-item]";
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
    const clip = getComputedStyle(owner).overflowY === "visible" ? Number.POSITIVE_INFINITY : owner.getBoundingClientRect().bottom;
    const rects = nodes.flatMap((n) => {
      const range = document.createRange();
      range.selectNodeContents(n);
      return [...range.getClientRects()].filter((r) => r.width > 0.5 && r.height > 0.5 && r.top < clip - 0.5);
    });
    const bands = [];
    for (const r of rects) {
      const band = bands.find((b) => Math.min(b.bottom, r.bottom) - Math.max(b.top, r.top) >= Math.min(b.bottom - b.top, r.height) * 0.5);
      if (band) [band.top, band.bottom] = [Math.min(band.top, r.top), Math.max(band.bottom, r.bottom)];
      else bands.push({ top: r.top, bottom: r.bottom });
    }
    if (bands.length < 2) continue;
    const text = nodes
      .map((n) => n.textContent)
      .join("")
      .trim()
      .replace(/\s+/g, " ")
      .slice(0, 40);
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
    if (had instanceof HTMLElement && had !== document.body) had.focus({ preventScroll: true });
    else input.blur();
    const under = Math.max(restEnd - restClear, focusEnd - focusClear);
    if (under > 0.5) add("date-box", `${desc(clear)}: the date box's content runs ${tenths(under)}px under it`);
    if (Math.abs(focusEnd - restEnd) > 0.5 || Math.abs(focusClear - restClear) > 0.5) add("date-box", `${desc(clear)}: the date box moves ${tenths(focusEnd - restEnd)}px when it takes focus`);
  }

  const scrollWidth = document.documentElement.scrollWidth;
  if (scrollWidth > viewport) add("page-scroll-x", `page is ${scrollWidth}px wide in a ${viewport}px viewport`);

  for (const e of document.querySelectorAll("body *")) {
    if (getComputedStyle(e).position !== "absolute" || !e.offsetParent) continue;
    for (let p = e.parentElement; p && p !== e.offsetParent; p = p.parentElement) {
      const s = getComputedStyle(p);
      if (!/(auto|scroll)/.test(s.overflowX + s.overflowY)) continue;
      add(
        "scroll-escape",
        `${desc(e)} sits in ${p.dataset.slot ?? p.tagName.toLowerCase()}'s scroll area but is placed by ${e.offsetParent.dataset.slot ?? e.offsetParent.tagName.toLowerCase()}, so it can stretch the page`,
      );
      break;
    }
  }

  const header = document.querySelector("main header, [data-slot=sidebar-inset] header");
  if (header) {
    const back = header.querySelector("button[data-edge=start] svg");
    const title = header.querySelector("h1, nav");
    const bar = back ? back.getBoundingClientRect().left : title ? textLeft(title) : null;
    const toolbar = document.querySelector("[data-slot=list-toolbar]");
    const navLink = document.querySelector("[data-slot=config-page] [data-slot=page-nav-link]");
    const navStart = navLink && (getComputedStyle(navLink.closest("ul")).flexDirection === "column" ? navLink.querySelector("svg") : navLink.closest("ul").parentElement);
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

  const pageBar = document.querySelector("main header[data-action-row]");
  const opener = "[aria-label='Search or Create']";
  if (pageBar && viewport >= 768 && visible(pageBar) && pageBar.querySelector(opener)) {
    const root = getComputedStyle(document.documentElement);
    const rem = (token) => Number.parseFloat(root.getPropertyValue(token)) * Number.parseFloat(root.fontSize);
    const start = pageBar.querySelector("[data-slot=bar-title]");
    const shown = [...pageBar.querySelectorAll("button, a[data-variant]")].filter((e) => visible(e) && !start.contains(e) && !e.parentElement.closest("button"));
    const units = [start, ...shown].map((e) => ({ e, r: e.getBoundingClientRect() })).sort((a, b) => a.r.left - b.r.left);
    const label = (e) => (e === start ? "title group" : desc(e));
    for (let i = 1; i < units.length; i++) {
      const gap = units[i].r.left - units[i - 1].r.right;
      if (gap < rem("--spacing-buttons") - 0.5) add("page-bar", `${label(units[i].e)} sits ${tenths(gap)}px after ${label(units[i - 1].e)}, under the --spacing-buttons gap`);
    }
    const last = units.at(-1)?.e;
    if (!last?.getAttribute("aria-label")?.startsWith("Notifications")) add("page-bar", `the last control is ${label(last)}, not the bell`);
    const openers = shown.filter((e) => e.matches(opener));
    if (openers.length !== 1) add("page-bar", `${openers.length} Search or Create shown in the bar, not 1`);
    else {
      const at = units.findIndex((u) => u.e === openers[0]);
      const inBar = openers[0].closest("[data-slot=bar-middle]") !== null;
      if (inBar && at !== 1) add("page-bar", `the Search or Create bar is not right after the title group (${units.map((u) => label(u.e)).join(", ")})`);
      if (!inBar && at !== units.length - 2) add("page-bar", `the Search or Create icon is not right before the bell (${units.map((u) => label(u.e)).join(", ")})`);
      const after = units[at + 1];
      const gap = after ? after.r.left - units[at].r.right : 0;
      const centered = getComputedStyle(pageBar).display === "grid";
      if (inBar && !centered && gap > rem("--spacing-buttons") + 0.5) add("page-bar", `the Search or Create bar sits ${tenths(gap)}px before ${label(after.e)}, not at the end`);
      const off = units[at].r.left + units[at].r.width / 2 - (pageBar.getBoundingClientRect().left + pageBar.getBoundingClientRect().width / 2);
      if (inBar && centered && Math.abs(off) > 1) add("page-bar", `the Search or Create bar sits ${tenths(off)}px off the center of the bar`);
    }
    const title = pageBar.querySelector("h1");
    const bar = openers.length === 1 && openers[0].closest("[data-slot=bar-middle]") ? openers[0].getBoundingClientRect() : null;
    if (title && bar && title.scrollWidth > title.clientWidth + 0.5 && bar.width > rem("--spacing-bar-search-min") + 0.5) {
      add("page-bar", `the title is cut while the bar has ${tenths(bar.width - rem("--spacing-bar-search-min"))}px to give`);
    }
  }

  for (const name of document.querySelectorAll("[data-slot=record-name] :is([data-slot=line-input], [data-slot=option-picker-trigger])")) {
    if (!visible(name) || name === document.activeElement) continue;
    const s = getComputedStyle(name);
    const lines = (name.clientHeight - Number.parseFloat(s.paddingTop) - Number.parseFloat(s.paddingBottom)) / Number.parseFloat(s.lineHeight);
    const text = (name.value ?? name.textContent).slice(0, 30);
    if (lines > 1.05) add("name-lines", `record name "${text}" shows ${tenths(lines)} lines at rest, more than 1`);
  }

  const clipperOf = new Map();
  const clipper = (e) => {
    if (!e || e === document.body) return null;
    if (!clipperOf.has(e)) {
      const s = getComputedStyle(e);
      clipperOf.set(e, s.overflowY === "visible" ? clipper(e.parentElement) : /(auto|scroll)/.test(s.overflowY) ? null : e);
    }
    return clipperOf.get(e);
  };
  const cutText = new Set();
  const texts = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.textContent.trim() ? 1 : 2) });
  for (let n = texts.nextNode(); n; n = texts.nextNode()) {
    const owner = n.parentElement;
    const box = clipper(owner);
    if (!box || box.closest("[data-slot=record-name][data-cut]") || cutText.has(box) || !visible(owner) || !visible(box)) continue;
    const r = box.getBoundingClientRect();
    const [top, bottom] = [r.top + box.clientTop, r.top + box.clientTop + box.clientHeight];
    const leading = Number.parseFloat(getComputedStyle(owner).lineHeight) || owner.getBoundingClientRect().height;
    const range = document.createRange();
    range.selectNodeContents(n);
    for (const line of range.getClientRects()) {
      if (line.width < 0.5) continue;
      const middle = (line.top + line.bottom) / 2;
      const [from, to] = [Math.max(line.top, middle - leading / 2), Math.min(line.bottom, middle + leading / 2)];
      if (to <= top + 0.5 || from >= bottom - 0.5) continue;
      const over = Math.max(to - bottom, top - from);
      if (over <= 0.5) continue;
      add("text-cut", `"${n.textContent.trim().slice(0, 30)}" in ${desc(box)}: its line is cut by ${tenths(over)}px, the box is shorter than the text`);
      cutText.add(box);
      break;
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

  const words = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (/\p{L}-\p{L}/u.test(n.textContent) ? 1 : 2) });
  for (let n = words.nextNode(); n; n = words.nextNode()) {
    const owner = n.parentElement;
    if (visible(owner) && getComputedStyle(owner).fontVariantNumeric.includes("tabular-nums"))
      add("tabular-prose", `"${n.textContent.trim().slice(0, 30)}" is prose drawn with tabular numbers, so its hyphen is wide`);
  }
  return issues;
}

function measureContrast() {
  const canvas = document.createElement("canvas");
  canvas.width = 1;
  canvas.height = 1;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  const parsed = new Map();
  const rgba = (color) => {
    if (!parsed.has(color)) {
      ctx.clearRect(0, 0, 1, 1);
      ctx.fillStyle = "#000";
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, 1, 1);
      const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
      parsed.set(color, { r, g, b, a: a / 255 });
    }
    return parsed.get(color);
  };
  const over = (top, under) => {
    const a = top.a + under.a * (1 - top.a);
    if (a === 0) return { r: 0, g: 0, b: 0, a: 0 };
    const mix = (k) => (top[k] * top.a + under[k] * under.a * (1 - top.a)) / a;
    return { r: mix("r"), g: mix("g"), b: mix("b"), a };
  };
  const key = (c) => `${Math.round(c.r)},${Math.round(c.g)},${Math.round(c.b)}`;
  const tokens = new Map();
  const root = getComputedStyle(document.documentElement);
  const names = new Set();
  const collect = (rules) => {
    for (const rule of rules) {
      if (rule.style) for (const prop of rule.style) if (prop.startsWith("--")) names.add(prop);
      if (rule.cssRules) collect(rule.cssRules);
    }
  };
  for (const sheet of document.styleSheets) {
    try {
      collect(sheet.cssRules);
    } catch {}
  }
  for (const name of [...names].sort((a, b) => a.length - b.length || a.localeCompare(b))) {
    const value = root.getPropertyValue(name).trim();
    if (!value || !CSS.supports("color", value)) continue;
    const c = rgba(value);
    if (c.a === 1 && !tokens.has(key(c))) tokens.set(key(c), name);
  }
  const solidGradient = (image) => {
    const m = /^linear-gradient\((.*)\)$/.exec(image);
    if (!m) return null;
    const stops = m[1].split(/,(?![^(]*\))/).map((s) => s.trim());
    return stops.every((s) => s === stops[0]) ? stops[0] : undefined;
  };
  const faded = new Map();
  const fades = (e) => {
    if (!e) return false;
    if (!faded.has(e)) faded.set(e, Number(getComputedStyle(e).opacity) < 1 || fades(e.parentElement));
    return faded.get(e);
  };
  const blank = { color: { r: 255, g: 255, b: 255, a: 1 }, base: { r: 255, g: 255, b: 255, a: 1 } };
  const layers = new Map();
  const behind = (e) => {
    if (!e) return blank;
    if (layers.has(e)) return layers.get(e);
    const s = getComputedStyle(e);
    const image = s.backgroundImage === "none" ? "transparent" : solidGradient(s.backgroundImage);
    let result = null;
    if (image) {
      const fill = rgba(s.backgroundColor);
      const under = fill.a === 1 ? { color: fill, base: fill } : behind(e.parentElement);
      if (under) {
        result = fill.a === 1 || fill.a === 0 ? under : { color: over(fill, under.color), base: under.base };
        const tint = rgba(image);
        if (tint.a > 0) result = { color: over(tint, result.color), base: tint.a === 1 ? tint : result.base };
      }
    }
    layers.set(e, result);
    return result;
  };
  const luminance = (c) => {
    const lin = (v) => {
      const x = v / 255;
      return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * lin(c.r) + 0.7152 * lin(c.g) + 0.0722 * lin(c.b);
  };
  const ratio = (a, b) => {
    const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
  };
  const SKIP = "[hidden], [inert], [aria-hidden=true], .sr-only, :disabled, [aria-disabled=true], [data-disabled]";
  const owners = new Map();
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.textContent.trim() ? 1 : 2) });
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const e = n.parentElement;
    if (!owners.has(e)) owners.set(e, n.textContent);
    else owners.set(e, owners.get(e) + n.textContent);
  }
  for (const e of document.querySelectorAll("input:not([type=checkbox]):not([type=radio]):not([type=hidden]), textarea")) if (e.value.trim()) owners.set(e, e.value);
  const groups = new Map();
  for (const [e, text] of owners) {
    if (["SCRIPT", "STYLE", "NOSCRIPT", "TEMPLATE"].includes(e.tagName) || e.closest(SKIP)) continue;
    const r = e.getBoundingClientRect();
    if (r.width <= 1 || r.height <= 1 || !e.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
    const s = getComputedStyle(e);
    const bg = behind(e);
    if (!bg || fades(e)) continue;
    const ink = rgba(s.color);
    if (ink.a === 0) continue;
    const fg = over(ink, bg.color);
    const value = ratio(fg, bg.color);
    const size = Number.parseFloat(s.fontSize);
    const large = size >= 24 || (size >= 18.66 && Number(s.fontWeight) >= 700);
    if (value >= (large ? 3 : 4.5)) continue;
    const shown = Math.floor(value * 10) / 10;
    const inkName = tokens.get(key(ink)) ?? [...e.classList].find((n) => n.startsWith("text-") && !/^text-(xs|sm|base|lg|\dxl|left|right|center)$/.test(n)) ?? `rgb(${key(ink)})`;
    const ground = tokens.get(key(bg.color)) ?? `rgb(${key(bg.color)}) over ${tokens.get(key(bg.base)) ?? `rgb(${key(bg.base)})`}`;
    const pair = `${inkName}${ink.a < 1 ? ` at ${Math.round(ink.a * 100)}%` : ""} on ${ground}`;
    const id = `${pair} ${shown}`;
    const words = text.trim().replace(/\s+/g, " ").slice(0, 30);
    if (groups.has(id)) groups.get(id).more++;
    else groups.set(id, { words, shown, pair, more: 0 });
  }
  return [...groups.values()].map((g) => ({
    rule: "contrast",
    what: `"${g.words}"${g.more ? ` and ${g.more} more` : ""} ${g.shown}:1, ${g.pair}`,
  }));
}

function pointerBoxes(phase) {
  const GROWTH = 8;
  const TIGHT = "[data-slot=calendar-day-cell]";
  const root = getComputedStyle(document.documentElement);
  const floor = Number.parseFloat(root.getPropertyValue("--spacing-button-hit")) * Number.parseFloat(root.fontSize);
  const CONTROL = "button, a[data-variant], input, textarea, [role=checkbox], [role=switch], [role=tab]";
  const tenths = (n) => Math.round(n * 10) / 10;
  const visible = (e) => {
    const r = e.getBoundingClientRect();
    const s = getComputedStyle(e);
    return r.width > 1 && r.height > 1 && s.visibility !== "hidden" && !e.closest("[hidden], [data-beside], .sr-only, [data-slot=sidebar], [data-slot=tab-bar]");
  };
  const textBoxes = new Set();
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.textContent.trim() ? 1 : 2) });
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    let owner = n.parentElement;
    while (owner.parentElement && getComputedStyle(owner).display === "inline") owner = owner.parentElement;
    textBoxes.add(owner);
  }
  for (const e of document.querySelectorAll("input:not([type=checkbox]):not([type=radio]):not([type=hidden]), textarea")) if (e.value.trim()) textBoxes.add(e);
  const boxes = new Map();
  for (const e of new Set([...document.querySelectorAll("body *"), ...textBoxes])) {
    if (!visible(e)) continue;
    const s = getComputedStyle(e);
    const cutY = s.overflowY !== "visible" && e.scrollHeight > e.clientHeight + 1;
    const cutX = s.overflowX !== "visible" && e.scrollWidth > e.clientWidth + 1;
    const r = e.getBoundingClientRect();
    boxes.set(e, { height: r.height, top: r.top, bottom: r.bottom, text: textBoxes.has(e), cut: cutY ? "height" : cutX ? "width" : "" });
  }
  window.__pointerBoxes ??= {};
  window.__pointerBoxes[phase] = boxes;
  if (phase !== "fine") return [];
  const coarse = window.__pointerBoxes.coarse;
  const fine = boxes;
  const name = (e) => (e.getAttribute("aria-label") || e.value || e.textContent || "").trim().replace(/\s+/g, " ").slice(0, 30);
  const desc = (e) => `${e.dataset.slot ?? e.getAttribute("role") ?? e.tagName.toLowerCase()} "${name(e)}"`;
  const issues = [];
  const depth = (e) => {
    let d = 0;
    for (let p = e.parentElement; p; p = p.parentElement) d++;
    return d;
  };
  const growth = new Map();
  for (const [e, touch] of coarse) if (fine.has(e) && e.isConnected) growth.set(e, touch.height - fine.get(e).height);
  const stacked = (pieces) => {
    let sum = 0;
    let band = null;
    for (const p of pieces.toSorted((a, b) => a.top - b.top)) {
      if (band && p.top < band.bottom - 0.5) [band.bottom, band.grew] = [Math.max(band.bottom, p.bottom), Math.max(band.grew, p.grew)];
      else {
        sum += band?.grew ?? 0;
        band = { ...p };
      }
    }
    return sum + (band?.grew ?? 0);
  };
  const grown = new Map();
  const flagged = new Set();
  for (const e of [...growth.keys()].sort((a, b) => depth(b) - depth(a))) {
    const [touch, mouse, grew] = [coarse.get(e), fine.get(e), growth.get(e)];
    if (touch.text && grew < -1) issues.push({ rule: "touch-text", what: `${desc(e)} is ${tenths(touch.height)}px tall on touch, ${tenths(mouse.height)}px with a mouse` });
    else if (touch.text && touch.cut && !mouse.cut) issues.push({ rule: "touch-text", what: `${desc(e)} cuts its text's ${touch.cut} on touch, not with a mouse` });
    const inner = grown.get(e) ?? [];
    const explained = stacked(inner);
    const vetted = e.dataset.slot || e.matches(`${CONTROL}, fieldset`);
    if (e.dataset.slot && !e.matches(CONTROL) && !flagged.has(e) && touch.height > floor + 0.5 && grew - explained > GROWTH) {
      const why = e.matches(TIGHT) ? "the design keeps its rows tight, so nothing in it may grow" : `the pieces inside it explain ${tenths(explained)}px`;
      issues.push({ rule: "touch-grow", what: `${desc(e)} grows ${tenths(mouse.height)} to ${tenths(touch.height)}px on touch; ${why}` });
      flagged.add(e);
    }
    let up = e.parentElement;
    while (up && !growth.has(up)) up = up.parentElement;
    if (!up) continue;
    const counts = grew > 0.5 && !e.closest(TIGHT) && (vetted || Math.abs(touch.height - floor) <= 0.5 || grew - explained <= GROWTH);
    grown.set(up, [...(grown.get(up) ?? []), ...(counts ? [{ top: touch.top, bottom: touch.bottom, grew }] : inner)]);
    if (flagged.has(e)) flagged.add(up);
  }
  return issues;
}

async function comparePointers(page) {
  const cdp = await page.context().newCDPSession(page);
  try {
    await page.evaluate(pointerBoxes, "coarse");
    await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: false });
    await settle(page);
    return await page.evaluate(pointerBoxes, "fine");
  } finally {
    await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: true });
    await cdp.detach();
  }
}

const sideMenu = "[data-slot=side-menu]";
const sideList = "[data-slot=side-list]";

function measureMenu() {
  const panel = [...document.querySelectorAll("[role=dialog][data-state=open], [data-slot=side-menu][data-state=open], [data-slot=side-list][data-state=open]")].at(-1);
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

async function walkMenu(page, { menu, select }, contrast) {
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
  if (select) await startPicking(page);
  const trigger = page.getByRole("button", { name: new RegExp(`^${menu}`) }).filter({ visible: true });
  if (select && !(await trigger.count())) {
    await page.locator("[data-slot=bulk-bar]").getByRole("button", { name: "More Actions" }).click();
    await page.locator("[role=dialog]").getByText(menu, { exact: true }).click();
    await page.locator("[role=dialog]").getByText("More Actions").waitFor({ state: "detached" });
  } else await trigger.first().click();
  await page.locator(`[role=dialog], ${sideMenu}`).first().waitFor();
  await check("main page");
  if (contrast) issues.push(...(await page.evaluate(measureContrast)));
  const rows = await page.locator("[role=dialog] [data-sub-view-row]:visible, [role=dialog] [cmdk-item]:visible").count();
  for (let at = 0; at < rows; at++) {
    const row = page.locator("[role=dialog] [data-sub-view-row]:visible, [role=dialog] [cmdk-item]:visible").nth(at);
    const what = ((await row.getAttribute("data-sub-view-row")) ?? (await row.textContent()) ?? "").trim().slice(0, 20);
    await row.click();
    await check(`page "${what}"`);
    await page.keyboard.press("Escape");
    await check(`back from "${what}"`, false);
  }
  const boxes = page.locator(`${sideMenu} [aria-haspopup=menu]`);
  for (let at = 0; at < (await boxes.count()); at++) {
    const box = boxes.nth(at);
    const what = await box.getAttribute("aria-label");
    await box.click();
    await page.locator(`${sideList}[data-state=open]`).waitFor();
    await check(`list "${what}"`);
    const [main, side] = [await page.locator(sideMenu).boundingBox(), await page.locator(`${sideList}[data-state=open]`).boundingBox()];
    if (side.x < main.x + main.width && side.x + side.width > main.x) add("menu-page", `${menu} list "${what}" covers the menu it opened from`);
    if (side.x < 0 || side.x + side.width > page.viewportSize().width) add("menu-page", `${menu} list "${what}" runs out of the window's side`);
    await box.press("ArrowRight");
    await page.keyboard.press("ArrowLeft");
    await page.locator(sideList).waitFor({ state: "detached" });
  }
  await page.keyboard.press("Escape");
  return issues;
}

async function startPicking(page) {
  const box = page.locator("[data-select=row]").filter({ visible: true }).first();
  if (await box.count()) return box.click();
  const row = page.locator("[data-kind=row]").filter({ visible: true }).first();
  const at = await row.boundingBox();
  const touch = await page.context().newCDPSession(page);
  const point = { x: at.x + at.width / 2, y: at.y + at.height / 2 };
  await touch.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [point] });
  await page.waitForTimeout(700);
  await touch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await touch.detach();
  await page.locator("[data-slot=bulk-bar]").waitFor();
}

const quiet = new WeakMap();

function trackRequests(page) {
  const open = new Set();
  let last = Date.now();
  page.on("request", (req) => {
    open.add(req);
    last = Date.now();
  });
  const done = (req) => {
    if (open.delete(req)) last = Date.now();
  };
  page.on("requestfinished", done);
  page.on("requestfailed", done);
  quiet.set(page, (since) => (open.size ? 0 : Date.now() - Math.max(last, since)));
}

async function settle(page) {
  const quietFor = quiet.get(page);
  const since = Date.now();
  while (quietFor(since) < QUIET && Date.now() < since + 5000) await page.waitForTimeout(25);
  const loaded = () => ![...document.querySelectorAll("[data-slot$=-loading], [data-slot=skeleton], [aria-busy=true]")].some((e) => e.checkVisibility());
  while (!(await page.evaluate(loaded))) {
    if (quietFor(since) >= STILL) throw new Error("still loading 3 s after its last request");
    if (Date.now() > since + LOADING_CAP) throw new Error("still loading after 60 s of requests");
    await page.waitForTimeout(50);
  }
  await page
    .waitForFunction(() => document.getAnimations().every((a) => a.playState !== "running" || a.timeline !== document.timeline || a.effect?.getTiming().iterations === Infinity), null, {
      timeout: 3000,
    })
    .catch(() => {
      throw new Error("an animation still runs after 3 s");
    });
  await page.waitForTimeout(150);
}

async function runJob({ theme, width, shown }) {
  const phone = width < MD;
  const found = [];
  let lengthenNow = false;
  const context = await browser.newContext({ viewport: { width, height: TALL }, isMobile: phone, hasTouch: phone });
  await context.addInitScript((choice) => localStorage.setItem("theme", choice), theme);
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  const answer = async ({ requestId, request, responseStatusCode, responseHeaders }) => {
    const path = new URL(request.url).pathname;
    if (!path.startsWith("/api/")) return cdp.send("Fetch.continueRequest", { requestId });
    if (request.method !== "GET") {
      blocked.add(`${request.method} ${path}`);
      return cdp.send("Fetch.failRequest", { requestId, errorReason: "BlockedByClient" });
    }
    const lengthen = (LONG || lengthenNow) && /^\/api\/(entities|option-lists)\//.test(path);
    if (path !== "/api/settings" && !lengthen) return cdp.send("Fetch.continueRequest", { requestId });
    if (responseStatusCode === undefined) return cdp.send("Fetch.continueRequest", { requestId, interceptResponse: true });
    const { body, base64Encoded } = await cdp.send("Fetch.getResponseBody", { requestId });
    let json = null;
    try {
      json = JSON.parse(base64Encoded ? Buffer.from(body, "base64").toString() : body);
    } catch {}
    if (json === null || responseStatusCode >= 400) return cdp.send("Fetch.continueResponse", { requestId });
    const changed = lengthen ? lengthened(json) : { ...json, theme };
    return cdp.send("Fetch.fulfillRequest", {
      requestId,
      responseCode: responseStatusCode,
      responseHeaders: responseHeaders.filter((h) => !/^content-(length|encoding)$/i.test(h.name)),
      body: Buffer.from(JSON.stringify(changed)).toString("base64"),
    });
  };
  cdp.on("Fetch.requestPaused", (event) => answer(event).catch(() => {}));
  await cdp.send("Fetch.enable", { patterns: [{ urlPattern: "*/api/*" }] });
  trackRequests(page);
  page.setDefaultTimeout(5000);
  for (const target of shown) {
    const label = target.label ?? target.path;
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        lengthenNow = target.long === true;
        await page.goto(BASE + target.path);
        await settle(page);
        const applied = await page.evaluate(() => (document.documentElement.classList.contains("dark") ? "dark" : "light"));
        if (applied !== theme) throw new Error(`page shows ${applied}, not ${theme}`);
        if (target.press) {
          await page.getByRole("button", { name: target.press, exact: true }).filter({ visible: true }).first().click();
          await settle(page);
        }
        const visibleButton = (name) => page.getByRole("button", { name, exact: true }).filter({ visible: true }).first();
        if (target.open) {
          if (target.optional && !(await visibleButton(target.open).isVisible())) break;
          await visibleButton(target.open).click();
          await page.locator("[role=dialog]").first().waitFor();
          await settle(page);
          if (target.step) {
            await page.locator("[role=dialog]").getByRole("button", { name: target.step, exact: true }).first().click();
            await page.locator("[role=dialog] [cmdk-item]").first().waitFor();
            await settle(page);
          }
          if (target.hover && !phone)
            await page
              .locator(`[role=dialog] ${target.hover}`)
              .first()
              .hover()
              .catch(() => {});
        }
        const issues = target.menu ? await walkMenu(page, target, true) : [...(await page.evaluate(measure, width)), ...(await page.evaluate(measureContrast))];
        if (phone && !target.menu && theme === themes[0]) issues.push(...(await comparePointers(page)));
        const short = [];
        if (target.menu) {
          if (target.select) {
            await page.goto(BASE + target.path);
            await settle(page);
          }
          await page.setViewportSize({ width, height: SHORT });
          short.push(...(await walkMenu(page, target, false)));
          await page.setViewportSize({ width, height: TALL });
        }
        for (const issue of issues) found.push({ label, width, theme, ...issue });
        for (const issue of short) found.push({ label, width: `${width}x${SHORT}`, theme, ...issue });
        break;
      } catch (error) {
        if (attempt === 2) failed.push(`${label} @${width} ${theme}: ${error.message.split("\n")[0]}`);
      }
    }
  }
  await context.close();
  checked += shown.length;
  console.error(`checked ${checked} of ${total} pages, last ${shown.length} @${width} ${theme}`);
  return found;
}

const browser = await chromium.launch();
const started = Date.now();
const failed = [];
const pages = await targets(browser);
const blocked = new Set();
const jobs = themes.flatMap((theme) =>
  widths.flatMap((width) => Array.from({ length: Math.ceil(pages.length / CHUNK) }, (_, i) => ({ theme, width, shown: pages.slice(i * CHUNK, (i + 1) * CHUNK) }))),
);
const total = jobs.reduce((n, job) => n + job.shown.length, 0);
let checked = 0;
const results = [];
let next = 0;
await Promise.all(
  Array.from({ length: WORKERS }, async () => {
    while (next < jobs.length) {
      const at = next++;
      results[at] = await runJob(jobs[at]);
    }
  }),
);
const found = results.flat();
await browser.close();

for (const i of found) console.log(`${i.label} @${i.width} ${i.theme} ${i.rule}: ${i.what}`);
for (const f of failed) console.log(`could not check ${f}`);
if (blocked.size) console.log(`blocked writes (the app tried to save while being checked): ${[...blocked].join(", ")}`);
console.log(`\n${found.length} issues on ${pages.length} pages x ${widths.length} widths x ${themes.length} themes in ${Math.round((Date.now() - started) / 1000)}s`);
for (const theme of themes) {
  const counts = {};
  for (const i of found) if (i.theme === theme) counts[i.rule] = (counts[i.rule] ?? 0) + 1;
  console.log(
    `  ${theme}: ${
      Object.entries(counts)
        .map(([rule, n]) => `${rule} ${n}`)
        .join(", ") || "none"
    }`,
  );
}
process.exit(found.length || failed.length ? 1 : 0);
