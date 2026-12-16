import { mkdir, rename, rm } from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright";

const BASE = process.env.DEMO_BASE || "http://web-dev:5173";
const WIDTH = Number(process.env.DEMO_WIDTH || 1920);
const HEIGHT = Number(process.env.DEMO_HEIGHT || 1080);
const SPEED_FACTOR = Math.max(1, Number(process.env.DEMO_SPEED_FACTOR || 1.25));
const MOUSE_SPEED_FACTOR = 0.85;
const MOUSE_MOVE_PIXELS_PER_MS = 8;
const MOUSE_DRAG_PIXELS_PER_MS = 6;
const RAW_DIR = process.env.DEMO_RAW_DIR || ".browser/demo-raw";
const WEBM_OUT = process.env.DEMO_WEBM_OUT || ".browser/demo.webm";

function injectCursor() {
  const install = () => {
    if (document.getElementById("__demo-cursor")) return;
    const style = document.createElement("style");
    style.textContent = `
      #__demo-cursor {
        position: fixed;
        top: 0;
        left: 0;
        width: 24px;
        height: 24px;
        pointer-events: none;
        z-index: 2147483647;
        transform: translate3d(-100px, -100px, 0);
        transition: transform 14ms linear;
        filter: drop-shadow(0 2px 5px rgba(0, 0, 0, 0.7));
      }
      #__demo-cursor.down svg {
        transform: scale(0.86);
      }
      #__demo-cursor svg {
        width: 24px;
        height: 24px;
        transition: transform 70ms ease-out;
      }
      .__demo-ripple {
        position: fixed;
        width: 22px;
        height: 22px;
        margin-left: -11px;
        margin-top: -11px;
        border-radius: 9999px;
        border: 2px solid rgba(96, 165, 250, 0.95);
        background: rgba(96, 165, 250, 0.25);
        pointer-events: none;
        z-index: 2147483646;
        animation: __demo-ripple-anim 300ms ease-out forwards;
      }
      @keyframes __demo-ripple-anim {
        0% { transform: scale(0.45); opacity: 1; }
        100% { transform: scale(2); opacity: 0; }
      }
    `;
    (document.head || document.documentElement).appendChild(style);
    const cursor = document.createElement("div");
    cursor.id = "__demo-cursor";
    cursor.innerHTML =
      '<svg viewBox="0 0 24 24" fill="none"><path d="M4 2.5L19.5 13.5L12.2 14.4L15.4 20.6L12.8 21.9L9.6 15.7L4.5 20.1V2.5Z" fill="#ffffff" stroke="#0f172a" stroke-width="1.8" stroke-linejoin="round"/></svg>';
    document.documentElement.appendChild(cursor);
    let lastX = -100;
    let lastY = -100;
    const place = (x, y) => {
      lastX = x;
      lastY = y;
      cursor.style.transform = `translate3d(${x}px, ${y}px, 0)`;
    };
    window.addEventListener("mousemove", (event) => place(event.clientX, event.clientY), true);
    window.addEventListener(
      "mousedown",
      (event) => {
        place(event.clientX, event.clientY);
        cursor.classList.add("down");
        const ripple = document.createElement("div");
        ripple.className = "__demo-ripple";
        ripple.style.left = `${event.clientX}px`;
        ripple.style.top = `${event.clientY}px`;
        document.documentElement.appendChild(ripple);
        setTimeout(() => ripple.remove(), 320);
      },
      true,
    );
    window.addEventListener("mouseup", () => cursor.classList.remove("down"), true);
    setInterval(() => {
      if (!document.getElementById("__demo-cursor") && document.documentElement) {
        document.documentElement.appendChild(cursor);
        place(lastX, lastY);
      }
    }, 250);
  };
  if (document.documentElement) install();
  else window.addEventListener("DOMContentLoaded", install, { once: true });
}

function createDriver(page) {
  let cursor = { x: Math.round(WIDTH * 0.5), y: Math.round(HEIGHT * 0.4) };

  const pause = (ms) => page.waitForTimeout(Math.round(ms * SPEED_FACTOR));

  async function moveToPoint(x, y, steps = 10) {
    const start = cursor;
    const distance = Math.hypot(x - start.x, y - start.y);
    if (distance < 1) return;
    const stepWait = Math.max(45, distance / MOUSE_MOVE_PIXELS_PER_MS) / steps;
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      await page.mouse.move(start.x + (x - start.x) * t, start.y + (y - start.y) * t);
      await pause(stepWait * MOUSE_SPEED_FACTOR);
    }
    cursor = { x, y };
  }

  async function centerOf(locator, { scrollIntoView = true } = {}) {
    const target = locator.filter({ visible: true }).first();
    await target.waitFor({ state: "visible", timeout: 10_000 });
    if (scrollIntoView) await target.scrollIntoViewIfNeeded();
    await pause(90);
    const box = await target.boundingBox();
    if (!box) throw new Error("Missing boundingBox for visible locator");
    return { x: box.x + box.width / 2, y: box.y + box.height / 2, box };
  }

  async function clickLocator(locator, { holdAfter = 120, steps = 9, alignX = 0.5, scrollIntoView = true } = {}) {
    const { box, y } = await centerOf(locator, { scrollIntoView });
    const x = box.x + box.width * alignX;
    await moveToPoint(x, y, steps);
    await pause(45);
    await page.mouse.down();
    await pause(35);
    await page.mouse.up();
    if (holdAfter > 0) await pause(holdAfter);
  }

  async function typeText(text, delay = 18) {
    await page.keyboard.type(text, { delay: Math.round(delay * SPEED_FACTOR) });
  }

  async function dragPoints(from, to, { steps = 16 } = {}) {
    await moveToPoint(from.x, from.y, 10);
    await pause(60);
    await page.mouse.down();
    await pause(110);
    const distance = Math.hypot(to.x - from.x, to.y - from.y);
    const stepWait = Math.max(120, distance / MOUSE_DRAG_PIXELS_PER_MS) / steps;
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const eased = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
      const nx = from.x + (to.x - from.x) * eased;
      const ny = from.y + (to.y - from.y) * eased;
      await page.mouse.move(nx, ny);
      cursor = { x: nx, y: ny };
      await pause(stepWait * MOUSE_SPEED_FACTOR);
    }
    await pause(150);
    await page.mouse.up();
    await pause(220);
  }

  async function smoothScroll(selector, fraction, { steps = 24, stepWait = 24 } = {}) {
    const bounds = await page.evaluate((sel) => {
      const el = document.querySelector(sel) || document.scrollingElement || document.documentElement;
      return { from: el.scrollTop, max: Math.max(0, el.scrollHeight - el.clientHeight) };
    }, selector);
    const target = Math.round(bounds.max * fraction);
    if (Math.abs(target - bounds.from) < 4) return;
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const eased = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
      const top = Math.round(bounds.from + (target - bounds.from) * eased);
      await page.evaluate(
        ({ sel, value }) => {
          const el = document.querySelector(sel) || document.scrollingElement || document.documentElement;
          el.scrollTop = value;
        },
        { sel: selector, value: top },
      );
      await pause(stepWait);
    }
  }

  async function waitIdle() {
    await page.waitForFunction(() => document.querySelectorAll('[role="status"][aria-label="Loading"]').length === 0, { timeout: 10_000 }).catch(() => {});
    await pause(140);
  }

  async function openCommand(query, itemText) {
    const opener = page.getByRole("button", { name: "Search or Create" }).filter({ visible: true }).first();
    await clickLocator(opener, { holdAfter: 160, steps: 9 });
    await page.locator('[data-slot="command-menu"]').waitFor({ state: "visible", timeout: 5000 });
    await pause(140);
    await typeText(query, 20);
    await pause(160);
    const item = page.locator('[data-slot="command-menu"] [cmdk-item]').filter({ visible: true, hasText: itemText }).first();
    await clickLocator(item, { holdAfter: 200, steps: 8 });
  }

  async function pickOption(comboboxLabel, optionText, searchPrefix = null) {
    const trigger = page
      .getByRole("combobox", { name: comboboxLabel })
      .or(page.getByRole("button", { name: comboboxLabel }))
      .filter({ visible: true })
      .first();
    await clickLocator(trigger, { holdAfter: 180, steps: 8 });
    const search = page.locator("[data-picker-search]").filter({ visible: true }).first();
    if (searchPrefix !== null && (await search.isVisible().catch(() => false))) {
      await pause(100);
      await typeText(searchPrefix, 20);
      await pause(180);
    }
    const item = page.locator("[cmdk-item]").filter({ visible: true, hasText: optionText }).first();
    await clickLocator(item, { holdAfter: 160, steps: 8 });
  }

  return { pause, moveToPoint, centerOf, clickLocator, typeText, dragPoints, smoothScroll, waitIdle, openCommand, pickOption, getCursor: () => cursor };
}

async function main() {
  await rm(RAW_DIR, { recursive: true, force: true });
  await mkdir(RAW_DIR, { recursive: true });
  await mkdir(path.dirname(WEBM_OUT), { recursive: true });

  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: { width: WIDTH, height: HEIGHT },
    colorScheme: "dark",
    recordVideo: { dir: RAW_DIR, size: { width: WIDTH, height: HEIGHT } },
  });
  await context.addInitScript(injectCursor);

  const page = await context.newPage();
  const fixedTime = new Date();
  fixedTime.setDate(fixedTime.getDate() - ((fixedTime.getDay() - 3 + 7) % 7));
  fixedTime.setHours(10, 47, 0, 0);
  await page.clock.setFixedTime(fixedTime);
  const errors = [];
  page.on("pageerror", (error) => errors.push(`pageerror: ${error.message}`));
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(`console: ${msg.text()}`);
  });

  const d = createDriver(page);
  const log = (step) => console.log(`[demo] ${step}`);
  let failed = null;

  try {
    log("1. Dashboard overview + scroll + notifications");
    await page.goto(`${BASE}/`, { waitUntil: "networkidle" });
    await d.waitIdle();
    await d.moveToPoint(Math.round(WIDTH * 0.52), Math.round(HEIGHT * 0.45), 8);

    const bell = page.getByRole("button", { name: /Notifications/ }).first();
    await d.clickLocator(bell, { holdAfter: 140, steps: 7 });
    await page
      .locator('[data-slot="notification-row"]')
      .first()
      .waitFor({ state: "visible", timeout: 5000 })
      .catch(() => {});

    const markReadBtn = page.locator('[data-slot="notification-controls"] button[aria-label="Mark as Read"]').filter({ visible: true }).first();
    if (await markReadBtn.isVisible().catch(() => false)) {
      await d.clickLocator(markReadBtn, { holdAfter: 140, steps: 6 });
    }

    await page.keyboard.press("Escape");
    await d.pause(120);
    const dashboardScroller = page.locator("[data-dashboard-scroller]").filter({ visible: true }).first();
    const dashboardBox = await dashboardScroller.boundingBox();
    if (!dashboardBox) throw new Error("Missing dashboard scroller");
    await d.moveToPoint(dashboardBox.x + dashboardBox.width * 0.5, dashboardBox.y + dashboardBox.height * 0.55, 8);
    for (const fraction of [0.3, 0.6, 0.75]) {
      await d.smoothScroll("[data-dashboard-scroller]", fraction, { steps: 5, stepWait: 12 });
      await d.pause(220);
    }

    log("2. Ctrl+K -> New Application (partial search + inline create + @mention + Follow-Up + Log Interaction + backlink)");
    await d.openCommand("New App", "New Application");
    await d.waitIdle();

    await d.pickOption("Organization", "Paperplane Studio", "Pap");
    await d.pickOption("Role", "Platform Engineering", "Plat");
    await d.pickOption("Stage", "Interviewing");
    await d.pickOption("Work Mode", "Remote");

    const salaryInput = page.locator('[data-slot="salary-input"] textarea').filter({ visible: true }).first();
    await d.clickLocator(salaryInput, { holdAfter: 70, steps: 8 });
    await d.typeText("185000", 20);
    await d.pause(120);

    const saveBtn = page.getByRole("button", { name: "Save", exact: true }).first();
    await d.clickLocator(saveBtn, { holdAfter: 260, steps: 9 });
    await page.waitForURL(/\/applications\/[^/]+$/, { timeout: 10_000 });
    await d.waitIdle();

    const addPersonBtn = page.getByRole("button", { name: "Add Person", exact: true }).first();
    await d.clickLocator(addPersonBtn, { holdAfter: 200, steps: 9 });
    const personSearch = page.locator("[data-picker-search]").filter({ visible: true }).first();
    await personSearch.waitFor({ state: "visible", timeout: 5000 });
    await d.pause(100);
    await d.typeText("Alex Rivera", 20);
    await d.pause(100);
    const createAlex = page.locator("[cmdk-item]").filter({ visible: true, hasText: "Alex Rivera" }).first();
    await d.clickLocator(createAlex, { holdAfter: 260, steps: 8 });
    const roleDialog = page.locator("[role=dialog]").filter({ visible: true }).last();
    if (await roleDialog.isVisible().catch(() => false)) {
      await d.pause(150);
      await d.pickOption("Hiring Role", "Recruiter");
      const closeRoleDialog = roleDialog.getByRole("button", { name: "Close", exact: true }).first();
      await d.clickLocator(closeRoleDialog, { holdAfter: 120, steps: 7 });
      await roleDialog.waitFor({ state: "hidden", timeout: 5000 });
    }

    const notesBox = page.locator("main [contenteditable=true]").filter({ visible: true }).first();
    await d.clickLocator(notesBox, { holdAfter: 100, steps: 8 });
    await d.typeText("Intro with @May", 18);
    const mentionHit = page.locator("[cmdk-item]").filter({ visible: true, hasText: "Maya Collins" }).first();
    await mentionHit.waitFor({ state: "visible", timeout: 5000 });
    await d.clickLocator(mentionHit, { holdAfter: 120, steps: 7 });
    await d.typeText(": system design next.", 18);
    await d.pause(100);

    const logMessageBtn = page.locator('[aria-label="Log Interaction"] button').filter({ hasText: "Messaged" }).first();
    await d.clickLocator(logMessageBtn, { holdAfter: 260, steps: 8 });

    const addFollowUpBtn = page.getByRole("button", { name: "Add Follow-Up", exact: true }).first();
    await d.clickLocator(addFollowUpBtn, { holdAfter: 160, steps: 8 });
    const followUpDay = page.locator('input[type="date"]').filter({ visible: true }).first();
    const futureDate = new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 10);
    await followUpDay.fill(futureDate);
    await d.pause(160);
    const followUpTime = page.locator('input[type="time"]').filter({ visible: true }).first();
    await d.clickLocator(followUpTime, { holdAfter: 80, steps: 6 });
    await followUpTime.fill("10:30");
    const followUpNote = page.locator('textarea[name$="-note"]').filter({ visible: true }).first();
    await d.clickLocator(followUpNote, { holdAfter: 80, steps: 6 });
    await d.typeText("Review role details", 20);
    await d.pause(160);
    await followUpNote.press("Enter");
    await page.locator('[data-slot="follow-up-summary"]').filter({ visible: true }).waitFor({ state: "visible", timeout: 5000 });

    const mayaChip = page.locator("main [contenteditable=true] a").filter({ hasText: "Maya Collins" }).first();
    if (await mayaChip.isVisible().catch(() => false)) {
      await d.clickLocator(mayaChip, { holdAfter: 220, steps: 9 });
      await d.waitIdle();
    }

    log("3. Pipeline Kanban drag");
    const pipelineLink = page.locator('[data-sidebar="sidebar"] a[href="/pipeline"]').filter({ visible: true }).first();
    await d.clickLocator(pipelineLink, { holdAfter: 260, steps: 10 });
    await page.waitForURL(/\/pipeline/, { timeout: 10_000 });
    await d.waitIdle();

    const appliedCol = page.locator('[data-slot="kanban-column"]').filter({ hasText: "Applied" }).first();
    const interviewingCol = page.locator('[data-slot="kanban-column"]').filter({ hasText: "Interviewing" }).first();
    const dragCard = appliedCol.locator('[data-slot="kanban-card"]').first();
    const cardCenter = await d.centerOf(dragCard);
    const targetColBox = await interviewingCol.boundingBox();
    if (!targetColBox) throw new Error("Missing Interviewing column box");
    await d.dragPoints({ x: cardCenter.x, y: cardCenter.y }, { x: targetColBox.x + targetColBox.width / 2, y: targetColBox.y + 150 });
    await d.pause(220);

    log("4. Fields & Lists -> Add Select field Equity -> Show in Table -> Options -> Bulk Set Field -> Filter -> Save as View");
    const fieldsLink = page.locator('[data-sidebar="sidebar"] a[href^="/fields"]').filter({ visible: true }).first();
    await d.clickLocator(fieldsLink, { holdAfter: 260, steps: 10 });
    await page.waitForURL(/\/fields\/applications$/, { timeout: 10_000 });
    await d.waitIdle();

    const existingEquity = page.getByRole("button", { name: "Equity", exact: true }).filter({ visible: true }).first();
    if (await existingEquity.count()) {
      await d.clickLocator(existingEquity, { holdAfter: 240, steps: 9 });
    } else {
      const newFieldBtn = page.getByRole("button", { name: "New Field", exact: true }).first();
      await d.clickLocator(newFieldBtn, { holdAfter: 220, steps: 9 });

      const fieldNameInput = page.locator('[name="applications-new-custom-field"]').filter({ visible: true }).first();
      await d.clickLocator(fieldNameInput, { holdAfter: 70, steps: 7 });
      await d.typeText("Equity", 22);
      await d.pickOption("Type", "List");
      const addFieldBtn = page.locator("[role=dialog]").getByRole("button", { name: "Add", exact: true }).first();
      await d.clickLocator(addFieldBtn, { holdAfter: 240, steps: 8 });
    }

    const showInTableSwitch = page.getByRole("switch", { name: "Show in Table" }).filter({ visible: true }).first();
    await d.clickLocator(showInTableSwitch, { holdAfter: 200, steps: 8 });

    const listCombo = page.locator('[role="combobox"][aria-label="List"]').filter({ visible: true }).first();
    await d.clickLocator(listCombo, { holdAfter: 200, steps: 8 });
    const editListBtn = page
      .getByRole("button", { name: "Edit List" })
      .or(page.locator("[cmdk-item]").filter({ hasText: "Edit List" }))
      .filter({ visible: true })
      .first();
    await editListBtn.waitFor({ state: "visible", timeout: 5000 });
    await d.clickLocator(editListBtn, { holdAfter: 260, steps: 10 });

    const colorSwitch = page.locator('[role="dialog"]').getByRole("switch", { name: "Color" }).filter({ visible: true }).first();
    await colorSwitch.waitFor({ state: "visible", timeout: 5000 });
    await d.pause(140);
    if (await colorSwitch.isVisible().catch(() => false)) {
      await d.clickLocator(colorSwitch, { holdAfter: 180, steps: 7 });
      await d.pause(120);
    }

    const optionsToAdd = [];
    for (const optionName of ["Offered", "None"]) {
      const existingOption = page.locator('[data-slot="option-row"]').filter({ hasText: optionName }).first();
      if (!(await existingOption.count())) optionsToAdd.push(optionName);
    }
    if (optionsToAdd.length > 0) {
      const addOptionBox = page.locator('[data-slot="option-add"] input, [data-slot="option-add"] textarea').filter({ visible: true }).first();
      await d.clickLocator(addOptionBox, { holdAfter: 60, steps: 7 });
    }
    for (const optionName of optionsToAdd) {
      await d.typeText(optionName, 20);
      await page.keyboard.press("Enter");
      await page.locator('[data-slot="option-row"]').filter({ hasText: optionName }).last().waitFor({ state: "visible", timeout: 5000 });
      await d.pause(220);
    }
    await page.keyboard.press("Escape");
    await d.pause(120);
    if (await page.locator('[role="dialog"]').filter({ visible: true }).count()) {
      await page.keyboard.press("Escape");
      await d.pause(120);
    }

    const appsLink = page.locator('[data-sidebar="sidebar"] a[href="/applications"]').filter({ visible: true }).first();
    await d.clickLocator(appsLink, { holdAfter: 260, steps: 10 });
    await page.waitForURL(/\/applications/, { timeout: 10_000 });
    await d.waitIdle();

    const rowChecks = page.locator('[data-select="row"]').filter({ visible: true });
    for (let i = 0; i < 5; i++) {
      await d.clickLocator(rowChecks.nth(i), { holdAfter: 0, steps: 4 });
    }
    await page.locator('[data-slot="bulk-bar"]').filter({ visible: true }).waitFor({ state: "visible", timeout: 5000 });

    const setFieldBtn = page.locator('[data-slot="bulk-bar"] button').filter({ hasText: "Set Field" }).first();
    await d.clickLocator(setFieldBtn, { holdAfter: 260, steps: 8 });
    const setFieldSearch = page.locator('[data-slot="option-picker"] [data-picker-search]').filter({ visible: true }).first();
    if (await setFieldSearch.isVisible().catch(() => false)) {
      await d.pause(100);
      await d.typeText("Equ", 20);
    }
    const equityMenuItem = page.locator('[data-slot="option-picker"] [cmdk-item]').filter({ visible: true, hasText: "Equity" }).first();
    await d.clickLocator(equityMenuItem, { holdAfter: 180, steps: 8, alignX: 0.9 });
    const offeredChoice = page.locator('[data-slot="option-picker"] [cmdk-item]').filter({ visible: true, hasText: "Offered" }).first();
    if (!(await offeredChoice.isVisible({ timeout: 1200 }).catch(() => false))) {
      await page.keyboard.press("Enter");
      await d.pause(100);
    }
    await d.clickLocator(offeredChoice, { holdAfter: 220, steps: 8, alignX: 0.9 });

    const filterBtn = page
      .getByRole("button", { name: /^Filter/ })
      .filter({ visible: true })
      .first();
    await d.clickLocator(filterBtn, { holdAfter: 220, steps: 9 });
    const filterSearch = page.locator('[data-slot="toolbar-menu"] [data-picker-search]').filter({ visible: true }).first();
    if (await filterSearch.isVisible().catch(() => false)) {
      await d.pause(100);
      await d.typeText("Equ", 20);
    }
    const filterEquity = page.locator('[data-slot="toolbar-menu"] [cmdk-item]').filter({ visible: true, hasText: "Equity" }).first();
    await d.clickLocator(filterEquity, { holdAfter: 240, steps: 8 });
    const filterOffered = page.locator('[data-slot="toolbar-menu"] [cmdk-item]').filter({ visible: true, hasText: "Offered" }).first();
    await d.clickLocator(filterOffered, { holdAfter: 220, steps: 8 });

    const savedView = page.getByRole("tab", { name: "Equity Roles", exact: true }).filter({ visible: true }).first();
    if (!(await savedView.count())) {
      const saveAsViewBtn = page.getByRole("button", { name: "Save as View", exact: true }).first();
      await d.clickLocator(saveAsViewBtn, { holdAfter: 260, steps: 9 });
      const viewNameBox = page.locator('[name="views-view-name"]').filter({ visible: true }).first();
      await viewNameBox.waitFor({ state: "visible", timeout: 5000 });
      await viewNameBox.focus();
      await d.pause(80);
      await page.keyboard.press("Control+a");
      await d.typeText("Equity Roles", 20);
      if ((await viewNameBox.inputValue()) !== "Equity Roles") throw new Error("Saved view name was not entered");
      await page.keyboard.press("Enter");
      await viewNameBox.waitFor({ state: "hidden", timeout: 5000 });
    }
    await savedView.waitFor({ state: "visible", timeout: 10_000 });

    log("5. Dashboard -> Edit Dashboard -> Drag widget -> Add Saved View widget -> Done");
    const dashboardSearch = page.locator('header[data-action-row]').getByRole("button", { name: "Search or Create" }).filter({ visible: true }).first();
    await d.clickLocator(dashboardSearch, { holdAfter: 120, steps: 9 });
    const dashboardCommandMenu = page.locator('[data-slot="command-menu"]');
    await dashboardCommandMenu.waitFor({ state: "visible", timeout: 5000 });
    await d.pause(120);
    await d.typeText("Dashboard", 20);
    await d.pause(160);
    await page.keyboard.press("Enter");
    await page.waitForURL(`${BASE}/`, { timeout: 10_000 });
    await d.waitIdle();

    const hideSidebarBtn = page.getByRole("button", { name: "Hide Sidebar", exact: true }).first();
    await d.clickLocator(hideSidebarBtn, { holdAfter: 180, steps: 8 });

    const editDashBtn = page.getByRole("button", { name: "Edit Dashboard", exact: true }).first();
    await d.clickLocator(editDashBtn, { holdAfter: 260, steps: 10 });

    const mainWidgets = page.locator('[data-zone="main"] [data-slot="dashboard-widget"]').filter({ visible: true });
    if ((await mainWidgets.count()) >= 2) {
      const firstBox = await mainWidgets.nth(0).boundingBox();
      const secondBox = await mainWidgets.nth(1).boundingBox();
      if (firstBox && secondBox) {
        await d.dragPoints(
          { x: firstBox.x + Math.min(72, firstBox.width * 0.35), y: firstBox.y + 24 },
          {
            x: secondBox.x + secondBox.width / 2 + Math.min(24, secondBox.width * 0.08),
            y: secondBox.y + secondBox.height / 2 + Math.min(24, secondBox.height * 0.08),
          },
          { steps: 14 },
        );
        await d.pause(200);
      }
    }

    const addWidgetBtn = page.getByRole("button", { name: "Add Widget", exact: true }).first();
    await d.clickLocator(addWidgetBtn, { holdAfter: 240, steps: 9 });

    const stickyNoteTile = page.locator('[data-slot="gallery-kind"][aria-label="Sticky Note"]').filter({ visible: true }).first();
    const stickyNoteStart = await d.centerOf(stickyNoteTile);
    const rightZone = page.locator('[data-slot="dashboard-zone"][data-zone="right"]').filter({ visible: true }).first();
    const rightZoneBox = await rightZone.boundingBox();
    if (!rightZoneBox) throw new Error("Missing dashboard right zone for Sticky Note drop");
    await d.dragPoints(
      { x: stickyNoteStart.x, y: stickyNoteStart.y },
      { x: rightZoneBox.x + rightZoneBox.width * 0.58, y: rightZoneBox.y + Math.min(48, rightZoneBox.height * 0.2) },
      { steps: 12 },
    );

    const notePicker = page.locator('[data-slot="widget-picker"]').filter({ visible: true }).first();
    await notePicker.waitFor({ state: "visible", timeout: 5000 });
    const noteChoices = notePicker.locator("[cmdk-item]").filter({ visible: true });
    await noteChoices.first().waitFor({ state: "visible", timeout: 10_000 });
    for (let i = 0; i < Math.min(3, await noteChoices.count()); i++) {
      const noteBox = await noteChoices.nth(i).boundingBox();
      if (!noteBox) continue;
      await d.moveToPoint(noteBox.x + noteBox.width / 2, noteBox.y + noteBox.height / 2, 4);
      await d.pause(130);
    }
    const salaryResearch = notePicker.locator("[cmdk-item]").filter({ visible: true, hasText: "Salary research" }).first();
    await d.clickLocator(salaryResearch, { holdAfter: 280, steps: 7 });
    await page.getByRole("region", { name: "Salary research", exact: true }).waitFor({ state: "visible", timeout: 10_000 });

    await d.clickLocator(addWidgetBtn, { holdAfter: 240, steps: 9 });

    const savedViewTile = page.locator('[data-slot="gallery-kind"]').filter({ hasText: "Saved View" }).first();
    const savedViewStart = await d.centerOf(savedViewTile);
    const mainZone = page.locator('[data-slot="dashboard-zone"][data-zone="main"]').filter({ visible: true }).first();
    const mainZoneBox = await mainZone.boundingBox();
    if (!mainZoneBox) throw new Error("Missing dashboard main zone for Saved View drop");
    await d.dragPoints(
      { x: savedViewStart.x, y: savedViewStart.y },
      { x: mainZoneBox.x + mainZoneBox.width * 0.5, y: mainZoneBox.y + Math.min(40, mainZoneBox.height * 0.15) },
      { steps: 12 },
    );

    const viewPicker = page.locator('[data-slot="widget-picker"]').filter({ visible: true }).first();
    await viewPicker.waitFor({ state: "visible", timeout: 5000 });
    const viewPickerSearch = viewPicker.locator("[data-picker-search]").filter({ visible: true }).first();
    await viewPickerSearch.waitFor({ state: "visible", timeout: 5000 });
    await d.pause(100);
    await d.typeText("Equ", 20);
    const equityRolesChoice = viewPicker.locator("[cmdk-item]").filter({ visible: true, hasText: "Equity Roles" }).first();
    await equityRolesChoice.waitFor({ state: "visible", timeout: 10_000 });
    await d.clickLocator(equityRolesChoice, { holdAfter: 260, steps: 8 });

    const doneDashBtn = page.getByRole("button", { name: "Done", exact: true }).first();
    await d.clickLocator(doneDashBtn, { holdAfter: 280, steps: 9 });
    const showSidebarBtn = page.getByRole("button", { name: "Show Sidebar", exact: true }).first();
    await d.clickLocator(showSidebarBtn, { holdAfter: 180, steps: 8 });

    log("6. Calendar -> New Block -> Drag Block -> Day view -> Tick Task -> + Goal");
    const calendarLink = page.locator('[data-sidebar="sidebar"] a[href="/calendar"]').filter({ visible: true }).first();
    await d.clickLocator(calendarLink, { holdAfter: 280, steps: 10, scrollIntoView: false });
    await page.waitForURL(/\/calendar/, { timeout: 10_000 });
    await d.waitIdle();

    const newBlockBtn = page.getByRole("button", { name: "New Block", exact: true }).first();
    await d.clickLocator(newBlockBtn, { holdAfter: 240, steps: 9 });

    const blockName = page.locator('[name="blocks-name"]').filter({ visible: true }).first();
    await d.clickLocator(blockName, { holdAfter: 60, steps: 7 });
    await d.typeText("System Design Mock", 20);
    await page.keyboard.press("Enter");
    await d.pause(120);

    const colorBtn = page.locator('[role="dialog"] [role="combobox"][aria-label="Color"]').filter({ visible: true }).first();
    if (await colorBtn.isVisible().catch(() => false)) {
      await d.clickLocator(colorBtn, { holdAfter: 180, steps: 7 });
      const swatches = page.locator('[data-slot="palette-surface"] button').filter({ visible: true });
      if ((await swatches.count()) > 2) await d.clickLocator(swatches.nth(2), { holdAfter: 160, steps: 7 });
    }

    const addBlockLinkBtn = page.locator('[role="dialog"]').getByRole("button", { name: "Add Link" }).first();
    await d.clickLocator(addBlockLinkBtn, { holdAfter: 200, steps: 8 });
    const linkSearch = page.locator("[data-picker-search]").filter({ visible: true }).first();
    await linkSearch.waitFor({ state: "visible", timeout: 5000 });
    await d.pause(100);
    await d.typeText("Pap", 20);
    const paperplaneHit = page.locator("[cmdk-item]").filter({ visible: true, hasText: "Paperplane Studio" }).first();
    await d.clickLocator(paperplaneHit, { holdAfter: 200, steps: 7 });

    await page.keyboard.press("Escape");
    await d.pause(120);

    const oneOffBlock = page.locator('[data-slot="calendar"] button[data-slot="calendar-item"]').filter({ hasText: "Mock interview with Priya" }).first();
    if (await oneOffBlock.isVisible().catch(() => false)) {
      const bCenter = await d.centerOf(oneOffBlock);
      await d.dragPoints({ x: bCenter.x, y: bCenter.y }, { x: bCenter.x, y: bCenter.y + 68 });
      await d.clickLocator(oneOffBlock, { holdAfter: 260, steps: 8 });
      const blockPanel = page.getByRole("dialog").filter({ hasText: "Mock interview with Priya" }).last();
      const repeatTrigger = blockPanel.getByRole("button", { name: /^Repeat/ }).first();
      await d.clickLocator(repeatTrigger, { holdAfter: 160, steps: 7 });
      const weeklyRepeat = page.getByRole("radio", { name: "Weekly", exact: true }).first();
      await d.clickLocator(weeklyRepeat, { holdAfter: 160, steps: 7 });
      const friday = page.locator('[data-slot="toggle-chips"] button[aria-label="Friday"]').filter({ visible: true }).first();
      if ((await friday.getAttribute("data-state")) !== "on") {
        await d.clickLocator(friday, { holdAfter: 160, steps: 7 });
      }
      const afterRepeat = page.getByRole("radiogroup", { name: "Ends" }).getByRole("radio", { name: "After", exact: true });
      await d.clickLocator(afterRepeat, { holdAfter: 160, steps: 7 });
      const repeatTimes = page.locator('[data-slot="repeat-popover"] textarea[name$="-times"]').filter({ visible: true }).first();
      await d.clickLocator(repeatTimes, { holdAfter: 80, steps: 6 });
      await d.typeText("4", 80);
      await d.pause(350);
      await repeatTimes.press("Tab");
      await d.clickLocator(repeatTrigger, { holdAfter: 180, steps: 7 });
      await page.keyboard.press("Escape");
      await d.waitIdle();
    }

    const dayTab = page.getByRole("radio", { name: "Day", exact: true }).first();
    await d.clickLocator(dayTab, { holdAfter: 260, steps: 9 });
    await d.waitIdle();

    const firstOpenTask = page.locator('[data-slot="docked-panel"] [data-tick][aria-checked="false"]').filter({ visible: true }).first();
    if (await firstOpenTask.isVisible().catch(() => false)) {
      await d.clickLocator(firstOpenTask, { holdAfter: 200, steps: 8 });
    }

    const gymPlus = page.locator('[data-slot="docked-panel"] [data-slot="goal-line"]').filter({ hasText: "Gym" }).locator("button").last();
    if (await gymPlus.isVisible().catch(() => false)) {
      await d.clickLocator(gymPlus, { holdAfter: 220, steps: 8 });
    }

    log("7. Planner -> Routine & Goals");
    const plannerLink = page.locator('a[href="/planner"]').filter({ visible: true }).first();
    await d.clickLocator(plannerLink, { holdAfter: 280, steps: 9 });
    await page.waitForURL(/\/planner/, { timeout: 10_000 });
    await d.waitIdle();
    const readArticleSwitch = page.locator('[data-slot="docked-panel"] [role="switch"]').filter({ visible: true }).last();
    if (await readArticleSwitch.isVisible().catch(() => false)) {
      await d.clickLocator(readArticleSwitch, { holdAfter: 260, steps: 9 });
    }

    log("8. Notes & Reminders + Tasks");
    const notesLink = page.locator('[data-sidebar="sidebar"] a[href="/notes"]').filter({ visible: true }).first();
    await d.clickLocator(notesLink, { holdAfter: 260, steps: 10 });
    await page.waitForURL(/\/notes/, { timeout: 10_000 });
    await d.waitIdle();

    const remindersTab = page.getByRole("radio", { name: "Reminders", exact: true }).first();
    if (await remindersTab.isVisible().catch(() => false)) {
      await d.clickLocator(remindersTab, { holdAfter: 260, steps: 8 });
    }
    const newNoteBtn = page.locator('a[href^="/notes/new"]').filter({ visible: true }).first();
    if (await newNoteBtn.isVisible().catch(() => false)) {
      await d.clickLocator(newNoteBtn, { holdAfter: 220, steps: 8 });
      await d.waitIdle();
      const noteTitle = page.locator('[name="notes-title"]').filter({ visible: true }).first();
      if (await noteTitle.isVisible().catch(() => false)) {
        await d.clickLocator(noteTitle, { holdAfter: 60, steps: 7 });
        await d.typeText("Prep architecture slides", 18);
      }
      const noteBody = page.locator("main [contenteditable=true]").filter({ visible: true }).first();
      if (await noteBody.isVisible().catch(() => false)) {
        await d.clickLocator(noteBody, { holdAfter: 80, steps: 7 });
        await d.typeText("Review distributed cache notes for @Pap", 18);
        const papHit = page.locator("[cmdk-item]").filter({ visible: true, hasText: "Paperplane Studio" }).first();
        if (
          await papHit
            .waitFor({ state: "visible", timeout: 3000 })
            .then(() => true)
            .catch(() => false)
        ) {
          await d.pause(100);
          await page.keyboard.press("Enter");
          await d.pause(100);
        }
      }
      const saveNoteBtn = page.getByRole("button", { name: "Save", exact: true }).first();
      if (await saveNoteBtn.isVisible().catch(() => false)) {
        await d.clickLocator(saveNoteBtn, { holdAfter: 220, steps: 8 });
      }
    }

    const tasksLink = page.locator('[data-sidebar="sidebar"] a[href="/tasks"]').filter({ visible: true }).first();
    await d.clickLocator(tasksLink, { holdAfter: 260, steps: 10 });
    await page.waitForURL(/\/tasks/, { timeout: 10_000 });
    await d.waitIdle();
    const addTaskInput = page.locator('[name="tasks-add"]').filter({ visible: true }).first();
    if (await addTaskInput.isVisible().catch(() => false)) {
      await d.clickLocator(addTaskInput, { holdAfter: 70, steps: 8 });
      await d.typeText("Send portfolio link to Maya", 18);
      await page.keyboard.press("Enter");
      await d.pause(180);
    }

    log("9. Command Palette showcase (Profile -> Switch theme Light/Dark)");
    const profilePaletteOpener = page.getByRole("button", { name: "Search or Create" }).filter({ visible: true }).first();
    await d.clickLocator(profilePaletteOpener, { holdAfter: 160, steps: 9 });
    const commandMenu = page.locator('[data-slot="command-menu"]');
    await commandMenu.waitFor({ state: "visible", timeout: 5000 });
    await d.pause(120);
    await d.typeText("profile", 20);
    const profileCommand = commandMenu.locator("[cmdk-item]").filter({ visible: true, hasText: "Profile" }).first();
    await profileCommand.waitFor({ state: "visible", timeout: 5000 });
    await d.pause(120);
    await page.keyboard.press("Enter");
    await page.waitForURL(/\/settings\/profile/, { timeout: 10_000 });
    await d.waitIdle();
    await d.pause(500);

    const headerPaletteOpener = page.locator('header[data-action-row]').getByRole("button", { name: "Search or Create" }).filter({ visible: true }).first();
    await d.clickLocator(headerPaletteOpener, { holdAfter: 160, steps: 9 });
    await commandMenu.waitFor({ state: "visible", timeout: 5000 });
    await d.pause(120);
    await d.typeText("theme", 20);
    await d.pause(160);
    const lightThemeCommand = commandMenu.locator("[cmdk-item]").filter({ visible: true, hasText: "Set Theme to Light" }).first();
    await d.clickLocator(lightThemeCommand, { holdAfter: 200, steps: 8 });
    await d.pause(500);
    await page.keyboard.press("Control+k");
    await commandMenu.waitFor({ state: "visible", timeout: 5000 });
    await d.pause(120);
    await d.typeText("dark", 20);
    await d.pause(160);
    const darkThemeCommand = commandMenu.locator("[cmdk-item]").filter({ visible: true, hasText: "Set Theme to Dark" }).first();
    await d.clickLocator(darkThemeCommand, { holdAfter: 200, steps: 8 });
    await d.pause(350);

    log("10. Final Dashboard shot");
    await page.keyboard.press("Control+k");
    await commandMenu.waitFor({ state: "visible", timeout: 5000 });
    await d.pause(120);
    await d.typeText("dash", 20);
    await d.pause(160);
    await page.keyboard.press("Enter");
    await page.waitForURL(`${BASE}/`, { timeout: 10_000 });
    await d.waitIdle();
    await d.smoothScroll("[data-dashboard-scroller]", 0, { steps: 14, stepWait: 20 });
    await d.pause(850);
  } catch (error) {
    failed = error;
    await page.screenshot({ path: ".browser/demo-error.png" }).catch(() => {});
  } finally {
    const video = page.video();
    await context.close();
    await browser.close();
    const recorded = await video?.path().catch(() => null);
    if (recorded && !failed) {
      await rename(recorded, WEBM_OUT);
      await rm(RAW_DIR, { recursive: true, force: true });
      console.log(`Saved raw recording: ${WEBM_OUT}`);
    }
  }

  if (failed) throw failed;
  if (errors.length > 0) {
    console.error("Browser errors detected:");
    for (const err of errors) console.error(` - ${err}`);
    process.exitCode = 1;
  }
}

await main();
