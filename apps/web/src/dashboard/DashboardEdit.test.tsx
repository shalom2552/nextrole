import { copy, dashboardPresets, type StoredDashboard, type Widget } from "@nextrole/shared";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { App } from "../App";
import { fakeEntitiesApi } from "../entities/fake-api";
import { answerEmpty } from "../notifications/fake-api";
import { testId } from "../option-lists/fake-api";

const words = copy.dashboard;
const edit = words.edit;
const named = edit.named;
const slugs = { reply: "waitingOnMe", quiet: "quiet", followUpDue: "followUpsDue" } as const;
const types = { reply: words.kinds.waitingOnMe.title, quiet: words.kinds.quiet.title, followUpDue: words.kinds.followUpsDue.title };

const widget = (n: number, kind: keyof typeof slugs, span: Widget["span"] = 1): Widget => ({ id: testId(n), kind: slugs[kind], span, options: {} });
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
  fireEvent.click(await screen.findByRole("button", { name: edit.editDashboard }));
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
  expect(screen.queryByRole("button", { name: named.remove(types.reply) })).toBeNull();

  const done = await customize();
  expect(document.activeElement).toBe(done);
  expect(screen.queryByRole("button", { name: edit.editDashboard })).toBeNull();
  expect(within(cellNamed(types.reply)).getAllByRole("button").map((one) => one.getAttribute("aria-label"))).toEqual([
    words.settings(types.reply),
    named.moveUp(types.reply),
    named.moveDown(types.reply),
    named.remove(types.reply),
  ]);
  expect(cells().every((cell) => cell.hasAttribute("data-editing"))).toBe(true);

  fireEvent.click(done);
  const customizeButton = await screen.findByRole("button", { name: edit.editDashboard });
  expect(document.activeElement).toBe(customizeButton);
  expect(screen.queryByRole("button", { name: named.remove(types.reply) })).toBeNull();
  expect(cells().some((cell) => cell.hasAttribute("data-editing"))).toBe(false);
  expect(writes()).toEqual([]);
});

const bodies = () => [...document.querySelectorAll<HTMLElement>("[data-slot=widget-body]")];

test("from two columns every Widget body is inert in edit mode, and out of it none is", async () => {
  mainWidth(700);
  await openDashboard();
  await screen.findByRole("region", { name: types.reply });
  expect(bodies().some((body) => body.hasAttribute("inert"))).toBe(false);

  await customize();
  expect(bodies()).toHaveLength(3);
  expect(bodies().every((body) => body.hasAttribute("inert"))).toBe(true);
});

test("on one column edit mode shows each Widget's header and controls only, and Done brings the bodies back", async () => {
  await openDashboard();
  await screen.findByRole("region", { name: types.reply });
  expect(bodies()).toHaveLength(3);

  const done = await customize();
  expect(bodies()).toHaveLength(0);
  expect(button(types.quiet, named.moveUp(types.quiet))).toBeDefined();

  fireEvent.click(done);
  await screen.findByRole("button", { name: edit.editDashboard });
  expect(bodies()).toHaveLength(3);
});

test("on a phone Back leaves edit mode and stays on the Dashboard", async () => {
  window.innerWidth = 400;
  await openDashboard();
  await customize();
  await waitFor(() => expect(window.history.state?.layers?.length).toBe(1));

  act(() => window.history.back());

  expect(await screen.findByRole("button", { name: edit.editDashboard })).toBeDefined();
  expect(screen.queryByRole("button", { name: named.remove(types.reply) })).toBeNull();
  expect(window.location.pathname).toBe("/");
});

test("on one column the arrows go up and down and there is no width control", async () => {
  await openDashboard();
  await customize();

  expect(button(types.reply, named.moveUp(types.reply))).toBeDefined();
  expect(button(types.reply, named.moveDown(types.reply))).toBeDefined();
  expect(screen.queryByRole("radiogroup", { name: named.width(types.reply) })).toBeNull();
});

test("Move Later sends one move to the next Widget's place, then focus stays on Move Later of the moved Widget, scrolled into view", async () => {
  await openDashboard();
  await customize();
  const scrolled = vi.spyOn(Element.prototype, "scrollIntoView");
  const later = button(types.reply, named.moveDown(types.reply));
  later.focus();

  fireEvent.click(later);

  await waitFor(() => expect(titles()).toEqual([types.quiet, types.reply, types.followUpDue]));
  expect(writes()).toEqual([{ method: "PATCH", body: { move: { id: testId(1), to: testId(2) } } }]);
  expect(document.activeElement).toBe(button(types.reply, named.moveDown(types.reply)));
  expect(scrolled.mock.contexts).toContain(cellNamed(types.reply));
});

test("Move Earlier sends one move to the previous Widget's place and keeps focus on Move Earlier", async () => {
  await openDashboard();
  await customize();
  const earlier = button(types.followUpDue, named.moveUp(types.followUpDue));
  earlier.focus();

  fireEvent.click(earlier);

  await waitFor(() => expect(titles()).toEqual([types.reply, types.followUpDue, types.quiet]));
  expect(writes()).toEqual([{ method: "PATCH", body: { move: { id: testId(3), to: testId(2) } } }]);
  expect(document.activeElement).toBe(button(types.followUpDue, named.moveUp(types.followUpDue)));
});

test("the arrows at the ends are aria-disabled, keep focus and send nothing", async () => {
  await openDashboard();
  await customize();
  const first = button(types.reply, named.moveUp(types.reply));
  const last = button(types.followUpDue, named.moveDown(types.followUpDue));

  expect(first.getAttribute("aria-disabled")).toBe("true");
  expect(last.getAttribute("aria-disabled")).toBe("true");
  expect(first.hasAttribute("disabled")).toBe(false);
  expect(button(types.reply, named.moveDown(types.reply)).hasAttribute("aria-disabled")).toBe(false);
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
  const later = button(types.quiet, named.moveDown(types.quiet));
  later.focus();

  fireEvent.click(later);

  await waitFor(() => expect(titles()).toEqual([types.reply, types.followUpDue, types.quiet]));
  const now = button(types.quiet, named.moveDown(types.quiet));
  expect(document.activeElement).toBe(now);
  expect(now.getAttribute("aria-disabled")).toBe("true");
});

test("from two columns the arrows go left and right, and Width offers only the sizes that fit", async () => {
  mainWidth(700);
  await openDashboard({ preset: "threeEven", widgets: [widget(1, "reply", 3), widget(2, "quiet")] });
  await customize();

  expect(button(types.reply, named.moveEarlier(types.reply))).toBeDefined();
  expect(button(types.reply, named.moveLater(types.reply))).toBeDefined();
  const width = within(cellNamed(types.reply)).getByRole("radiogroup", { name: named.width(types.reply) });
  expect(within(width).getAllByRole("radio").map((radio) => radio.getAttribute("aria-label"))).toEqual([words.sizes[1], words.sizes[2]]);
  expect(within(width).getByRole("radio", { name: words.sizes[2] }).getAttribute("aria-checked")).toBe("true");
});

test("a width pick sends one resize, and the Widget takes it", async () => {
  mainWidth(1200);
  await openDashboard();
  await customize();
  const width = within(cellNamed(types.quiet)).getByRole("radiogroup", { name: named.width(types.quiet) });
  expect(within(width).getAllByRole("radio")).toHaveLength(3);
  expect(within(width).getByRole("radio", { name: words.sizes[1] }).getAttribute("aria-checked")).toBe("true");

  fireEvent.click(within(width).getByRole("radio", { name: words.sizes[3] }));

  await waitFor(() => expect(cellNamed(types.quiet).style.getPropertyValue("--widget-three")).toBe("3"));
  expect(writes()).toEqual([{ method: "PATCH", body: { resize: { id: testId(2), span: 3 } } }]);
});

const grip = (title: string) => cellNamed(title).querySelector<HTMLElement>("[data-edit-control=grip]");

test("from two columns each Widget's header starts with a grip, left out of the Tab order and hidden from screen readers", async () => {
  mainWidth(700);
  await openDashboard();
  await screen.findByRole("region", { name: types.reply });
  expect(grip(types.reply)).toBeNull();
  await customize();

  for (const title of [types.reply, types.quiet, types.followUpDue]) {
    const handle = grip(title);
    expect(handle?.closest("[data-slot=card-header]")?.querySelector("button")).toBe(handle);
    expect(handle?.tabIndex).toBe(-1);
    expect(handle?.getAttribute("aria-hidden")).toBe("true");
    expect(within(cellNamed(title)).queryByRole("button", { name: copy.common.components.sortable.move(title) })).toBeNull();
  }
});

test("on one column there is no grip, since the arrows move Widgets there", async () => {
  await openDashboard();
  await customize();

  expect(grip(types.reply)).toBeNull();
  expect(button(types.reply, named.moveDown(types.reply))).toBeDefined();
});

test("a touch screen gets no grip even with two columns, since drag is mouse only", async () => {
  mainWidth(700);
  const matchMedia = window.matchMedia;
  vi.spyOn(window, "matchMedia").mockImplementation((query) => (query === "(any-hover: hover)" ? { ...matchMedia(query), matches: false } : matchMedia(query)));
  await openDashboard();
  await customize();

  expect(grip(types.reply)).toBeNull();
  expect(button(types.reply, named.moveLater(types.reply))).toBeDefined();
});

test("Remove sends one remove with an Undo toast, and focus moves to Remove on the Widget now in its place", async () => {
  await openDashboard();
  await customize();
  const remove = button(types.quiet, named.remove(types.quiet));
  remove.focus();

  fireEvent.click(remove);

  await waitFor(() => expect(titles()).toEqual([types.reply, types.followUpDue]));
  expect(writes()).toEqual([{ method: "PATCH", body: { remove: testId(2) } }]);
  expect(await screen.findByRole("button", { name: copy.common.undo })).toBeDefined();
  expect(document.activeElement).toBe(button(types.followUpDue, named.remove(types.followUpDue)));
});

test("removing the last Widget there is moves focus to Done", async () => {
  await openDashboard({ preset: "threeEven", widgets: [widget(1, "reply")] });
  await customize();
  const remove = button(types.reply, named.remove(types.reply));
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
  expect(screen.queryByRole("button", { name: edit.editDashboard })).toBeNull();
});

const barButtons = () =>
  within(screen.getByRole("heading", { level: 1 }).closest("header") as HTMLElement)
    .getAllByRole("button")
    .map((one) => one.getAttribute("aria-label") ?? one.textContent)
    .filter((name) => name !== copy.app.commands.title);
const grid = () => document.querySelector<HTMLElement>("[data-slot=dashboard-grid]");
const layoutButton = () => screen.getByRole("button", { name: edit.layout });

async function openLayout() {
  fireEvent.click(layoutButton());
  return screen.findByRole("dialog", { name: edit.layout });
}

async function openMore() {
  fireEvent.click(screen.getByRole("button", { name: copy.common.moreActions }));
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

  const { kinds } = words;
  await waitFor(() => expect(titles()).toEqual([kinds.followUpsDue.title, kinds.waitingOnMe.title, kinds.quiet.title, kinds.pipeline.title, kinds.recentInteractions.title]));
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

test("each Widget's controls carry its title, so no two controls on the screen share a name", async () => {
  mainWidth(1200);
  await openDashboard();
  await customize();

  const names = cells().flatMap((cell) => [...within(cell).getAllByRole("button"), within(cell).getByRole("radiogroup")].map((one) => one.getAttribute("aria-label")));
  expect(new Set(names).size).toBe(names.length);
  expect(button(types.quiet, named.moveEarlier(types.quiet))).toBeDefined();
  expect(button(types.quiet, named.moveLater(types.quiet))).toBeDefined();
  expect(button(types.quiet, named.remove(types.quiet))).toBeDefined();
  const width = within(cellNamed(types.quiet)).getByRole("radiogroup", { name: named.width(types.quiet) });
  expect(within(width).getAllByRole("radio").map((radio) => radio.getAttribute("aria-label"))).toEqual([words.sizes[1], words.sizes[2], words.sizes[3]]);
});

test("a Widget that ends a row widens to fill it, while its Width still shows the width asked", async () => {
  mainWidth(700);
  await openDashboard({ preset: "wideCenter", widgets: [widget(1, "reply"), widget(2, "quiet", 2)] });
  await screen.findByRole("region", { name: types.reply });

  expect(cellNamed(types.reply).style.getPropertyValue("--widget-two")).toBe("2");
  expect(cellNamed(types.reply).style.getPropertyValue("--widget-three")).toBe("1");
  await customize();
  const width = within(cellNamed(types.reply)).getByRole("radiogroup", { name: named.width(types.reply) });
  expect(within(width).getByRole("radio", { name: words.sizes[1] }).getAttribute("aria-checked")).toBe("true");
});

test("after Undo of a remove, focus lands on Remove of the Widget that came back", async () => {
  await openDashboard();
  const before = api.dashboard.stored;
  const answer = api.fetch;
  vi.stubGlobal("fetch", (url: string, init?: RequestInit) => {
    if (url !== "/api/changes/dashboard-change-1/undo") return answer(url, init);
    api.dashboard.stored = before;
    return Promise.resolve(Response.json({ undone: { id: "dashboard-change-1", label: words.changes.removed(types.quiet) } }));
  });
  await customize();
  const remove = button(types.quiet, named.remove(types.quiet));
  remove.focus();
  fireEvent.click(remove);
  await waitFor(() => expect(titles()).toEqual([types.reply, types.followUpDue]));

  const undo = await screen.findByRole("button", { name: copy.common.undo });
  undo.focus();
  fireEvent.click(undo);

  await waitFor(() => expect(titles()).toEqual([types.reply, types.quiet, types.followUpDue]));
  await waitFor(() => expect(document.activeElement).toBe(button(types.quiet, named.remove(types.quiet))));
});

test("Escape closes an open menu first, then leaves edit mode with focus on Edit Dashboard", async () => {
  mainWidth(1200);
  await openDashboard();
  await customize();
  const pressEscape = () => fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });

  await openMore();
  pressEscape();
  await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
  expect(screen.getByRole("button", { name: edit.done })).toBeDefined();

  await openLayout();
  pressEscape();
  await waitFor(() => expect(screen.queryByRole("dialog", { name: edit.layout })).toBeNull());
  expect(screen.getByRole("button", { name: edit.done })).toBeDefined();

  pressEscape();
  const toggle = await screen.findByRole("button", { name: edit.editDashboard });
  expect(document.activeElement).toBe(toggle);
  expect(screen.queryByRole("button", { name: named.remove(types.reply) })).toBeNull();
});

test("at two columns the layout menu says three-column layouts show as two even columns", async () => {
  mainWidth(700);
  await openDashboard();
  await customize();

  expect(within(await openLayout()).getByText(edit.twoColumns)).toBeDefined();
});

test("at three columns the layout menu leaves that line out", async () => {
  mainWidth(1200);
  await openDashboard();
  await customize();

  expect(within(await openLayout()).queryByText(edit.twoColumns)).toBeNull();
});
