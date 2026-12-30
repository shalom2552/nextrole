import { rm } from "node:fs/promises";
import { chromium } from "playwright";
import { devApi, trackChanges } from "./dev-changes.mjs";

const BASE = "http://web-dev:5173";
const SIZE = { width: 1920, height: 1080 };
const OUT = ".browser/demo";
const FRAME_MS = 16;
const LONGEST_FRAME_MS = 40;
const KEY_MS = 25;
const PRESS_MS = 60;
const SETTLE_MS = 200;
const READ_MS = 1100;
const SCROLL_MS = 480;
const MOVE_MS = 150;
const MOVE_MS_PER_PX = 0.12;
const DRAG_SLOWER = 1.8;
const BRISK = 0.5;
const BULK_PACE = 0.7;
const BULK_ROWS = [1, 4, 5, 9, 12];

const api = devApi(BASE);
const today = new Date();
today.setHours(10, 47, 0, 0);
if ([0, 6].includes(today.getDay())) throw new Error("Record on a weekday: the seed leaves the weekend Calendar nearly empty.");

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: SIZE, colorScheme: "dark" });
const page = await context.newPage();
page.setDefaultTimeout(10000);
await page.clock.setFixedTime(today);
const changes = trackChanges(page, api);
const errors = [];
page.on("pageerror", (error) => errors.push(error.message));
page.on("console", (message) => message.type() === "error" && errors.push(message.text()));

let pointer = { x: SIZE.width / 2, y: SIZE.height / 2 };
let marked = [];
let pace = 1;

function drawPointer() {
  const style = document.createElement("style");
  style.textContent = `
    #demo-pointer, .demo-ripple { position: fixed; top: 0; left: 0; z-index: 2147483647; pointer-events: none; }
    #demo-pointer { width: 24px; height: 24px; margin: -2.5px 0 0 -4px; filter: drop-shadow(0 2px 5px rgb(0 0 0 / 0.7)); }
    .demo-ripple { width: 22px; height: 22px; margin: -11px 0 0 -11px; border: 2px solid rgb(96 165 250); border-radius: 50%; background: rgb(96 165 250 / 0.25); }
  `;
  const arrow = document.createElement("div");
  arrow.id = "demo-pointer";
  arrow.innerHTML =
    '<svg viewBox="0 0 24 24"><path d="M4 2.5L19.5 13.5L12.2 14.4L15.4 20.6L12.8 21.9L9.6 15.7L4.5 20.1V2.5Z" fill="#fff" stroke="#0f172a" stroke-width="1.8" stroke-linejoin="round"/></svg>';
  document.documentElement.append(style, arrow);
  const at = (event) => `${event.clientX}px ${event.clientY}px`;
  window.addEventListener("mousemove", (event) => (arrow.style.translate = at(event)), true);
  window.addEventListener(
    "mousedown",
    (event) => {
      const ripple = document.createElement("div");
      ripple.className = "demo-ripple";
      ripple.style.translate = at(event);
      document.documentElement.append(ripple);
      ripple.animate({ scale: [0.45, 2], opacity: [1, 0] }, { duration: 300, easing: "ease-out" }).finished.then(() => ripple.remove());
    },
    true,
  );
}

const pause = (ms) => page.waitForTimeout(ms * pace);
const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) ** 2);
const shown = (target) => target.filter({ visible: true }).first();
const slot = (name, within = page) => within.locator(`[data-slot="${name}"]`);
const button = (name, within = page) => within.getByRole("button", { name, exact: true });
const dialog = (name) => page.getByRole("dialog", { name });
const option = (text, within = page) => within.locator("[cmdk-item]").filter({ hasText: text });

async function glide(ms, step) {
  let last = performance.now();
  for (let t = 0; t < 1; ) {
    const now = performance.now();
    t = Math.min(1, t + Math.min(now - last, LONGEST_FRAME_MS) / ms);
    last = now;
    await step(ease(t));
    await page.waitForTimeout(FRAME_MS);
  }
}

async function moveTo({ x, y }, slower = 1) {
  const from = pointer;
  const far = Math.hypot(x - from.x, y - from.y);
  if (far < 1) return;
  await glide((MOVE_MS + far * MOVE_MS_PER_PX) * slower * pace, (t) => page.mouse.move(from.x + (x - from.x) * t, from.y + (y - from.y) * t));
  pointer = { x, y };
}

const appears = (target) => shown(target).waitFor();

async function boxOf(target) {
  await appears(target);
  return shown(target).boundingBox();
}

async function spot(target, across = 0.5) {
  await shown(target).scrollIntoViewIfNeeded();
  const box = await boxOf(target);
  return { x: box.x + box.width * across, y: box.y + box.height / 2 };
}

async function atPace(faster, steps) {
  pace = faster;
  await steps();
  pace = 1;
}

async function press(key) {
  await page.keyboard.press(key);
  await pause(SETTLE_MS);
}

async function click(target, across, settle = SETTLE_MS) {
  await moveTo(await spot(target, across));
  await moveTo(await spot(target, across));
  await pause(PRESS_MS);
  await page.mouse.down();
  await pause(PRESS_MS);
  await page.mouse.up();
  await pause(settle);
}

async function drag(from, to) {
  await moveTo(from);
  await pause(PRESS_MS);
  await page.mouse.down();
  await pause(PRESS_MS);
  await moveTo(to, DRAG_SLOWER);
  await pause(PRESS_MS);
  await page.mouse.up();
  await pause(PRESS_MS);
}

async function scroll(target, fraction) {
  const [from, to] = await target.evaluate((element, part) => [element.scrollTop, (element.scrollHeight - element.clientHeight) * part], fraction);
  await glide(SCROLL_MS, (t) => target.evaluate((element, top) => element.scrollTo({ top, behavior: "instant" }), from + (to - from) * t));
}

async function type(text) {
  await page.waitForFunction(() => document.activeElement?.matches("input, textarea, [contenteditable=true]"));
  await page.keyboard.type(text, { delay: KEY_MS * pace });
  await pause(SETTLE_MS);
}

async function jot(...lines) {
  await page.keyboard.type(lines.join("\n"));
  await pause(SETTLE_MS);
}

async function fill(box, text, across) {
  await click(box, across);
  await type(text);
}

async function pick(row, { typed, within = page } = {}) {
  if (typed) {
    await appears(within.locator("[data-picker-search]"));
    await type(typed);
  }
  await click(option(row, within));
}

async function choose(label, row, typed) {
  await click(page.getByRole("combobox", { name: label, exact: true }).or(button(label)));
  await pick(row, { typed });
}

async function loaded() {
  await page.waitForFunction(() => !document.querySelector('[role="status"][aria-label="Loading"]'));
  await pause(SETTLE_MS);
}

async function arriveAt(path) {
  await page.waitForURL((url) => path.test(url.pathname));
  await loaded();
}

async function goTo(path, within = page.locator('[data-sidebar="sidebar"]')) {
  await click(within.locator(`a[href^="${path}"]`));
  await arriveAt(new RegExp(`^${path}`));
}

async function command(typed, row, { shortcut = false, enter = false } = {}) {
  if (shortcut) await press("Control+k");
  else await click(button("Search or Create", page.locator("header[data-action-row]")));
  await appears(slot("command-menu"));
  await type(typed);
  const found = option(row, slot("command-menu"));
  if (!enter) return click(found);
  await appears(found.and(page.locator('[aria-selected="true"]')));
  await press("Enter");
}

async function dropTile(kind, card, down) {
  await click(button("Add Widget"));
  const from = await spot(slot("gallery-kind").and(button(kind)));
  const box = await boxOf(card);
  await drag(from, { x: box.x + box.width / 2, y: box.y + box.height * down });
  await appears(option(/./, slot("widget-picker")));
}

const saveRecord = async (type) => {
  await click(button("Save"));
  await arriveAt(new RegExp(`^/${type}/(?!new)`));
};

const closePanel = (within = page.getByRole("dialog")) => click(button("Close", within));

const scenes = {
  async "Dashboard and Notifications"() {
    await pause(READ_MS);
    const bell = page.getByRole("button", { name: /^Notifications/ });
    await click(bell);
    const marking = page.waitForResponse("**/api/notifications/state");
    await click(button("Mark as Read", slot("notification-controls")));
    marked = (await (await marking).json()).marked;
    await click(bell);
    const dashboard = page.locator("[data-dashboard-scroller]");
    await moveTo(await spot(dashboard));
    for (const fraction of [0.5, 0.97]) {
      await scroll(shown(dashboard), fraction);
      await pause(SETTLE_MS);
    }
  },

  async "New Application"() {
    await atPace(BRISK, async () => {
      await command("New App", "New Application");
      await arriveAt(/^\/applications\/new/);
      await choose("Organization", "Paperplane Studio", "Pap");
      await choose("Role", "Platform Engineering", "Plat");
      await choose("Stage", "Interviewing");
      await choose("Work Mode", "Remote");
      await fill(slot("salary-input").locator("textarea"), "185000");
      await saveRecord("applications");
    });

    await click(button("Add Person"));
    await pick("Alex Rivera", { typed: "Alex Rivera" });
    await appears(dialog("Alex Rivera"));
    await choose("Hiring Role", "Recruiter");
    await closePanel(dialog("Alex Rivera"));
    await dialog("Alex Rivera").waitFor({ state: "hidden" });

    const note = page.locator("main [contenteditable=true]");
    await fill(note, "Intro with @May");
    await click(option("Maya Collins"));
    await type(": system design next.");
    await click(page.getByRole("group", { name: "Log Interaction" }).getByRole("button", { name: "Messaged" }));

    await click(button("Add Follow-Up"));
    const day = new Date(today);
    day.setDate(day.getDate() + 3);
    await fill(page.locator('input[type="date"]'), day.toLocaleDateString("en-US", { month: "2-digit", day: "2-digit", year: "numeric" }).replaceAll("/", ""), 0.02);
    await fill(page.locator('input[type="time"]'), "1030AM", 0.02);
    await fill(page.locator('textarea[name$="-note"]'), "Review role details");
    await page.keyboard.press("Enter");
    await appears(slot("follow-up-summary"));

    await click(note.getByRole("link", { name: "Maya Collins" }));
    await arriveAt(/^\/contacts\//);
  },

  async Pipeline() {
    await goTo("/pipeline");
    const column = (name) => slot("kanban-column").filter({ has: slot("kanban-head").filter({ hasText: name }) });
    const to = await boxOf(column("Interviewing"));
    await drag(await spot(slot("kanban-card", column("Applied"))), { x: to.x + to.width / 2, y: to.y + 150 });
    await pause(SETTLE_MS);
  },

  async "Fields and Views"() {
    await goTo("/fields");
    await click(button("New Field"));
    await fill(page.locator('[name="applications-new-custom-field"]'), "Equity");
    await choose("Type", "List");
    await click(button("Add", dialog("New Field")));
    await click(page.getByRole("switch", { name: "Show in Table" }));
    await click(page.getByRole("combobox", { name: "List", exact: true }));
    await click(page.getByText("Edit List", { exact: true }));
    await click(page.getByRole("dialog").getByRole("switch", { name: "Color" }));
    await click(slot("option-add").locator("textarea"));
    for (const name of ["Offered", "None"]) {
      await type(name);
      await page.keyboard.press("Enter");
      await appears(slot("option-row").filter({ hasText: name }));
    }
    await press("Escape");
    await press("Escape");

    await goTo("/applications");
    await atPace(BULK_PACE, async () => {
      for (const row of BULK_ROWS) await click(page.locator('[data-select="row"]').nth(row), 0.5, 0);
    });
    await click(button("Set Field", slot("bulk-bar")));
    await page.getByText("Option added", { exact: true }).waitFor({ state: "hidden" });
    await pick("Equity", { typed: "Equ", within: slot("option-picker") });
    await pick("Offered", { within: slot("option-picker") });

    await click(page.getByRole("button", { name: /^Filter/ }));
    await pick("Equity", { typed: "Equ", within: slot("toolbar-menu") });
    await pick("Offered", { within: slot("toolbar-menu") });
    await click(button("Save as View"));
    const name = page.locator('[name="views-view-name"]');
    await click(name);
    await page.keyboard.press("Control+a");
    await type("Equity Roles");
    await page.keyboard.press("Enter");
    await appears(page.getByRole("tab", { name: "Equity Roles", exact: true }));
    await click(page.getByRole("button", { name: /^Edit Stage for Paperplane Studio/ }));
    await pick("Applied");

    await goTo("/interactions");
    for (const view of [
      page.getByRole("radio", { name: "Board", exact: true }),
      page.getByRole("radio", { name: "Calendar", exact: true }),
      page.getByRole("tab", { name: "Interview Rounds", exact: true }),
    ]) {
      await click(view);
      await loaded();
      await pause(READ_MS / 2);
    }
  },

  async "Edit Dashboard"() {
    await command("Dashboard", "Go to Dashboard", { enter: true });
    await arriveAt(/^\/$/);
    await click(button("Hide Sidebar"));
    await click(button("Edit Dashboard"));
    const widgets = (zone) => slot("dashboard-widget", page.locator(`[data-zone="${zone}"]`)).filter({ visible: true });
    const widget = widgets("main");
    const from = await boxOf(widget.nth(1));
    const to = await boxOf(widget.nth(2));
    await drag({ x: from.x + 72, y: from.y + 24 }, { x: to.x + to.width * 0.58, y: to.y + to.height * 0.58 });

    await dropTile("Sticky Note", widgets("right"), 0.2);
    const notes = option(/./, slot("widget-picker"));
    for (let row = 0; row < 3; row++) {
      await moveTo(await spot(notes.nth(row)));
      await pause(SETTLE_MS);
    }
    await pick("Salary research", { within: slot("widget-picker") });
    await appears(page.getByRole("region", { name: "Salary research", exact: true }));

    await dropTile("Saved View", widget, 1.7);
    await pick("Equity Roles", { typed: "Equ", within: slot("widget-picker") });
    await appears(page.getByRole("region", { name: /Equity Roles$/ }));
    await click(button("Done"));
    await click(button("Show Sidebar"));
  },

  async Calendar() {
    await goTo("/calendar");
    await click(button("New Block"));
    await fill(page.locator('[name="blocks-name"]'), "System Design Mock");
    await page.keyboard.press("Enter");
    await click(page.getByRole("dialog").getByRole("combobox", { name: "Color" }));
    await click(slot("palette-surface").getByLabel("Red", { exact: true }));
    await click(button("Add Link", page.getByRole("dialog")));
    await pick("Paperplane Studio", { typed: "Pap" });
    await press("Escape");

    const block = slot("calendar-item", slot("calendar")).filter({ hasText: "Mock interview with Priya" });
    const from = await spot(block);
    await drag(from, { x: from.x, y: from.y + 68 });
    await click(block);
    const repeat = page.getByRole("dialog").getByRole("button", { name: /^Repeat/ });
    await click(repeat);
    await click(page.getByRole("radio", { name: "Weekly", exact: true }));
    await click(button("Friday", slot("toggle-chips")));
    await click(repeat);
    await appears(block.nth(1));
    await slot("repeat-popover").waitFor({ state: "hidden" });
    await press("Escape");

    await click(page.getByRole("radio", { name: "Day", exact: true }));
    await loaded();
    await click(slot("docked-panel").locator('[data-tick][aria-label="Reply to the recruiter"]'));
    await click(button("Count One for Gym"));
    await click(page.getByRole("radio", { name: "Month", exact: true }));
    await loaded();
  },

  async Planner() {
    await goTo("/planner", page);
    await click(page.getByRole("switch", { name: "Read an Industry Article" }));
  },

  async "Notes and Tasks"() {
    await goTo("/notes");
    await click(page.getByRole("radio", { name: "Reminders", exact: true }));
    await click(page.locator('a[href^="/notes/new"]'));
    await fill(page.locator('[name="notes-title"]'), "Prep architecture slides");
    await click(page.locator("main [contenteditable=true]"));
    await jot("Review distributed cache notes for @Pap");
    await appears(option("Paperplane Studio").and(page.locator('[aria-selected="true"]')));
    await press("Enter");
    await jot("", "[] Draw the diagram", "Time a dry run", "", "---## Talking points", "Keep it to ten minutes.", "- Cache invalidation", "Hot keys and sharding", "Failure modes");
    await click(page.getByRole("checkbox", { name: "Draw the diagram", exact: true }));
    await saveRecord("notes");
    await pause(READ_MS / 2);

    await goTo("/tasks");
    await fill(page.locator('[name="tasks-add"]'), "Send portfolio link to Maya");
    await page.keyboard.press("Enter");
    await appears(page.getByText("Send portfolio link to Maya"));
    await pause(SETTLE_MS);
  },

  async "Profile and Theme"() {
    await command("profile", "Go to Settings, Profile", { enter: true });
    await arriveAt(/^\/settings\/profile/);
    await pause(READ_MS / 2);
    await command("theme", "Set Theme to Light");
    await pause(READ_MS);
  },

  async "Back to the Dashboard"() {
    await command("dash", "Go to Dashboard", { shortcut: true, enter: true });
    await arriveAt(/^\/$/);
    await pause(READ_MS);
    await command("dark", "Set Theme to Dark", { shortcut: true });
    await pause(READ_MS);
  },
};

async function putBack() {
  await page
    .evaluate(() => {
      window.fetch = () => new Promise(() => {});
    })
    .catch((error) => errors.push(error.message));
  await pause(READ_MS);
  await changes.settled();
  await context.close();
  errors.push(...(await changes.undo()));
  if (marked.length) await api("POST", "/api/notifications/state", { timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone, items: marked, read: false });
}

await page.goto(BASE, { waitUntil: "networkidle" });
await loaded();
await page.evaluate(drawPointer);
await page.mouse.move(pointer.x, pointer.y);
await page.screencast.start({ path: `${OUT}.webm`, size: SIZE, fps: 60 });
const started = performance.now();
let scene;
try {
  for (const [name, run] of Object.entries(scenes)) {
    scene = name;
    console.log(`${((performance.now() - started) / 1000).toFixed(1)}s ${name}`);
    await run();
  }
  await page.screencast.stop();
  console.log(`Saved ${OUT}.webm`);
} catch (error) {
  errors.push(`stopped in "${scene}": ${error.message}`);
  await page.screenshot({ path: `${OUT}-failed.png` });
  await page.screencast.stop();
  await rm(`${OUT}.webm`, { force: true });
} finally {
  await putBack();
  await browser.close();
}
for (const error of errors) console.error(error);
process.exit(errors.length ? 1 : 0);
