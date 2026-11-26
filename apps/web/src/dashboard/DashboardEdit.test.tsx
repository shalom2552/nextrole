import { copy, dashboardPresets, type StoredDashboard, type Widget } from "@nextrole/shared";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { App } from "../App";
import { fakeEntitiesApi } from "../entities/fake-api";
import { answerEmpty } from "../notifications/fake-api";
import { testId } from "../option-lists/fake-api";

const words = copy.dashboard;
const edit = words.edit;
const types = words.kinds.needsYou.types;

const widget = (n: number, kinds: keyof typeof types, span: Widget["span"] = 1): Widget => ({ id: testId(n), kind: "needsYou", span, options: { kinds } });
const three: StoredDashboard = { preset: "threeEven", widgets: [widget(1, "reply"), widget(2, "quiet"), widget(3, "followUpDue")] };

const desktopWidth = window.innerWidth;
let api: ReturnType<typeof fakeEntitiesApi>;

afterEach(() => {
  window.innerWidth = desktopWidth;
  document.documentElement.removeAttribute("style");
  Reflect.deleteProperty(HTMLElement.prototype, "clientWidth");
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  window.history.replaceState(null, "", "/");
});

function mainWidth(width: number) {
  document.documentElement.style.setProperty("--container-dashboard-two", "36rem");
  document.documentElement.style.setProperty("--container-dashboard-three", "60rem");
  document.documentElement.style.fontSize = "16px";
  Object.defineProperty(HTMLElement.prototype, "clientWidth", {
    configurable: true,
    get(this: HTMLElement) {
      return this.tagName === "MAIN" ? width : 0;
    },
  });
}

async function openDashboard(dashboard: StoredDashboard | null = three) {
  api = fakeEntitiesApi({ records: {}, fallback: answerEmpty, dashboard });
  vi.stubGlobal("fetch", api.fetch);
  render(<App />);
  await screen.findByRole("heading", { level: 1, name: copy.app.nav.dashboard });
}

async function customize() {
  fireEvent.click(await screen.findByRole("button", { name: edit.customizeDashboard }));
  return screen.findByRole("button", { name: edit.done });
}

const cells = () => [...document.querySelectorAll<HTMLElement>("[data-slot=dashboard-widget]")];
const titles = () => cells().map((cell) => within(cell).getByRole("heading").textContent);
const cellNamed = (title: string) => screen.getByRole("region", { name: title }).closest<HTMLElement>("[data-slot=dashboard-widget]") as HTMLElement;
const button = (title: string, name: string) => within(cellNamed(title)).getByRole("button", { name });
const writes = () => api.dashboard.writes;

test("Customize turns edit mode on with Done in its place, and Done turns it off", async () => {
  await openDashboard();
  await screen.findByRole("region", { name: types.reply });
  expect(screen.queryByRole("button", { name: edit.remove })).toBeNull();

  const done = await customize();
  expect(document.activeElement).toBe(done);
  expect(screen.queryByRole("button", { name: edit.customizeDashboard })).toBeNull();
  expect(within(cellNamed(types.reply)).getAllByRole("button").map((one) => one.getAttribute("aria-label"))).toEqual([
    words.settings(types.reply),
    edit.moveUp,
    edit.moveDown,
    edit.remove,
  ]);
  expect(cells().every((cell) => cell.hasAttribute("data-editing"))).toBe(true);

  fireEvent.click(done);
  const customizeButton = await screen.findByRole("button", { name: edit.customizeDashboard });
  expect(document.activeElement).toBe(customizeButton);
  expect(screen.queryByRole("button", { name: edit.remove })).toBeNull();
  expect(cells().some((cell) => cell.hasAttribute("data-editing"))).toBe(false);
  expect(writes()).toEqual([]);
});

test("in edit mode every Widget body is inert, and out of it none is", async () => {
  await openDashboard();
  await screen.findByRole("region", { name: types.reply });
  const bodies = () => [...document.querySelectorAll<HTMLElement>("[data-slot=widget-body]")];
  expect(bodies().some((body) => body.hasAttribute("inert"))).toBe(false);

  await customize();
  expect(bodies()).toHaveLength(3);
  expect(bodies().every((body) => body.hasAttribute("inert"))).toBe(true);
});

test("on a phone Back leaves edit mode and stays on the Dashboard", async () => {
  window.innerWidth = 400;
  await openDashboard();
  await customize();
  await waitFor(() => expect(window.history.state?.layers?.length).toBe(1));

  act(() => window.history.back());

  expect(await screen.findByRole("button", { name: edit.customizeDashboard })).toBeDefined();
  expect(screen.queryByRole("button", { name: edit.remove })).toBeNull();
  expect(window.location.pathname).toBe("/");
});

test("on one column the arrows go up and down and there is no width control", async () => {
  await openDashboard();
  await customize();

  expect(button(types.reply, edit.moveUp)).toBeDefined();
  expect(button(types.reply, edit.moveDown)).toBeDefined();
  expect(screen.queryByRole("radiogroup", { name: edit.width })).toBeNull();
});

test("Move Later sends one move to the next Widget's place, then focus stays on Move Later of the moved Widget, scrolled into view", async () => {
  await openDashboard();
  await customize();
  const scrolled = vi.spyOn(Element.prototype, "scrollIntoView");
  const later = button(types.reply, edit.moveDown);
  later.focus();

  fireEvent.click(later);

  await waitFor(() => expect(titles()).toEqual([types.quiet, types.reply, types.followUpDue]));
  expect(writes()).toEqual([{ method: "PATCH", body: { move: { id: testId(1), to: testId(2) } } }]);
  expect(document.activeElement).toBe(button(types.reply, edit.moveDown));
  expect(scrolled.mock.contexts).toContain(cellNamed(types.reply));
});

test("Move Earlier sends one move to the previous Widget's place and keeps focus on Move Earlier", async () => {
  await openDashboard();
  await customize();
  const earlier = button(types.followUpDue, edit.moveUp);
  earlier.focus();

  fireEvent.click(earlier);

  await waitFor(() => expect(titles()).toEqual([types.reply, types.followUpDue, types.quiet]));
  expect(writes()).toEqual([{ method: "PATCH", body: { move: { id: testId(3), to: testId(2) } } }]);
  expect(document.activeElement).toBe(button(types.followUpDue, edit.moveUp));
});

test("the arrows at the ends are aria-disabled, keep focus and send nothing", async () => {
  await openDashboard();
  await customize();
  const first = button(types.reply, edit.moveUp);
  const last = button(types.followUpDue, edit.moveDown);

  expect(first.getAttribute("aria-disabled")).toBe("true");
  expect(last.getAttribute("aria-disabled")).toBe("true");
  expect(first.hasAttribute("disabled")).toBe(false);
  expect(button(types.reply, edit.moveDown).hasAttribute("aria-disabled")).toBe(false);
  for (const end of [first, last]) {
    end.focus();
    fireEvent.click(end);
    expect(document.activeElement).toBe(end);
  }
  await act(async () => {});
  expect(writes()).toEqual([]);
});

test("moving a Widget to an end leaves focus on the arrow, now aria-disabled", async () => {
  await openDashboard();
  await customize();
  const later = button(types.quiet, edit.moveDown);
  later.focus();

  fireEvent.click(later);

  await waitFor(() => expect(titles()).toEqual([types.reply, types.followUpDue, types.quiet]));
  const now = button(types.quiet, edit.moveDown);
  expect(document.activeElement).toBe(now);
  expect(now.getAttribute("aria-disabled")).toBe("true");
});

test("from two columns the arrows go left and right, and Width offers only the sizes that fit", async () => {
  mainWidth(700);
  await openDashboard({ preset: "threeEven", widgets: [widget(1, "reply", 3), widget(2, "quiet")] });
  await customize();

  expect(button(types.reply, edit.moveEarlier)).toBeDefined();
  expect(button(types.reply, edit.moveLater)).toBeDefined();
  const width = within(cellNamed(types.reply)).getByRole("radiogroup", { name: edit.width });
  expect(within(width).getAllByRole("radio").map((radio) => radio.getAttribute("aria-label"))).toEqual([words.sizes[1], words.sizes[2]]);
  expect(within(width).getByRole("radio", { name: words.sizes[2] }).getAttribute("aria-checked")).toBe("true");
});

test("a width pick sends one resize, and the Widget takes it", async () => {
  mainWidth(1200);
  await openDashboard();
  await customize();
  const width = within(cellNamed(types.quiet)).getByRole("radiogroup", { name: edit.width });
  expect(within(width).getAllByRole("radio")).toHaveLength(3);
  expect(within(width).getByRole("radio", { name: words.sizes[1] }).getAttribute("aria-checked")).toBe("true");

  fireEvent.click(within(width).getByRole("radio", { name: words.sizes[3] }));

  await waitFor(() => expect(cellNamed(types.quiet).style.getPropertyValue("--widget-three")).toBe("3"));
  expect(writes()).toEqual([{ method: "PATCH", body: { resize: { id: testId(2), span: 3 } } }]);
});

const grip = (title: string) => within(cellNamed(title)).queryByRole("button", { name: copy.common.components.sortable.move(title) });

test("from two columns each Widget's header starts with a grip named for it, left out of the Tab order", async () => {
  mainWidth(700);
  await openDashboard();
  expect(screen.queryByRole("button", { name: copy.common.components.sortable.move(types.reply) })).toBeNull();
  await customize();

  for (const title of [types.reply, types.quiet, types.followUpDue]) {
    const handle = grip(title);
    expect(within(handle?.closest("[data-slot=card-header]") as HTMLElement).getAllByRole("button")[0]).toBe(handle);
    expect(handle?.tabIndex).toBe(-1);
  }
});

test("on one column there is no grip, since the arrows move Widgets there", async () => {
  await openDashboard();
  await customize();

  expect(grip(types.reply)).toBeNull();
  expect(button(types.reply, edit.moveDown)).toBeDefined();
});

test("a touch screen gets no grip even with two columns, since drag is mouse only", async () => {
  mainWidth(700);
  const matchMedia = window.matchMedia;
  vi.spyOn(window, "matchMedia").mockImplementation((query) => (query === "(any-hover: hover)" ? { ...matchMedia(query), matches: false } : matchMedia(query)));
  await openDashboard();
  await customize();

  expect(grip(types.reply)).toBeNull();
  expect(button(types.reply, edit.moveLater)).toBeDefined();
});

test("Remove sends one remove with an Undo toast, and focus moves to Remove on the Widget now in its place", async () => {
  await openDashboard();
  await customize();
  const remove = button(types.quiet, edit.remove);
  remove.focus();

  fireEvent.click(remove);

  await waitFor(() => expect(titles()).toEqual([types.reply, types.followUpDue]));
  expect(writes()).toEqual([{ method: "PATCH", body: { remove: testId(2) } }]);
  expect(await screen.findByRole("button", { name: copy.common.undo })).toBeDefined();
  expect(document.activeElement).toBe(button(types.followUpDue, edit.remove));
});

test("removing the last Widget there is moves focus to Done", async () => {
  await openDashboard({ preset: "threeEven", widgets: [widget(1, "reply")] });
  await customize();
  const remove = button(types.reply, edit.remove);
  remove.focus();

  fireEvent.click(remove);

  expect(await screen.findByText(words.empty.title)).toBeDefined();
  expect(document.activeElement).toBe(screen.getByRole("button", { name: edit.done }));
});

test("in edit mode the empty Dashboard leaves Add Widget to the page bar", async () => {
  await openDashboard({ preset: "threeEven", widgets: [] });
  expect(await screen.findByRole("button", { name: edit.addWidget })).toBeDefined();

  await customize();

  expect(screen.getAllByRole("button", { name: edit.addWidget })).toHaveLength(1);
  expect(screen.getByText(words.empty.title)).toBeDefined();
});

test("while the Dashboard loads or fails there is nothing to customize", async () => {
  api = fakeEntitiesApi({ records: {}, fallback: answerEmpty, dashboard: three });
  vi.stubGlobal("fetch", (url: string, init?: RequestInit) =>
    url === "/api/dashboard" ? Promise.resolve(Response.json({ message: copy.common.unexpectedError }, { status: 500 })) : api.fetch(url, init),
  );
  render(<App />);

  await screen.findByRole("alert");
  expect(screen.queryByRole("button", { name: edit.customizeDashboard })).toBeNull();
});

const barButtons = () =>
  within(screen.getByRole("heading", { level: 1 }).closest("header") as HTMLElement)
    .getAllByRole("button")
    .map((one) => one.getAttribute("aria-label") ?? one.textContent);
const grid = () => document.querySelector<HTMLElement>("[data-slot=dashboard-grid]");
const layoutButton = () => screen.getByRole("button", { name: edit.layout });

async function openLayout() {
  fireEvent.click(layoutButton());
  return screen.findByRole("dialog", { name: edit.layout });
}

async function openMore() {
  fireEvent.pointerDown(screen.getByRole("button", { name: copy.common.moreActions }), { button: 0, ctrlKey: false });
  return screen.findByRole("menu");
}

test("from two columns the page bar holds Add Widget, the layout menu, Done and the menu with Reset Layout", async () => {
  mainWidth(1200);
  await openDashboard();
  await customize();

  expect(barButtons().slice(0, 4)).toEqual([edit.addWidget, edit.layout, edit.done, copy.common.moreActions]);
  expect(within(await openMore()).getByRole("menuitem", { name: edit.resetLayout })).toBeDefined();
});

test("on one column there is no layout menu, since every preset shows one column there", async () => {
  await openDashboard();
  await customize();

  expect(barButtons().slice(0, 3)).toEqual([edit.addWidget, edit.done, copy.common.moreActions]);
  expect(screen.queryByRole("button", { name: edit.layout })).toBeNull();
});

test("the layout menu lists every preset with its picture, the current one checked", async () => {
  mainWidth(1200);
  await openDashboard();
  await customize();
  const menu = await openLayout();

  const options = within(menu).getAllByRole("option");
  expect(options.map((one) => one.textContent)).toEqual(dashboardPresets.map((preset) => preset.name));
  expect(options.map((one) => one.getAttribute("aria-checked"))).toEqual(dashboardPresets.map((preset) => String(preset.key === "threeEven")));
  expect(options.map((one) => one.querySelectorAll("[data-slot=preset-picture] > span").length)).toEqual(dashboardPresets.map((preset) => preset.columns.length));
});

test("a preset pick sends one preset edit, the grid takes its columns, and focus goes back to the layout button", async () => {
  mainWidth(1200);
  await openDashboard();
  await customize();
  const menu = await openLayout();

  fireEvent.click(within(menu).getByRole("option", { name: words.presets.wideCenter }));

  await waitFor(() => expect(grid()?.style.getPropertyValue("--dashboard-three")).toBe("minmax(0,1fr) minmax(0,2fr) minmax(0,1fr)"));
  expect(writes()).toEqual([{ method: "PATCH", body: { preset: "wideCenter" } }]);
  await waitFor(() => expect(screen.queryByRole("dialog", { name: edit.layout })).toBeNull());
  expect(document.activeElement).toBe(layoutButton());
  expect(screen.getByRole("button", { name: edit.done })).toBeDefined();
});

test("picking the preset already saved sends nothing", async () => {
  mainWidth(1200);
  await openDashboard();
  await customize();
  const menu = await openLayout();

  fireEvent.click(within(menu).getByRole("option", { name: words.presets.threeEven }));
  await act(async () => {});

  expect(writes()).toEqual([]);
});

test("Reset Layout resets at once with an Undo toast, stays in edit mode, and puts focus on Done", async () => {
  await openDashboard();
  await customize();
  fireEvent.click(within(await openMore()).getByRole("menuitem", { name: edit.resetLayout }));

  await waitFor(() => expect(titles()).toEqual([words.kinds.needsYou.title]));
  expect(writes()).toEqual([{ method: "DELETE", body: {} }]);
  expect(await screen.findByRole("button", { name: copy.common.undo })).toBeDefined();
  expect(screen.getByRole("button", { name: edit.done })).toBeDefined();
  expect(document.activeElement).toBe(screen.getByRole("button", { name: edit.done }));
});

test("on the default layout Reset Layout is unavailable, says why, and sends nothing", async () => {
  await openDashboard(null);
  await customize();
  const menu = await openMore();
  const reset = within(menu).getByRole("menuitem", { name: edit.resetLayout });

  expect(reset.getAttribute("aria-disabled")).toBe("true");
  expect(document.getElementById(reset.getAttribute("aria-describedby") ?? "")?.textContent).toBe(edit.resetUnavailable);

  fireEvent.click(reset);
  await act(async () => {});

  expect(writes()).toEqual([]);
  expect(screen.getByRole("menu")).toBeDefined();
});
