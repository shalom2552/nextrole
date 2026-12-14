import { chromium } from "playwright";
import { phone, phoneThrottling } from "./perf/phone.mjs";

const BASE = process.env.UI_FLOWS_BASE || "http://web-dev:5173";
const THROTTLED = process.env.UI_FLOWS_THROTTLE !== "0";
const QUIET_MS = 1000;
const SETTLE_MS = 15000;
const SLOW_MS = 60000;
const HOLD_MS = 1500;
const AIM_MS = 400;
const TAG = "ui-flows";
const filters = process.argv.slice(2).map((a) => a.toLowerCase());

async function api(method, path, body) {
  const res = await fetch(BASE + path, { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const json = await res.json().catch(() => null);
  if (!res.ok) throw new Error(`${method} ${path}: ${res.status} ${JSON.stringify(json)}`);
  return json;
}

function localDay(date) {
  const pad = (n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

const taskOn = (day, title) => ({ title, state: "open", day: { at: `${day}T00:00:00.000Z`, timed: false, repeat: "never", days: [], anchor: null } });

function blockOn(day, fromHour, toHour, name, repeat = "never") {
  const at = (hour) => new Date(`${day}T${String(hour).padStart(2, "0")}:00:00`).toISOString();
  return { name, start: { at: at(fromHour), timed: true, repeat, days: [], anchor: null }, end: at(toHour) };
}

function dayBefore(day) {
  const date = new Date(`${day}T12:00:00`);
  date.setDate(date.getDate() - 1);
  return localDay(date);
}

function recorder(read, arg) {
  const helpers = {
    visible: (e) => {
      if (!e) return false;
      const r = e.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && e.checkVisibility({ opacityProperty: true, visibilityProperty: true });
    },
    px: (value) => Number.parseFloat(value) || 0,
  };
  const log = [];
  let last = null;
  const take = () => {
    const state = JSON.stringify(read(helpers, arg));
    if (state === last) return;
    last = state;
    log.push({ at: Math.round(performance.now()), state: JSON.parse(state) });
  };
  let on = true;
  const observer = new MutationObserver(take);
  observer.observe(document, { subtree: true, childList: true, attributes: true, characterData: true });
  const frame = () => {
    if (!on) return;
    take();
    requestAnimationFrame(frame);
  };
  take();
  requestAnimationFrame(frame);
  window.__flowStates = {
    log,
    stop: () => {
      take();
      on = false;
      observer.disconnect();
      return log;
    },
  };
}

function tickState(h, title) {
  return [...document.querySelectorAll(`[data-tick][aria-label="${CSS.escape(title)}"]`)].filter(h.visible).map((tick) => tick.getAttribute("aria-checked"));
}

function focusState() {
  const e = document.activeElement;
  if (!e?.matches("input, textarea, [contenteditable]:not([contenteditable=false])")) return "no text box";
  return `${e.tagName.toLowerCase()} ${e.getAttribute("name") ?? e.getAttribute("aria-label") ?? ""}`.trim();
}

function heldState(h) {
  const root = getComputedStyle(document.documentElement);
  const below = h.px(root.getPropertyValue("--spacing-calendar-item-below")) * h.px(root.fontSize);
  const handles = [...document.querySelectorAll("[data-slot=calendar-handle]")].filter(h.visible).map((handle) => {
    const block = handle.parentElement.querySelector(`button[data-slot=calendar-item][data-item-id="${handle.dataset.itemId}"]`);
    const ring = getComputedStyle(handle, "::before");
    const size = h.px(ring.height);
    const shift = ring.translate === "none" ? "0" : (ring.translate.split(" ")[1] ?? "0");
    const centre = handle.getBoundingClientRect().top + handle.clientTop + h.px(ring.top) + size / 2 + (shift.endsWith("%") ? (h.px(shift) / 100) * size : h.px(shift));
    const edge = block ? block.getBoundingClientRect().bottom + below : Number.NaN;
    return { id: handle.dataset.itemId, ringFromEdge: Math.round((centre - edge) * 10) / 10 };
  });
  const left = [...document.querySelectorAll("[data-slot=calendar-ghost], [data-slot=calendar-draft]")].filter(h.visible).map((e) => e.dataset.slot);
  return { handles, left };
}

function savedNameState(h, { tag, on }) {
  const panel = [...document.querySelectorAll("[role=dialog] [data-slot=panel-name]")].find(h.visible);
  const box = panel?.querySelector("textarea, input");
  const grid = [...document.querySelectorAll("[data-slot=calendar] [data-slot=calendar-item]")]
    .filter((item) => h.visible(item) && item.dataset.itemId?.endsWith(`:${on}`) && item.textContent.includes(tag))
    .map((item) => item.querySelector("span")?.textContent ?? item.textContent);
  return { panel: box ? box.value : (panel?.textContent ?? null), grid };
}

function routineMoveState(h, { tag }) {
  return {
    prompt: [...document.querySelectorAll("[role=alertdialog]")].some(h.visible),
    items: [...document.querySelectorAll("[data-slot=calendar] [data-slot=calendar-item]")]
      .filter((item) => h.visible(item) && item.textContent.includes(tag))
      .map((item) => ({ id: item.dataset.itemId, routine: item.querySelector("[data-slot=routine-mark]") !== null, time: item.querySelector("[data-clock=long]")?.textContent ?? "" })),
  };
}

function plannerState(h, { tag }) {
  const items = [...document.querySelectorAll("[data-slot=calendar] [data-slot=calendar-item]")].filter((item) => h.visible(item) && item.textContent.includes(tag));
  const box = [...document.querySelectorAll("[role=dialog] [data-slot=panel-name] textarea")].find(h.visible);
  return {
    copies: items.map((item) => `${item.closest("fieldset")?.getAttribute("aria-label")} ${item.querySelector("span")?.textContent ?? ""}`),
    panel: box?.value ?? null,
  };
}

function pageState() {
  return `${location.pathname} ${document.querySelector("h1")?.textContent ?? ""}`;
}

function weekdayState(h) {
  const tab = [...document.querySelectorAll("[role=tab][aria-selected=true]")].find(h.visible);
  const column = [...document.querySelectorAll("[data-slot=calendar-day]")].find((each) => !each.closest("[inert]"));
  return `${tab?.getAttribute("aria-label")?.split(",")[0] ?? "none"} / ${column?.getAttribute("aria-label") ?? "none"}`;
}

function goalCountState(h, { tag }) {
  const row = [...document.querySelectorAll("[data-slot=docked-panel] [data-slot=goal-line]")].find((each) => h.visible(each) && each.textContent.includes(tag));
  return row?.querySelector(".sr-only")?.textContent ?? null;
}

function goalNamesState(h, { tag }) {
  return [...document.querySelectorAll("textarea[name=goals-name]")]
    .filter(h.visible)
    .map((box) => box.value)
    .filter((name) => name.startsWith(tag))
    .join(", ");
}

function promptState(h) {
  return [...document.querySelectorAll("[role=alertdialog]")].filter(h.visible).map((dialog) => dialog.querySelector("h2")?.textContent ?? "alert");
}

function mentionState(h) {
  return {
    list: [...document.querySelectorAll("[cmdk-item]")].some(h.visible),
    panel: [...document.querySelectorAll("[role=dialog]")].some(h.visible),
    prompt: [...document.querySelectorAll("[role=alertdialog]")].some(h.visible),
    notes: document.activeElement?.closest("[contenteditable=true]")?.textContent ?? null,
  };
}

function mentionTapState(h, id) {
  return {
    list: [...document.querySelectorAll("[cmdk-item]")].some(h.visible),
    mention: [...document.querySelectorAll(`[contenteditable=true] a[href$="/${id}"]`)].some(h.visible),
    panel: [...document.querySelectorAll("[role=dialog]")].some(h.visible),
  };
}

function closeState(h) {
  return {
    panel: [...document.querySelectorAll("[role=dialog]")].some(h.visible),
    prompt: [...document.querySelectorAll("[role=alertdialog]")].some(h.visible),
  };
}

function pickedState(h, label) {
  return [...document.querySelectorAll(`[role=combobox][aria-label="${CSS.escape(label)}"]`)].filter(h.visible).map((trigger) => trigger.textContent);
}

function lateZeroTimers() {
  const later = window.setTimeout;
  window.setTimeout = (run, ms, ...rest) => later(run, ms || 300, ...rest);
}

function nameState(h) {
  const box = [...document.querySelectorAll("[name=blocks-name]")].find(h.visible);
  return { focus: document.activeElement === box ? "name" : (document.activeElement?.getAttribute("role") ?? document.activeElement?.tagName.toLowerCase()), name: box?.value ?? null };
}

const notesDoc = (text) => ({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text }] }] });

const mentionEditors = {
  "a Block's Notes": async (f) => {
    const block = await f.make("blocks", blockOn(f.today, 10, 11, `${TAG} mention`));
    await f.page.goto(`${BASE}/calendar?view=day&day=${f.today}&block=${block.id}`);
    return { box: f.page.locator("[role=dialog] [contenteditable=true]"), panel: true };
  },
  "a Note": async (f) => {
    const note = await f.make("notes", { title: `${TAG} mention note` });
    await f.page.goto(`${BASE}/notes/${note.id}`);
    return { box: f.page.locator("main [contenteditable=true]"), panel: false };
  },
  "a Contact's notes": async (f) => {
    const contact = await f.make("contacts", { name: `${TAG} mention contact` });
    await f.page.goto(`${BASE}/contacts/${contact.id}`);
    return { box: f.page.locator("main [contenteditable=true]"), panel: false };
  },
};

function mentionTapFlow(where) {
  return {
    name: `a tap on a name in the mention list in ${where} puts the mention in`,
    async run(f) {
      const { page } = f;
      const word = `Zyx${Math.random().toString(36).slice(2, 8)}`;
      const contact = await f.make("contacts", { name: `${word} ${TAG}` });
      const { box, panel } = await mentionEditors[where](f);
      await box.filter({ visible: true }).first().tap();
      await page.keyboard.type(`ask @${word}`);
      const option = page.locator("[cmdk-item]").filter({ visible: true, hasText: word }).first();
      await option.waitFor({ timeout: SLOW_MS });
      await f.watch(mentionTapState, contact.id);
      await option.tap();
      await page
        .locator(`[contenteditable=true] a[href$="/${contact.id}"]`)
        .filter({ visible: true })
        .first()
        .waitFor({ timeout: SLOW_MS })
        .catch(() => {});
      const states = await f.settle();
      const end = states.at(-1).state;
      f.expect(end.mention && !end.list && end.panel === panel, `the tap should put the mention in and close only the list, it ended ${JSON.stringify(end)}`);
      return states;
    },
  };
}

function mentionCloseFlow(how, close, where) {
  return {
    name: `${how} with the mention list open in ${where}`,
    async run(f) {
      const { page } = f;
      const { box, panel } = await mentionEditors[where](f);
      await box.filter({ visible: true }).first().tap();
      await page.keyboard.type("note @a");
      await page.locator("[cmdk-item]").filter({ visible: true }).first().waitFor();
      f.writes.length = 0;
      await f.watch(mentionState);
      await close(page);
      const states = await f.settle();
      const end = states.at(-1).state;
      f.expect(!end.list && end.panel === panel && !end.prompt, `only the list should close, it ended ${JSON.stringify(end)}`);
      f.expect(end.notes?.includes("note @a"), `the typed text should stay, the box holds ${JSON.stringify(end.notes)}`);
      f.expect(
        states.every((s) => !s.state.prompt),
        "it asked to discard",
      );
      f.expect(f.writes.length === 0, `it saved: ${f.writes.join(", ")}`);
      return states;
    },
  };
}

async function openNewBlock(f) {
  await f.page.goto(`${BASE}/calendar?view=day`);
  await f.page.getByRole("button", { name: "New Block", exact: true }).filter({ visible: true }).first().tap();
  return f.page.locator("[role=dialog]").filter({ visible: true }).last();
}

const closings = {
  Back: (page) => page.evaluate(() => history.back()),
  Escape: (page) => page.keyboard.press("Escape"),
  "a tap outside": (page) => page.touchscreen.tap(200, 40),
};

function unnamedCloseFlow(how) {
  return {
    name: `${how} on a new Block with a Link and no name asks, and Discard saves nothing`,
    async run(f) {
      const { page } = f;
      await newBlockWithLink(f);
      f.writes.length = 0;
      await closings[how](page);
      await page.getByRole("button", { name: "Discard", exact: true }).tap();
      await f.watch(closeState);
      const states = await f.settle();
      const end = states.at(-1).state;
      f.expect(!end.panel && !end.prompt, `the panel should close after Discard, it ended ${JSON.stringify(end)}`);
      f.expect(f.writes.length === 0, `it saved: ${f.writes.join(", ")}`);
      return states;
    },
  };
}

function namedCloseFlow(how) {
  return {
    name: `${how} on a new Block with a name saves it once with no question`,
    async run(f) {
      await openNewBlock(f);
      await f.page.locator("[name=blocks-name]").filter({ visible: true }).first().tap();
      await f.page.keyboard.type(`${TAG} named ${how}`);
      f.writes.length = 0;
      await f.watch(closeState);
      await closings[how](f.page);
      const states = await f.settle();
      f.expect(
        states.every((s) => !s.state.prompt),
        "it asked to discard",
      );
      f.expect(!states.at(-1).state.panel, "the panel should close");
      f.expect(f.writes.length === 1 && f.writes[0] === "POST /api/entities/blocks", `one create, saw ${f.writes.join(", ") || "none"}`);
      return states;
    },
  };
}

function renameCloseState(h, { tag }) {
  const box = [...document.querySelectorAll("[role=dialog] [data-slot=panel-name] textarea")].find(h.visible);
  return {
    panel: [...document.querySelectorAll("[role=dialog]")].some(h.visible),
    name: box?.value ?? null,
    grid: [...document.querySelectorAll("[data-slot=calendar] [data-slot=calendar-item]")]
      .filter((item) => h.visible(item) && !item.closest("[inert]") && item.textContent.includes(tag))
      .map((item) => item.querySelector("span")?.textContent ?? ""),
  };
}

async function tapItem(page, tag, mouse = false) {
  const selector = "[data-slot=calendar] button[data-slot=calendar-item]";
  await page.waitForFunction(({ s, t }) => [...document.querySelectorAll(s)].some((e) => !e.closest("[inert]") && e.textContent.includes(t)), { s: selector, t: tag });
  const box = await page.evaluate(
    ({ s, t }) => {
      const e = [...document.querySelectorAll(s)].find((each) => !each.closest("[inert]") && each.textContent.includes(t));
      e.scrollIntoView({ block: "center", behavior: "instant" });
      const r = e.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    },
    { s: selector, t: tag },
  );
  await page.waitForTimeout(AIM_MS);
  await (mouse ? page.mouse.click(box.x, box.y) : page.touchscreen.tap(box.x, box.y));
}

const renamePlaces = {
  "the Calendar": async (f, tag, mouse) => {
    const block = await f.make("blocks", blockOn(f.today, 10, 11, tag));
    await f.page.goto(`${BASE}/calendar?view=day&day=${f.today}`);
    await tapItem(f.page, tag, mouse);
    return `PATCH /api/entities/blocks/${block.id}`;
  },
  "the Planner": async (f, tag, mouse) => {
    const routine = await f.routine({ name: tag, color: null, start: "10:00", end: "11:00", days: [new Date().getDay()] });
    await f.page.goto(`${BASE}/planner`);
    await tapItem(f.page, tag, mouse);
    return `PATCH /api/routine/${routine.id}`;
  },
};

const renameClosings = {
  Back: (f) => closings.Back(f.page),
  "a drag down": async (f) => {
    const box = await f.page.locator("[data-slot=drawer-content]").filter({ visible: true }).boundingBox();
    await slowDrag(f, box.x + box.width / 2, box.y + 8, box.height / 3);
  },
  "a tap outside": (f) => closings["a tap outside"](f.page),
  "the close button": (f) => f.page.getByRole("dialog").getByRole("button", { name: "Close", exact: true }).click(),
};

function renameCloseFlow(where, how) {
  const desktop = how === "the close button";
  return {
    name: `a name typed in a Block's ${desktop ? "panel" : "sheet"} in ${where} saves once on ${how}`,
    desktop,
    async run(f) {
      const { page } = f;
      const tag = `${TAG} rename ${how}`;
      const write = await renamePlaces[where](f, tag, desktop);
      const box = page.locator("[role=dialog] [data-slot=panel-name] textarea").filter({ visible: true }).first();
      await box.waitFor();
      await page.waitForFunction(() => !document.querySelector("[data-slot=drawer-content][data-entering]"));
      await page.waitForTimeout(QUIET_MS);
      await (desktop ? box.click() : box.tap());
      await page.keyboard.press("Control+End");
      await page.keyboard.type(" Q");
      f.writes.length = 0;
      await f.watch(renameCloseState, { tag });
      await renameClosings[how](f);
      const states = await f.settle();
      const end = states.at(-1).state;
      f.expect(!end.panel, `the sheet should close, it ended ${JSON.stringify(end)}`);
      f.expect(f.writes.length === 1 && f.writes[0] === write, `one save of the name, saw ${f.writes.join(", ") || "none"}`);
      f.expect(end.grid.length > 0 && end.grid.every((name) => name === `${tag} Q`), `the grid should show the typed name, it shows ${JSON.stringify(end.grid)}`);
      return states;
    },
  };
}

function openedState(h) {
  return [...document.querySelectorAll("[role=dialog]")].filter(h.visible).map((dialog) => dialog.querySelector("h2")?.textContent ?? "dialog");
}

function failedState(h, message) {
  const box = [...document.querySelectorAll("[role=dialog] [name=blocks-name]")].find(h.visible);
  return {
    panel: [...document.querySelectorAll("[role=dialog]")].some(h.visible),
    name: box?.value ?? null,
    error: [...document.querySelectorAll("[role=dialog]")].some((dialog) => h.visible(dialog) && dialog.textContent.includes(message)),
  };
}

function sheetState(h) {
  const sheet = [...document.querySelectorAll("[data-slot=drawer-content]")].find(h.visible);
  const scroller = sheet && [...sheet.querySelectorAll("*")].find((e) => e.scrollHeight > e.clientHeight + 1 && ["auto", "scroll"].includes(getComputedStyle(e).overflowY));
  return { open: Boolean(sheet), scrolled: Math.round(scroller?.scrollTop ?? 0) };
}

async function slowDrag(f, x, fromY, by) {
  const steps = 24;
  await f.cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y: fromY }] });
  for (let step = 1; step <= steps; step += 1) {
    await f.page.waitForTimeout(40);
    await f.cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y: fromY + (by * step) / steps }] });
  }
  await f.page.waitForTimeout(40);
  await f.cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
}

const sheetDragFlow = {
  name: "a slow drag down of an eighth of a sheet closes it, a sixteenth does not, and a scroll in a tall sheet never closes it",
  async run(f) {
    const { page } = f;
    const notes = { type: "doc", content: Array.from({ length: 40 }, (_, at) => ({ type: "paragraph", content: [{ type: "text", text: `Line ${at + 1} of a long note` }] })) };
    const block = await f.make("blocks", { ...blockOn(f.today, 10, 11, `${TAG} sheet drag`), notes });
    const open = async () => {
      await page.goto(`${BASE}/calendar?view=day&day=${f.today}&block=${block.id}`);
      const sheet = page.locator("[data-slot=drawer-content]").filter({ visible: true });
      await sheet.waitFor();
      await page.waitForFunction(() => !document.querySelector("[data-slot=drawer-content][data-entering]"));
      await page.waitForTimeout(AIM_MS);
      return sheet.boundingBox();
    };
    let box = await open();
    await f.watch(sheetState);
    const scroller = await page.evaluate(() => {
      const sheet = document.querySelector("[data-slot=drawer-content]");
      const found = [...sheet.querySelectorAll("*")].find((e) => e.scrollHeight > e.clientHeight + 1 && ["auto", "scroll"].includes(getComputedStyle(e).overflowY));
      const r = found?.getBoundingClientRect();
      return r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null;
    });
    f.expect(scroller !== null, "the sheet should be tall enough to scroll");
    if (scroller) {
      await slowDrag(f, scroller.x, scroller.y + 120, -240);
      await slowDrag(f, scroller.x, scroller.y - 120, 400);
    }
    const scrolledStates = await f.settle();
    f.expect(
      scrolledStates.some((s) => s.state.scrolled > 0),
      "the sheet never scrolled",
    );
    f.expect(
      scrolledStates.every((s) => s.state.open),
      "a scroll in the sheet closed it",
    );
    box = await open();
    await f.watch(sheetState);
    await slowDrag(f, box.x + box.width / 2, box.y + 8, box.height / 16);
    const short = await f.settle();
    f.expect(short.at(-1).state.open, `a slow drag of ${Math.round(box.height / 16)}px closed the ${Math.round(box.height)}px sheet`);
    await f.watch(sheetState);
    await slowDrag(f, box.x + box.width / 2, box.y + 8, box.height / 8 + 8);
    const long = await f.settle();
    f.expect(!long.at(-1).state.open, `a slow drag of ${Math.round(box.height / 8 + 8)}px left the ${Math.round(box.height)}px sheet open`);
    return [...scrolledStates, ...short, ...long];
  },
};

async function holdCreate(page, answer) {
  let release = () => {};
  const released = new Promise((resolve) => {
    release = resolve;
  });
  await page.route("**/api/entities/blocks", async (route) => {
    if (route.request().method() !== "POST") return route.fallback();
    await released;
    await answer(route);
  });
  return release;
}

const failedCreateFlow = {
  name: "Back on a new Block whose save then fails brings it back open with its name and the error",
  async run(f) {
    const { page } = f;
    const refused = `${TAG} refused this save`;
    const release = await holdCreate(page, (route) => route.fulfill({ status: 500, json: { message: refused } }));
    const panel = await openNewBlock(f);
    await page.locator("[name=blocks-name]").filter({ visible: true }).first().tap();
    const name = `${TAG} refused`;
    await page.keyboard.type(name);
    await f.watch(failedState, refused);
    await closings.Back(page);
    await panel.waitFor({ state: "hidden", timeout: SLOW_MS });
    release();
    await page.locator("[role=dialog]").filter({ visible: true, hasText: refused }).waitFor({ timeout: SLOW_MS });
    const states = await f.settle();
    const end = states.at(-1).state;
    f.expect(
      states.some((s) => !s.state.panel),
      "the panel never closed",
    );
    f.expect(end.panel && end.name === name && end.error, `it should come back open with its name and the error, it ended ${JSON.stringify(end)}`);
    return states;
  },
};

const slowCreateFlow = {
  name: "Notes typed while a new Block's save is on its way are saved after it, also once Back closed it",
  async run(f) {
    const { page } = f;
    const release = await holdCreate(page, (route) => route.continue());
    const created = page
      .waitForResponse((response) => response.url().endsWith("/api/entities/blocks") && response.request().method() === "POST", { timeout: SLOW_MS })
      .then((response) => response.json());
    const panel = await openNewBlock(f);
    await page.locator("[name=blocks-name]").filter({ visible: true }).first().tap();
    await page.keyboard.type(`${TAG} slow`);
    await panel.locator("[contenteditable=true]").tap();
    await page.waitForFunction(() => document.activeElement?.closest("[contenteditable=true]"));
    f.expect(f.writes.includes("POST /api/entities/blocks"), `the name should have gone out on leaving its box, saw ${f.writes.join(", ") || "none"}`);
    await page.keyboard.type("typed while saving");
    await f.watch(closeState);
    await closings.Back(page);
    await panel.waitFor({ state: "hidden", timeout: SLOW_MS });
    const patched = page.waitForResponse((response) => response.request().method() === "PATCH" && response.url().includes("/api/entities/blocks/"), { timeout: SLOW_MS }).catch(() => null);
    release();
    const { data } = await created;
    await patched;
    const states = await f.settle();
    const saved = await api("GET", `/api/entities/blocks/${data.id}`);
    f.expect(JSON.stringify(saved.values.notes ?? null).includes("typed while saving"), `the notes should be saved after the create, the Block holds ${JSON.stringify(saved.values.notes ?? null)}`);
    f.expect(
      states.every((s) => !s.state.prompt),
      "it asked to discard",
    );
    return states;
  },
};

async function addLink(page, name) {
  const panel = page.locator("[role=dialog]").filter({ visible: true }).last();
  await panel.getByRole("button", { name: "Add Link", exact: true }).tap();
  if (name) await page.getByPlaceholder("Search").filter({ visible: true }).last().fill(name);
  const option = page.locator("[role=option]").filter({ visible: true });
  await (name ? option.filter({ hasText: name }) : option).first().tap();
  await page.locator("[role=option]").first().waitFor({ state: "hidden" });
}

async function newBlockWithLink(f) {
  const { page } = f;
  await page.goto(`${BASE}/calendar?view=day`);
  await page.getByRole("button", { name: "New Block", exact: true }).filter({ visible: true }).first().tap();
  await addLink(page);
  await page.locator("[name=blocks-name]").filter({ visible: true }).first().tap();
}

function linkState(h) {
  const group = [...document.querySelectorAll("[role=dialog] fieldset[aria-label=Links], main fieldset[aria-label=Links]")].find(h.visible);
  return group ? [...group.querySelectorAll("a")].map((link) => link.textContent) : null;
}

const show = (states) => states.map((s) => `${JSON.stringify(s.state)} @${s.at - states[0].at}ms`).join(" -> ");

function tickFlow(where, path, opener) {
  return {
    name: `tick in ${where}`,
    async run(f) {
      const title = `${TAG} tick in ${where}`;
      await f.make("tasks", taskOn(f.today, title));
      await f.page.goto(BASE + path);
      if (opener) await f.page.locator(opener).filter({ visible: true }).first().tap();
      const target = f.page
        .locator(`${opener ? "[role=dialog]" : "main"} [data-tick][aria-label="${title}"]`)
        .filter({ visible: true })
        .first();
      await target.waitFor();
      await f.watch(tickState, title);
      await target.tap();
      const states = await f.settle();
      f.expect(states.length === 2 && states[1].state.every((v) => v === "true"), `the tick should change once, it changed ${states.length - 1} times`);
      return states;
    },
  };
}

function nameEnterFlow(where, open) {
  return {
    name: `Enter in ${where}`,
    async run(f) {
      const name = await open(f);
      await name.tap();
      await f.page.keyboard.press("End");
      await f.page.keyboard.type(` ${TAG}`);
      f.writes.length = 0;
      await f.watch(focusState);
      await f.page.keyboard.press("Enter");
      const states = await f.settle();
      f.expect(f.writes.length === 1, `one save request, saw ${f.writes.length}: ${f.writes.join(", ") || "none"}`);
      f.expect(states.at(-1).state === "no text box", `focus should leave ${where}, it ended in ${states.at(-1).state}`);
      return states;
    },
  };
}

function repeatSaveFlow(scope) {
  return {
    name: `save a repeating Block's draft for ${scope}`,
    async run(f) {
      const tag = `${TAG} repeat`;
      const block = await f.make("blocks", blockOn(dayBefore(f.today), 10, 11, `${tag} old`, "daily"));
      const { page } = f;
      await page.goto(`${BASE}/calendar?view=day&day=${f.today}&block=${block.id}&on=${f.today}`);
      const name = page.locator("[role=dialog] [data-slot=panel-name] textarea").filter({ visible: true }).first();
      await name.tap();
      await page.keyboard.press("ControlOrMeta+a");
      await page.keyboard.type(`${tag} new`);
      await page.locator("[role=dialog] h3").filter({ visible: true }).first().tap();
      await page.getByRole("button", { name: "Save", exact: true }).filter({ visible: true }).first().tap();
      await page.route("**/api/entities/blocks/*/days/*", async (route) => {
        await new Promise((resolve) => setTimeout(resolve, 1000));
        await route.continue();
      });
      await f.watch(savedNameState, { tag, on: f.today });
      await page.getByRole("button", { name: scope, exact: true }).filter({ visible: true }).first().tap();
      const states = await f.settle();
      const fresh = (s) => s.state.grid.length > 0 && s.state.grid.every((title) => title === `${tag} new`);
      const panelBack = states.filter((s) => s.state.panel !== `${tag} new`);
      const gridBack = states.slice(Math.max(states.findIndex(fresh), 0)).filter((s) => !fresh(s));
      f.expect(panelBack.length === 0, `the panel should show the new name from Save on, it showed ${panelBack.map((s) => JSON.stringify(s.state.panel)).join(", ")}`);
      f.expect(gridBack.length === 0, `the grid flipped back after showing the new name: ${gridBack.map((s) => JSON.stringify(s.state.grid)).join(", ")}`);
      f.expect(fresh(states.at(-1)), `the grid should end on the new name, it shows ${JSON.stringify(states.at(-1).state.grid)}`);
      return states;
    },
  };
}

function dayAfter(day) {
  const date = new Date(`${day}T12:00:00`);
  date.setDate(date.getDate() + 1);
  return localDay(date);
}

function boardDropFlow(where, group, moved) {
  return {
    name: `a card held on the next column of ${where} drops there`,
    fullSpeed: true,
    async run(f) {
      const { page, cdp } = f;
      const task = await f.make("tasks", taskOn(f.today, `${TAG} board drop`));
      await page.goto(`${BASE}/tasks?type=kanban&${group}`);
      const card = page.locator("[data-slot=kanban-card]", { hasText: task.values.title }).first();
      await card.waitFor();
      await card.evaluate((e) => e.scrollIntoView({ block: "center" }));
      await page.waitForTimeout(QUIET_MS);
      const from = await card.evaluate((e) => {
        const r = e.getBoundingClientRect();
        return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      });
      const to = { x: page.viewportSize().width - 16, y: from.y };
      await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [from] });
      await page.waitForTimeout(HOLD_MS / 3);
      for (let step = 1; step <= 4; step++) {
        await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: from.x + ((to.x - from.x) * step) / 4, y: from.y }] });
        await page.waitForTimeout(16);
      }
      await page.waitForTimeout(AIM_MS);
      const written = page.waitForResponse((response) => response.request().method() === "PATCH", { timeout: SETTLE_MS }).catch(() => null);
      await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      await (await written)?.finished();
      const now = await api("GET", `/api/entities/tasks/${task.id}`);
      f.expect(moved(now, f), `the card should land on the column next to its own, it holds ${JSON.stringify({ state: now.values.state, day: now.values.day?.at })}`);
      return [];
    },
  };
}

const flows = [
  {
    name: "pick an option in a phone sheet shows it once, with zero-delay timers late",
    async run(f) {
      const { page } = f;
      const organization = await f.make("organizations", { name: `${TAG} option pick` });
      const [kind] = await api("GET", "/api/option-lists/organization-kinds");
      await page.addInitScript(lateZeroTimers);
      await page.goto(`${BASE}/organizations/${organization.id}`);
      const trigger = page.getByRole("combobox", { name: "Kind", exact: true }).filter({ visible: true }).first();
      await trigger.waitFor();
      await f.watch(pickedState, "Kind");
      await trigger.tap();
      await page.getByRole("option", { name: kind.name, exact: true }).filter({ visible: true }).first().tap();
      const states = await f.settle();
      const shown = states.map((s) => s.state[0]).filter((text, at, all) => text !== all[at - 1]);
      f.expect(shown.at(-1) === kind.name, `the pick never showed: ${shown.join(", ")}`);
      f.expect(shown.indexOf(kind.name) === shown.length - 1, `the field went back after showing the pick: ${shown.join(" -> ")}`);
      return states;
    },
  },
  {
    name: "a Routine Block moved on the Calendar asks nothing, shows without the Routine mark, leaves the Planner as it was, and Undo brings the Routine day back",
    async run(f) {
      const { page, cdp } = f;
      const tag = `${TAG} routine`;
      const values = { name: tag, color: null, start: "10:00", end: "11:00", days: [new Date().getDay()] };
      const routine = await f.routine(values);
      const key = `${routine.id}:${f.today}`;
      await page.goto(`${BASE}/calendar?view=day&day=${f.today}`);
      const selector = `button[data-slot=calendar-item][data-item-id="${key}"]`;
      await page.waitForFunction((s) => document.querySelector(s), selector);
      await page.evaluate((s) => document.querySelector(s).scrollIntoView({ block: "center", behavior: "instant" }), selector);
      await page.waitForTimeout(QUIET_MS);
      const box = await page.evaluate((s) => {
        const e = document.querySelector(s);
        const r = e.getBoundingClientRect();
        return { x: r.left + r.width / 2, y: r.top + r.height / 3, height: r.height, routine: e.querySelector("[data-slot=routine-mark]") !== null };
      }, selector);
      f.expect(box.routine, "the Routine day was not marked before the move");
      f.writes.length = 0;
      await f.watch(routineMoveState, { tag });
      await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [box] });
      await page.waitForTimeout(HOLD_MS / 3);
      for (let step = 1; step <= 4; step++) {
        await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: box.x, y: box.y + (box.height * step) / 4 }] });
        await page.waitForTimeout(16);
      }
      await page.waitForTimeout(AIM_MS);
      await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      const moved = await f.settle();
      const asked = moved.filter((s) => s.state.prompt);
      f.expect(asked.length === 0, "the move asked a question");
      f.expect(f.writes.length === 1 && f.writes[0] === `PATCH /api/entities/blocks/${routine.id}/days/${f.today}`, `one write for that day, saw ${f.writes.join(", ") || "none"}`);
      const end = moved.at(-1).state.items;
      f.expect(end.length === 1 && end[0].id !== key && !end[0].routine, `the moved Block should be one Block with no Routine mark, it shows ${JSON.stringify(end)}`);
      const [planned] = (await api("GET", `/api/routine?timeZone=${encodeURIComponent(f.timeZone)}`)).filter((each) => each.id === routine.id);
      f.expect(planned?.start === values.start && planned?.end === values.end && planned?.days.join() === values.days.join(), `the Planner changed: ${JSON.stringify(planned)}`);
      await f.watch(routineMoveState, { tag });
      await page.getByRole("button", { name: "Undo", exact: true }).filter({ visible: true }).first().tap();
      const undone = await f.settle();
      const back = undone.at(-1).state.items;
      f.expect(back.length === 1 && back[0].id === key && back[0].routine, `Undo should bring the Routine day back, it shows ${JSON.stringify(back)}`);
      return [...moved, ...undone];
    },
  },
  {
    name: "a Planner drag to the next column moves that one weekday once, and Undo puts it back",
    desktop: true,
    async run(f) {
      const { page } = f;
      const tag = `${TAG} planner drag`;
      const routine = await f.routine({ name: tag, color: null, start: "18:00", end: "19:00", days: [1] });
      await page.goto(`${BASE}/planner`);
      const selector = `button[data-slot=calendar-item][data-item-id="${routine.id}"]`;
      await page.waitForFunction((s) => document.querySelector(s), selector);
      await page.evaluate((s) => document.querySelector(s).scrollIntoView({ block: "center", behavior: "instant" }), selector);
      await page.waitForTimeout(QUIET_MS);
      const box = await page.evaluate((s) => {
        const r = document.querySelector(s).getBoundingClientRect();
        const column = document.querySelector(s).closest("fieldset").getBoundingClientRect();
        return { x: r.left + r.width / 2, y: r.top + r.height / 3, step: column.width };
      }, selector);
      f.writes.length = 0;
      await f.watch(plannerState, { tag });
      await page.mouse.move(box.x, box.y);
      await page.mouse.down();
      for (let step = 1; step <= 6; step++) await page.mouse.move(box.x + (box.step * step) / 6, box.y, { steps: 2 });
      await page.waitForTimeout(AIM_MS);
      await page.mouse.up();
      const moved = await f.settle();
      f.expect(f.writes.length === 1 && f.writes[0] === `PATCH /api/routine/${routine.id}`, `one write for the Routine Block, saw ${f.writes.join(", ") || "none"}`);
      const shown = moved.map((s) => s.state.copies.join(" | "));
      const landed = shown.indexOf(`Tuesday ${tag}`);
      f.expect(landed >= 0, `it never showed on Tuesday alone: ${shown.join(" -> ")}`);
      f.expect(landed < 0 || shown.slice(landed).every((copies) => copies === `Tuesday ${tag}`), `it left Tuesday after landing: ${shown.join(" -> ")}`);
      const [planned] = (await api("GET", `/api/routine?timeZone=${encodeURIComponent(f.timeZone)}`)).filter((each) => each.id === routine.id);
      f.expect(planned?.days.join() === "2" && planned.start === "18:00" && planned.end === "19:00", `the Routine Block should be on Tuesday at 18:00, it is ${JSON.stringify(planned)}`);
      await f.watch(plannerState, { tag });
      await page.getByRole("button", { name: "Undo", exact: true }).filter({ visible: true }).first().click();
      const undone = await f.settle();
      const back = undone.at(-1).state.copies;
      f.expect(back.length === 1 && back[0] === `Monday ${tag}`, `Undo should put it back on Monday, it shows ${JSON.stringify(back)}`);
      return [...moved, ...undone];
    },
  },
  {
    name: "a rename in the Planner panel saves once and every copy shows it",
    desktop: true,
    async run(f) {
      const { page } = f;
      const tag = `${TAG} planner rename`;
      const routine = await f.routine({ name: tag, color: null, start: "18:00", end: "19:00", days: [1, 2, 3] });
      await page.goto(`${BASE}/planner?block=${routine.id}`);
      const name = page.getByRole("dialog").getByRole("textbox", { name: "Name", exact: true });
      await name.waitFor();
      await page.waitForTimeout(QUIET_MS);
      f.writes.length = 0;
      await f.watch(plannerState, { tag });
      await name.fill(`${tag} renamed`);
      await name.press("Enter");
      const states = await f.settle();
      f.expect(f.writes.length === 1 && f.writes[0] === `PATCH /api/routine/${routine.id}`, `one write for the rename, saw ${f.writes.join(", ") || "none"}`);
      const end = states.at(-1).state;
      const renamed = ["Monday", "Tuesday", "Wednesday"].map((day) => `${day} ${tag} renamed`);
      f.expect(end.copies.join() === renamed.join() && end.panel === `${tag} renamed`, `every copy and the panel should show the new name, they show ${JSON.stringify(end)}`);
      const first = states.findIndex((s) => s.state.copies.join() === renamed.join());
      f.expect(first < 0 || states.slice(first).every((s) => s.state.copies.join() === renamed.join()), "a copy showed the old name again after the new one");
      return states;
    },
  },
  {
    name: "the Calendar's Planner button opens the Planner, and Back comes back to the Calendar",
    async run(f) {
      const { page } = f;
      await page.goto(`${BASE}/calendar`);
      const button = page.locator("[data-slot=list-toolbar]").getByRole("link", { name: "Planner", exact: true });
      await button.waitFor();
      await page.waitForTimeout(QUIET_MS);
      const once = (states, want) => {
        const shown = states.map((s) => s.state);
        const first = shown.indexOf(want);
        f.expect(first >= 0, `it never showed ${want}: ${shown.join(" -> ")}`);
        f.expect(first < 0 || shown.slice(first).every((each) => each === want), `it left ${want} after showing it: ${shown.join(" -> ")}`);
      };
      await f.watch(pageState);
      await button.tap();
      const opened = await f.settle();
      once(opened, "/planner Planner");
      await f.watch(pageState);
      await page.goBack();
      const back = await f.settle();
      once(back, "/calendar Calendar");
      f.expect(f.writes.length === 0, `opening the Planner and coming back should write nothing, saw ${f.writes.join(", ")}`);
      return [...opened, ...back];
    },
  },
  {
    name: "the phone weekday strip and a swipe change the day once",
    async run(f) {
      const { page, cdp } = f;
      await page.goto(`${BASE}/planner`);
      const tabs = page.getByRole("tab");
      await tabs.first().waitFor();
      await page.waitForTimeout(QUIET_MS);
      const names = await tabs.evaluateAll((all) => all.map((tab) => tab.getAttribute("aria-label").split(",")[0]));
      const swipeLeft = async () => {
        const box = await page.locator("[data-slot=calendar-scroller]").boundingBox();
        const y = box.y + box.height / 2;
        await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: box.x + box.width * 0.8, y }] });
        for (let step = 1; step <= 4; step++) await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: box.x + box.width * (0.8 - (0.6 * step) / 4), y }] });
        await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      };
      const once = (states, want) => {
        const shown = states.map((s) => s.state);
        const first = shown.indexOf(want);
        f.expect(first >= 0, `it never showed ${want}: ${shown.join(" -> ")}`);
        f.expect(first < 0 || shown.slice(first).every((each) => each === want), `it left ${want} after showing it: ${shown.join(" -> ")}`);
      };
      const errors = [];
      page.on("console", (message) => message.type() === "error" && errors.push(message.text()));
      await tabs.first().tap();
      await page.waitForTimeout(QUIET_MS);
      await f.watch(weekdayState);
      await tabs.last().tap();
      const picked = await f.settle();
      once(picked, `${names[6]} / ${names[6]}`);
      await f.watch(weekdayState);
      await swipeLeft();
      const wrapped = await f.settle();
      once(wrapped, `${names[0]} / ${names[0]}`);
      await f.watch(weekdayState);
      await swipeLeft();
      const swiped = await f.settle();
      once(swiped, `${names[1]} / ${names[1]}`);
      f.expect(errors.length === 0, `console errors: ${errors.join(" | ")}`);
      f.expect(f.writes.length === 0, `the strip and swipes should write nothing, saw ${f.writes.join(", ")}`);
      return [...picked, ...wrapped, ...swiped];
    },
  },
  {
    name: "a hand Goal + in the Calendar side panel changes its count once",
    desktop: true,
    async run(f) {
      const { page } = f;
      const tag = `${TAG} goal`;
      const goal = await f.post("/api/goals", { name: tag });
      await page.goto(`${BASE}/calendar?view=week`);
      const plus = page.getByRole("button", { name: `Count One for ${tag}`, exact: true });
      await plus.waitFor();
      await page.waitForTimeout(QUIET_MS);
      f.writes.length = 0;
      await f.watch(goalCountState, { tag });
      await plus.click();
      const states = await f.settle();
      f.expect(f.writes.length === 1 && f.writes[0] === `POST /api/goals/${goal.id}/ticks`, `one write for the count, saw ${f.writes.join(", ") || "none"}`);
      const shown = states.map((s) => s.state);
      const first = shown.indexOf("1 of 1");
      f.expect(first >= 0, `the count never showed 1 of 1: ${shown.join(" -> ")}`);
      f.expect(first < 0 || shown.slice(first).every((count) => count === "1 of 1"), `the count changed again after 1: ${shown.join(" -> ")}`);
      return states;
    },
  },
  {
    name: "two quick taps on a Custom Goal's trash in the Planner delete one Goal",
    async run(f) {
      const { page } = f;
      const tag = `${TAG} trash`;
      const first = await f.post("/api/goals", { name: `${tag} A` });
      await f.post("/api/goals", { name: `${tag} B` });
      await page.goto(`${BASE}/planner?show=goals`);
      const trash = page.getByRole("button", { name: `Delete ${tag} A`, exact: true });
      await trash.waitFor();
      await page.waitForTimeout(QUIET_MS);
      const box = await trash.boundingBox();
      f.writes.length = 0;
      await f.watch(goalNamesState, { tag });
      await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
      await page.waitForTimeout(60);
      await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
      const states = await f.settle();
      f.expect(f.writes.length === 1 && f.writes[0] === `DELETE /api/goals/${first.id}`, `one delete for the first Goal, saw ${f.writes.join(", ") || "none"}`);
      f.expect(states.at(-1)?.state === `${tag} B`, `the second Goal should stay, saw ${states.map((s) => s.state).join(" -> ")}`);
      return states;
    },
  },
  boardDropFlow("a day board", "group=day", (task, f) => task.values.day?.at?.slice(0, 10) === dayAfter(f.today)),
  boardDropFlow("a status board", "group=state", (task) => task.values.state === "done"),
  tickFlow("the Calendar day sheet", "/calendar?view=day", "[data-slot=calendar-day-summary]"),
  tickFlow("the Tasks list", "/tasks"),
  {
    name: "hold and release on a Block",
    async run(f) {
      const block = await f.make("blocks", blockOn(f.today, 10, 11, `${TAG} hold`));
      const { page, cdp } = f;
      await page.goto(`${BASE}/calendar?view=day&day=${f.today}`);
      const selector = `button[data-slot=calendar-item][data-item-id="${block.id}"]`;
      await page.waitForFunction((s) => document.querySelector(s), selector);
      await page.evaluate((s) => document.querySelector(s).scrollIntoView({ block: "center", behavior: "instant" }), selector);
      const box = await page.evaluate((s) => {
        const r = document.querySelector(s).getBoundingClientRect();
        return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      }, selector);
      f.writes.length = 0;
      await f.watch(heldState);
      await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [box] });
      await page.waitForTimeout(HOLD_MS);
      await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      const states = await f.settle();
      const shown = states.flatMap((s) => s.state.handles);
      f.expect(
        shown.some((handle) => handle.id === block.id),
        "the held Block never showed its handle",
      );
      const off = shown.filter((handle) => !(Math.abs(handle.ringFromEdge) <= 1));
      f.expect(off.length === 0, `the handle ring should sit on the Block's bottom edge, it sat ${[...new Set(off.map((handle) => handle.ringFromEdge))].join(", ")}px from it`);
      const end = states.at(-1).state;
      f.expect(end.left.length === 0 && end.handles.every((handle) => handle.id === block.id), `after release something stayed: ${JSON.stringify(end)}`);
      f.expect(f.writes.length === 0, `a hold with no move saved: ${f.writes.join(", ")}`);
      return states;
    },
  },
  {
    name: "after a hold, a tap on the Block's lower half opens it and changes nothing",
    async run(f) {
      const block = await f.make("blocks", blockOn(f.today, 10, 11, `${TAG} tap after hold`));
      const { page, cdp } = f;
      await page.goto(`${BASE}/calendar?view=day&day=${f.today}`);
      const selector = `button[data-slot=calendar-item][data-item-id="${block.id}"]`;
      await page.waitForFunction((s) => document.querySelector(s), selector);
      await page.evaluate((s) => document.querySelector(s).scrollIntoView({ block: "center", behavior: "instant" }), selector);
      const box = await page.evaluate((s) => {
        const r = document.querySelector(s).getBoundingClientRect();
        return { x: r.left + r.width / 2, y: r.top + r.height / 2, bottom: r.bottom };
      }, selector);
      await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [box] });
      await page.waitForTimeout(HOLD_MS);
      await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      await page.locator("[data-slot=calendar-handle]").filter({ visible: true }).waitFor();
      f.writes.length = 0;
      await f.watch(closeState);
      await page.touchscreen.tap(box.x, box.bottom - 6);
      const states = await f.settle();
      f.expect(states.at(-1).state.panel, `the tap should open the Block, it ended ${JSON.stringify(states.at(-1).state)}`);
      f.expect(f.writes.length === 0, `a tap saved: ${f.writes.join(", ")}`);
      return states;
    },
  },
  {
    name: "after a hold and drag, a tap on another Block opens it at once",
    async run(f) {
      const moved = await f.make("blocks", blockOn(f.today, 10, 11, `${TAG} dragged`));
      await f.make("blocks", blockOn(f.today, 13, 14, `${TAG} next`));
      const { page, cdp } = f;
      await page.goto(`${BASE}/calendar?view=day&day=${f.today}`);
      const selector = `button[data-slot=calendar-item][data-item-id="${moved.id}"]`;
      await page.waitForFunction((s) => document.querySelector(s), selector);
      await page.evaluate((s) => document.querySelector(s).scrollIntoView({ block: "center", behavior: "instant" }), selector);
      await page.waitForTimeout(QUIET_MS);
      const box = await page.evaluate((s) => {
        const r = document.querySelector(s).getBoundingClientRect();
        return { x: r.left + r.width / 2, y: r.top + r.height / 3, height: r.height };
      }, selector);
      await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [box] });
      await page.waitForTimeout(HOLD_MS / 3);
      for (let step = 1; step <= 4; step++) {
        await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: box.x, y: box.y + (box.height * step) / 4 }] });
        await page.waitForTimeout(16);
      }
      await page.waitForTimeout(AIM_MS);
      await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      await page.waitForTimeout(2000);
      f.writes.length = 0;
      await f.watch(openedState);
      await tapItem(page, `${TAG} next`);
      const states = await f.settle();
      f.expect(states.at(-1).state.join() === `${TAG} next`, `one tap should open the other Block, it ended ${JSON.stringify(states.at(-1).state)}`);
      f.expect(f.writes.length === 0, `the tap saved: ${f.writes.join(", ")}`);
      return states;
    },
  },
  ...Object.keys(renamePlaces).flatMap((where) => Object.keys(renameClosings).map((how) => renameCloseFlow(where, how))),
  nameEnterFlow("a new Block's name", async (f) => {
    await f.page.goto(`${BASE}/calendar?view=day`);
    await f.page.getByRole("button", { name: "New Block", exact: true }).filter({ visible: true }).first().tap();
    return f.page.locator("[name=blocks-name]").filter({ visible: true }).first();
  }),
  {
    name: "save a new Block that holds a Link",
    async run(f) {
      await newBlockWithLink(f);
      await f.page.keyboard.type(`${TAG} new with link`);
      f.writes.length = 0;
      await f.watch(promptState);
      await f.page.keyboard.press("Enter");
      const states = await f.settle();
      const prompted = states.filter((s) => s.state.length > 0);
      f.expect(prompted.length === 0, `saving asked ${JSON.stringify(prompted[0]?.state)}`);
      f.expect(f.writes.length === 1, `one save request, saw ${f.writes.length}: ${f.writes.join(", ") || "none"}`);
      return states;
    },
  },
  {
    name: "drop a new Block that holds a Link",
    async run(f) {
      const { page } = f;
      await newBlockWithLink(f);
      await page.keyboard.press("Escape");
      const discard = page.getByRole("button", { name: "Discard", exact: true });
      await discard.waitFor();
      await f.watch(promptState);
      await discard.tap();
      const states = await f.settle();
      const closed = states.findIndex((s) => s.state.length === 0);
      const prompted = closed < 0 ? [] : states.slice(closed).filter((s) => s.state.length > 0);
      f.expect(closed >= 0, "the question never closed");
      f.expect(prompted.length === 0, `after Discard it asked again: ${JSON.stringify(prompted[0]?.state)}`);
      const open = await page.locator("[role=dialog]").filter({ visible: true }).count();
      f.expect(open === 0, "the panel should close after Discard");
      return states;
    },
  },
  failedCreateFlow,
  slowCreateFlow,
  sheetDragFlow,
  namedCloseFlow("Back"),
  namedCloseFlow("Escape"),
  namedCloseFlow("a tap outside"),
  {
    name: "Back on a new Block with a Link and a name saves it once with no question",
    async run(f) {
      await newBlockWithLink(f);
      await f.page.keyboard.type(`${TAG} back with link`);
      f.writes.length = 0;
      await f.watch(closeState);
      await closings.Back(f.page);
      const states = await f.settle();
      f.expect(
        states.every((s) => !s.state.prompt),
        "it asked to discard",
      );
      f.expect(!states.at(-1).state.panel, "the panel should close");
      f.expect(f.writes.length === 1 && f.writes[0] === "POST /api/entities/blocks", `one create, saw ${f.writes.join(", ") || "none"}`);
      return states;
    },
  },
  ...["Back", "Escape", "a tap outside"].map(unnamedCloseFlow),
  {
    name: "Links in a Block's sheet take a Contact and a Note, lose one on a tap, and come back on Undo",
    async run(f) {
      const { page } = f;
      const contact = await f.make("contacts", { name: `${TAG} link contact` });
      const note = await f.make("notes", { title: `${TAG} link note` });
      const block = await f.make("blocks", blockOn(f.today, 10, 11, `${TAG} links`));
      const [c, n] = [contact.values.name, note.values.title];
      await page.goto(`${BASE}/calendar?view=day&day=${f.today}&block=${block.id}`);
      await page.locator("[role=dialog] fieldset[aria-label=Links]").filter({ visible: true }).waitFor();
      await f.watch(linkState);
      await addLink(page, c);
      await addLink(page, n);
      const removed = page.waitForResponse(
        (response) => response.request().method() === "PATCH" && response.request().postData()?.includes(note.id) && !response.request().postData()?.includes(contact.id),
      );
      await page
        .getByRole("button", { name: `Remove ${c}`, exact: true })
        .filter({ visible: true })
        .tap();
      await removed;
      await page.keyboard.press("Control+z");
      const states = await f.settle();
      const seen = states.map((s) => JSON.stringify(s.state));
      const wanted = [[], [c], [c, n], [n], [c, n]].map((names) => JSON.stringify(names));
      f.expect(JSON.stringify(seen) === JSON.stringify(wanted), `Links should go ${wanted.join(" -> ")}, went ${seen.join(" -> ")}`);
      const saved = await api("GET", `/api/entities/blocks/${block.id}`);
      f.expect(JSON.stringify(saved.values.links.map((link) => link.id)) === JSON.stringify([contact.id, note.id]), `saved Links are ${JSON.stringify(saved.values.links)}`);
      return states;
    },
  },
  {
    name: "deleting a linked Contact takes it out of a Task's Links, and Undo puts it back",
    async run(f) {
      const { page } = f;
      const contact = await f.make("contacts", { name: `${TAG} deleted contact` });
      const task = await f.make("tasks", { ...taskOn(f.today, `${TAG} linked task`), links: [{ type: "contacts", id: contact.id }] });
      const linkIds = async () => (await api("GET", `/api/entities/tasks/${task.id}`)).values.links.map((link) => link.id);
      await page.goto(`${BASE}/contacts/${contact.id}`);
      await page.getByRole("button", { name: "More Actions", exact: true }).filter({ visible: true }).first().tap();
      await page.getByRole("menuitem", { name: "Delete Contact" }).tap();
      await page.getByRole("alertdialog").getByRole("button", { name: "Delete", exact: true }).tap();
      await page.waitForURL((url) => !url.pathname.includes(contact.id));
      const after = await linkIds();
      f.expect(after.length === 0, `the deleted Contact is still linked: ${JSON.stringify(after)}`);
      await page.goto(`${BASE}/tasks/${task.id}`);
      await page.locator("main fieldset[aria-label=Links]").filter({ visible: true }).waitFor();
      await f.watch(linkState);
      await page.keyboard.press("Control+z");
      const states = await f.settle();
      f.expect(JSON.stringify(states.at(-1).state) === JSON.stringify([contact.values.name]), `after Undo the Task shows ${JSON.stringify(states.at(-1).state)}`);
      const back = await linkIds();
      f.expect(JSON.stringify(back) === JSON.stringify([contact.id]), `after Undo the Task links ${JSON.stringify(back)}`);
      return states;
    },
  },
  {
    name: "Name after Notes on a new Block takes the typing",
    async run(f) {
      const { page } = f;
      const panel = await openNewBlock(f);
      await panel.locator("[contenteditable=true]").first().tap();
      await page.keyboard.type("notes first");
      await f.watch(nameState);
      await panel.locator("[name=blocks-name]").tap();
      await page.keyboard.type("abc");
      const states = await f.settle();
      const end = states.at(-1).state;
      f.expect(end.focus === "name" && end.name === "abc", `Name should hold the typing, it ended ${JSON.stringify(end)}`);
      return states;
    },
  },
  {
    name: "notes ending in a mention word open with no mention list",
    async run(f) {
      const { page } = f;
      const block = await f.make("blocks", { ...blockOn(f.today, 10, 11, `${TAG} stored mention`), notes: notesDoc("ask @a") });
      await page.goto(`${BASE}/calendar?view=day&day=${f.today}`);
      await f.watch(mentionState);
      await page.locator(`button[data-slot=calendar-item][data-item-id="${block.id}"]`).filter({ visible: true }).first().tap();
      await page.locator("[role=dialog] [contenteditable=true]").filter({ visible: true }).first().waitFor();
      const states = await f.settle();
      f.expect(
        states.every((s) => !s.state.list),
        "the mention list showed with nothing typed",
      );
      return states;
    },
  },
  ...Object.keys(mentionEditors).flatMap((where) => [mentionCloseFlow("Back", closings.Back, where), mentionCloseFlow("Escape", closings.Escape, where), mentionTapFlow(where)]),
  nameEnterFlow("a Task's record name", async (f) => {
    const task = await f.make("tasks", taskOn(f.today, `${TAG} record name`));
    await f.page.goto(`${BASE}/tasks/${task.id}`);
    return f.page.locator("[data-slot=record-name] [data-slot=line-input]").filter({ visible: true }).first();
  }),
  repeatSaveFlow("This Block"),
  repeatSaveFlow("This and Following Blocks"),
  repeatSaveFlow("All Blocks"),
];

async function runFlow(browser, flow) {
  const context = await browser.newContext(flow.desktop ? { viewport: { width: 1440, height: 900 } } : phone);
  const page = await context.newPage();
  page.setDefaultTimeout(20000);
  page.setDefaultNavigationTimeout(90000);
  const cdp = await context.newCDPSession(page);
  if (THROTTLED && !flow.fullSpeed) await cdp.send("Emulation.setCPUThrottlingRate", { rate: phoneThrottling.cpu });
  const isApi = (request) => new URL(request.url()).pathname.startsWith("/api/");
  const changes = [];
  const undone = new Set();
  const answers = [];
  const inflight = new Set();
  const failures = [];
  const writes = [];
  page.on("request", (request) => {
    if (!isApi(request)) return;
    inflight.add(request);
    if (request.method() !== "GET") writes.push(`${request.method()} ${new URL(request.url()).pathname}`);
  });
  for (const done of ["requestfinished", "requestfailed"]) page.on(done, (request) => inflight.delete(request));
  page.on("response", (response) => {
    if (!isApi(response.request()) || response.request().method() === "GET") return;
    const at = changes.push(null) - 1;
    answers.push(
      response
        .json()
        .then((body) => {
          changes[at] = body?.change?.id ?? null;
          if (body?.undone?.id) undone.add(body.undone.id);
        })
        .catch(() => {}),
    );
  });
  const f = {
    page,
    cdp,
    writes,
    today: localDay(new Date()),
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    expect: (ok, what) => ok || failures.push(what),
    async make(type, values) {
      const at = changes.push(null) - 1;
      const { data, change } = await api("POST", `/api/entities/${type}`, values);
      changes[at] = change?.id ?? null;
      return data;
    },
    async post(path, body) {
      const at = changes.push(null) - 1;
      const { data, change } = await api("POST", path, body);
      changes[at] = change?.id ?? null;
      return data;
    },
    routine: (values) => f.post("/api/routine", { values, timeZone: f.timeZone }),
    watch: (read, arg) => page.evaluate(`(${recorder})(${read}, ${JSON.stringify(arg ?? null)})`),
    async settle() {
      const until = Date.now() + SETTLE_MS;
      let seen = -1;
      let since = Date.now();
      while (Date.now() < until) {
        const count = await page.evaluate(() => window.__flowStates.log.length);
        if (count !== seen || inflight.size) [seen, since] = [count, Date.now()];
        else if (Date.now() - since >= QUIET_MS) break;
        await page.waitForTimeout(100);
      }
      return page.evaluate(() => window.__flowStates.stop());
    },
  };
  const started = Date.now();
  let states = [];
  try {
    states = await flow.run(f);
  } catch (error) {
    failures.push(`stopped: ${error.message.split("\n")[0]}`);
  } finally {
    await Promise.all(answers);
    await context.close();
    for (const id of changes.filter((id) => id && !undone.has(id)).reverse()) {
      await api("POST", `/api/changes/${id}/undo`, {}).catch((error) => failures.push(`could not undo change ${id}: ${error.message}`));
    }
  }
  return { name: flow.name, failures, states, ms: Date.now() - started };
}

const chosen = flows.filter((flow) => !filters.length || filters.some((part) => flow.name.toLowerCase().includes(part)));
const browser = await chromium.launch();
const started = Date.now();
let failed = 0;
for (const flow of chosen) {
  const result = await runFlow(browser, flow);
  failed += result.failures.length ? 1 : 0;
  console.log(`${result.failures.length ? "FAIL" : "ok  "} ${result.name} (${Math.round(result.ms / 1000)}s)`);
  for (const failure of result.failures) console.log(`     ${failure}`);
  if (result.states?.length) console.log(`     states: ${show(result.states)}`);
}
await browser.close();
console.log(`\n${failed} of ${chosen.length} flows failed in ${Math.round((Date.now() - started) / 1000)}s on ${BASE}${THROTTLED ? `, phone at CPU ${phoneThrottling.cpu}x` : ""}`);
process.exit(failed ? 1 : 0);
