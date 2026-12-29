import { changeToast, copy, type Dashboard, defaultDashboard, type Widget } from "@nextrole/shared";
import { focusManager } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, expect, onTestFinished, test, vi } from "vitest";
import { App } from "../App";
import { fakeEntitiesApi } from "../entities/fake-api";
import { answerEmpty } from "../notifications/fake-api";
import { failedBecause } from "../api/client";
import { testId } from "../option-lists/fake-api";
import { waitingPath } from "../interactions/api";
import { dashboardPath } from "./api";
import { testView } from "../views/fake-api";
import { widgetKinds } from "./kinds";

const words = copy.dashboard;
const { recentInteractions: recent, quiet } = words.kinds;

const widget = (n: number, kind: string, options: Record<string, unknown> = {}): Widget => ({ id: testId(n), kind, options, width: 1, home: "main", stack: 0 });
const holding = (widgets: Widget[]): Dashboard => ({ ...defaultDashboard, widgets });
const desktopWidth = window.innerWidth;

afterEach(() => {
  window.innerWidth = desktopWidth;
  focusManager.setFocused(undefined);
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  window.history.replaceState(null, "", "/");
});

function serve(dashboard: Dashboard | null, answer?: (url: string) => Response | Promise<Response> | undefined) {
  const api = fakeEntitiesApi({ records: {}, fallback: answerEmpty, dashboard });
  const fetch = vi.fn(async (url: string, init?: RequestInit) => (await answer?.(url)) ?? api.fetch(url, init));
  vi.stubGlobal("fetch", fetch);
  return () => fetch.mock.calls.filter(([url]) => url === dashboardPath).length;
}

async function openDashboard() {
  render(<App />);
  await screen.findByRole("heading", { level: 1, name: copy.app.nav.dashboard });
}

const column = () => document.querySelector<HTMLElement>("[data-slot=dashboard-column]");
const cells = () => [...document.querySelectorAll<HTMLElement>("[data-slot=dashboard-widget]")];

test("it shows a loading block, then the saved Widgets", async () => {
  let answer: (response: Response) => void = () => {};
  const held = new Promise<Response>((resolve) => {
    answer = resolve;
  });
  serve(holding([widget(1, "quiet")]), (url) => (url === dashboardPath ? held : undefined));
  await openDashboard();

  expect(screen.getByRole("status", { name: copy.common.loadingLabel })).toBeDefined();
  answer(Response.json(holding([widget(1, "quiet")])));
  expect(await screen.findByRole("region", { name: quiet.title })).toBeDefined();
  await waitFor(() => expect(screen.queryByRole("status", { name: copy.common.loadingLabel })).toBeNull());
});

test("a failed load says so with Retry, which reads again", async () => {
  let failing = true;
  const reads = serve(holding([widget(1, "quiet")]), (url) => (url === dashboardPath && failing ? Response.json({ message: copy.common.unexpectedError }, { status: 500 }) : undefined));
  await openDashboard();

  const alert = await screen.findByRole("alert");
  expect(within(alert).getByText(words.loadError)).toBeDefined();
  failing = false;
  fireEvent.click(within(alert).getByRole("button", { name: copy.common.retry }));
  expect(await screen.findByRole("region", { name: quiet.title })).toBeDefined();
  expect(reads()).toBe(2);
});

test("with nothing saved it shows the default Widgets in one column, in phone order", async () => {
  serve(null);
  await openDashboard();

  const { kinds } = words;
  const titles = [kinds.reminders.title, kinds.followUpsDue.title, kinds.pipeline.title, kinds.recentInteractions.title, kinds.quiet.title];
  await screen.findByRole("region", { name: kinds.recentInteractions.title });
  expect(cells().map((cell) => within(cell).getByRole("heading").textContent)).toEqual(titles);
});

test("the Top Band counts what is due, the active Applications, those applied to this week and the Quiet ones, and with the day clear it has no next line", async () => {
  const counted = (total: number) => ({ rows: [], total });
  serve(holding([]), (url) => (url === waitingPath ? Response.json({ states: { followUpDue: counted(2), quiet: counted(1) }, next: null }) : undefined));
  await openDashboard();

  const band = await screen.findByRole("region", { name: words.band.label });
  expect(await within(band).findByText("2")).toBeDefined();
  const { numbers } = words.band;
  expect([...band.querySelectorAll("[data-slot=tile-name]")].map((tile) => tile.textContent)).toEqual([numbers.due, numbers.active, numbers.applied, numbers.quiet]);
  expect(within(band).queryByText(/^Next at /)).toBeNull();
});

test("a Dashboard with no Widgets says how they get there", async () => {
  serve(holding([]));
  await openDashboard();

  expect(await screen.findByText(words.empty.title)).toBeDefined();
  expect(screen.getByText(words.empty.description)).toBeDefined();
  expect(column()).toBeNull();
});

test("Widgets of a kind this app does not know, or no longer has, are left out, and the rest keep their order", async () => {
  serve(holding([widget(1, "recentInteractions"), widget(2, "goneKind"), widget(3, "waitingOnMe", { show: 10 }), widget(4, "quiet")]));
  await openDashboard();

  await screen.findByRole("region", { name: quiet.title });
  expect(cells().map((cell) => within(cell).getByRole("heading").textContent)).toEqual([recent.title, quiet.title]);
});

test("a stored Widget of a removed kind takes no room: the cards around it are laid out as if it were never there", async () => {
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(1200);
  serve({ ...holding([widget(1, "followUpsDue"), { ...widget(2, "waitingOnMe"), width: 2 }, widget(3, "quiet")]), sides: "none", columns: 2, heights: "even" });
  await openDashboard();

  await screen.findByRole("region", { name: quiet.title });
  expect(cells().map((cell) => cell.style.getPropertyValue("--card-width"))).toEqual(["1", "1"]);
});

test("only unknown kinds leave the Dashboard empty", async () => {
  serve(holding([widget(1, "goneKind")]));
  await openDashboard();

  expect(await screen.findByText(words.empty.title)).toBeDefined();
});

test("a both-sides layout draws left, main and right zones, and a narrow board draws one column in phone order", async () => {
  const placed = (n: number, kind: string, home: Widget["home"]) => ({ ...widget(n, kind), home });
  const both = { ...holding([placed(1, "quiet", "right"), placed(2, "recentInteractions", "main"), placed(3, "reminders", "left"), placed(4, "followUpsDue", "main")]), sides: "both" as const };
  const { kinds } = words;
  const width = vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(1200);
  serve(both);
  const { unmount } = render(<App />);
  await screen.findByRole("region", { name: kinds.followUpsDue.title });
  const zones = [...document.querySelectorAll<HTMLElement>("[data-slot=dashboard-zone]")];
  expect(
    zones.map((zone) => [
      zone.dataset.zone,
      within(zone)
        .getAllByRole("heading")
        .map((heading) => heading.textContent),
    ]),
  ).toEqual([
    ["left", [kinds.reminders.title]],
    ["main", [kinds.recentInteractions.title, kinds.followUpsDue.title]],
    ["right", [quiet.title]],
  ]);
  expect(column()).toBeNull();
  unmount();

  width.mockReturnValue(400);
  serve(both);
  await openDashboard();
  await screen.findByRole("region", { name: kinds.followUpsDue.title });
  expect(document.querySelector("[data-slot=dashboard-zone]")).toBeNull();
  expect(cells().map((cell) => within(cell).getByRole("heading").textContent)).toEqual([kinds.reminders.title, recent.title, kinds.followUpsDue.title, quiet.title]);
});

const edit = words.edit;
const three = holding([widget(1, "recentInteractions"), widget(2, "quiet"), widget(3, "followUpsDue")]);
const titles = () => cells().map((cell) => within(cell).getByRole("heading").textContent);
const cellNamed = (title: string) => screen.getByRole("region", { name: title }).closest<HTMLElement>("[data-slot=dashboard-widget]") as HTMLElement;
const removeOf = (title: string) => within(cellNamed(title)).getByRole("button", { name: edit.named.remove(title) });
const button = (name: string) => screen.getByRole("button", { name });
const gearOf = (title: string) => within(cellNamed(title)).getByRole("button", { name: copy.dashboard.settings(title) });

async function openGear(title: string) {
  fireEvent.click(gearOf(title));
  return screen.findByRole("dialog", { name: copy.dashboard.settings(title) });
}

const widthGroup = (menu: HTMLElement) => within(menu).queryByRole("radiogroup", { name: edit.width });

async function closeGear(title: string) {
  fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });
  await waitFor(() => expect(screen.queryByRole("dialog", { name: copy.dashboard.settings(title) })).toBeNull());
}

async function pickWidth(title: string, choice: string) {
  const menu = await openGear(title);
  const group = widthGroup(menu) as HTMLElement;
  fireEvent.click(within(group).getByRole("radio", { name: choice }));
  await waitFor(() => expect(within(group).getByRole("radio", { name: choice }).getAttribute("aria-checked")).toBe("true"));
  await closeGear(title);
  return choice;
}

type Answer = (url: string, init?: RequestInit) => Response | undefined;

async function editing(dashboard: Dashboard = three, answer?: Answer, mainWidth = 1200) {
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(mainWidth);
  const api = fakeEntitiesApi({ records: {}, fallback: answerEmpty, dashboard });
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => answer?.(url, init) ?? api.fetch(url, init)),
  );
  await openDashboard();
  fireEvent.click(await screen.findByRole("button", { name: edit.editDashboard }));
  await screen.findByRole("button", { name: edit.done });
  return api;
}

test("Edit Dashboard turns Edit mode on with focus on the panel's Add Widget, each card header ends in its Settings, named Width and Remove and the body is inert, and Done with no change sends nothing", async () => {
  const api = await editing();

  expect(document.activeElement).toBe(button(edit.addWidget));
  expect(screen.queryByRole("button", { name: edit.editDashboard })).toBeNull();
  expect(
    within(cellNamed(quiet.title))
      .getAllByRole("button")
      .map((one) => one.getAttribute("aria-label") ?? one.textContent),
  ).toEqual([edit.named.move(quiet.title), copy.dashboard.settings(quiet.title), edit.named.remove(quiet.title)]);
  expect(removeOf(quiet.title).closest("[data-slot=card-header]")).not.toBeNull();
  expect(cells().every((cell) => cell.querySelector("[data-slot=widget-body]")?.hasAttribute("inert"))).toBe(true);

  fireEvent.click(button(edit.done));

  expect(await screen.findByRole("button", { name: edit.editDashboard })).toBeDefined();
  expect(screen.queryByRole("button", { name: edit.named.remove(quiet.title) })).toBeNull();
  expect(api.dashboard.writes).toEqual([]);
});

test("Remove takes the card out of the draft with focus on the next card's Remove, the last one leaves focus on Done, and nothing is sent", async () => {
  const api = await editing(holding([widget(1, "recentInteractions"), widget(2, "quiet")]));

  fireEvent.click(removeOf(recent.title));
  await waitFor(() => expect(titles()).toEqual([quiet.title]));
  expect(document.activeElement).toBe(removeOf(quiet.title));

  fireEvent.click(removeOf(quiet.title));
  expect(await screen.findByText(words.empty.title)).toBeDefined();
  expect(document.activeElement).toBe(button(edit.done));
  expect(screen.getAllByRole("button", { name: edit.addWidget })).toHaveLength(2);
  expect(api.dashboard.writes).toEqual([]);
});

test("Save sends exactly one PUT of the draft and leaves Edit mode, and the removal's toast Undo brings the Widget back", async () => {
  let undone = 0;
  const api = await editing(three, (url) => {
    if (url !== "/api/changes/dashboard-change-1/undo") return undefined;
    undone += 1;
    api.dashboard.stored = three;
    return Response.json({ undone: { id: "dashboard-change-1", label: words.changes.saved } });
  });

  fireEvent.click(removeOf(quiet.title));
  fireEvent.click(button(edit.save));

  expect(await screen.findByRole("button", { name: edit.editDashboard })).toBeDefined();
  expect(api.dashboard.writes).toEqual([{ method: "PUT", body: holding([widget(1, "recentInteractions"), widget(3, "followUpsDue")]) }]);
  expect(titles()).toEqual([recent.title, words.kinds.followUpsDue.title]);

  fireEvent.click(await screen.findByRole("button", { name: copy.app.undo.button }));

  await waitFor(() => expect(titles()).toEqual([recent.title, quiet.title, words.kinds.followUpsDue.title]));
  expect(undone).toBe(1);
  expect(api.dashboard.writes).toHaveLength(1);
});

test("Save and Discard are off with no change, and a Save that changed only the layout shows the change toast with Undo", async () => {
  const api = await editing({ ...defaultDashboard, columns: 3 });
  expect(button(edit.save)).toHaveProperty("disabled", true);
  expect(button(edit.discard)).toHaveProperty("disabled", true);

  fireEvent.click(button(edit.reset));
  fireEvent.click(button(edit.save));

  await waitFor(() => expect(api.dashboard.writes).toEqual([{ method: "PUT", body: defaultDashboard }]));
  await screen.findByRole("button", { name: edit.editDashboard });
  expect(
    await screen.findByText(
      changeToast({
        kind: "changed",
        thing: { title: { one: copy.terms.dashboard.title, many: copy.terms.dashboard.title }, sentence: { one: copy.terms.dashboard.sentence, many: copy.terms.dashboard.sentence } },
      }) as string,
    ),
  ).toBeDefined();
});

test("Reset puts the default in the draft and stays in Edit mode, its Undo puts the draft back, and it is off at the default", async () => {
  const api = await editing({ ...defaultDashboard, columns: 3 });

  fireEvent.click(button(edit.reset));

  expect(await screen.findByText(edit.resetDone)).toBeDefined();
  expect(button(edit.reset)).toHaveProperty("disabled", true);
  expect(button(edit.done)).toBeDefined();

  fireEvent.click(await screen.findByRole("button", { name: copy.app.undo.button }));

  await waitFor(() => expect(button(edit.reset)).toHaveProperty("disabled", false));
  expect(button(edit.save)).toHaveProperty("disabled", true);
  expect(api.dashboard.writes).toEqual([]);
});

test("an empty Dashboard keeps Add Widget in Edit mode, and Escape out of the window it opens puts focus back on it", async () => {
  serve(holding([]));
  await openDashboard();
  const empty = await screen.findByRole("button", { name: edit.addWidget });

  fireEvent.click(empty);
  await screen.findByRole("dialog", { name: edit.addWidget });

  fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });

  await waitFor(() => expect(screen.queryByRole("dialog", { name: edit.addWidget })).toBeNull());
  await waitFor(() => expect(document.activeElement).toBe(empty));
  expect(button(edit.done)).toBeDefined();
});

test("a Settings pick in Edit mode goes to the draft: nothing is sent, Discard drops it, and Save sends it in the one PUT", async () => {
  const note = words.kinds.stickyNote;
  const api = await editing(holding([widget(1, "stickyNote", { note: null })]));
  const pickLarge = async () => {
    fireEvent.click(within(cellNamed(note.title)).getByRole("button", { name: words.settings(note.title) }));
    fireEvent.click(await screen.findByRole("radio", { name: note.heights.large }));
    await waitFor(() => expect(button(edit.discard)).toHaveProperty("disabled", false));
    fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog", { name: words.settings(note.title) })).toBeNull());
  };

  await pickLarge();
  expect(api.dashboard.writes).toEqual([]);

  fireEvent.click(button(edit.discard));
  await waitFor(() => expect(button(edit.discard)).toHaveProperty("disabled", true));
  expect(api.dashboard.writes).toEqual([]);

  await pickLarge();
  fireEvent.click(button(edit.save));

  await waitFor(() => expect(api.dashboard.writes).toEqual([{ method: "PUT", body: holding([widget(1, "stickyNote", { note: null, height: "large" })]) }]));
});

test("Discard stays in Edit mode with the saved layout, sends nothing, and its Undo brings the draft back", async () => {
  const api = await editing();
  fireEvent.click(removeOf(quiet.title));
  await waitFor(() => expect(titles()).toEqual([recent.title, words.kinds.followUpsDue.title]));

  fireEvent.click(button(edit.discard));

  await waitFor(() => expect(titles()).toEqual([recent.title, quiet.title, words.kinds.followUpsDue.title]));
  expect(button(edit.done)).toBeDefined();
  expect(button(edit.discard)).toHaveProperty("disabled", true);
  expect(await screen.findByText(edit.discarded)).toBeDefined();

  fireEvent.click(await screen.findByRole("button", { name: copy.app.undo.button }));

  expect(await screen.findByRole("button", { name: edit.done })).toBeDefined();
  expect(titles()).toEqual([recent.title, words.kinds.followUpsDue.title]);
  expect(api.dashboard.writes).toEqual([]);
});

test("a refetch during Edit mode keeps the draft", async () => {
  const api = await editing();
  fireEvent.click(removeOf(quiet.title));
  const reads = () => api.dashboard.fetch.mock.calls.filter(([, init]) => (init?.method ?? "GET") === "GET").length;
  const before = reads();
  api.dashboard.stored = holding([widget(1, "recentInteractions"), widget(2, "quiet"), widget(3, "followUpsDue"), widget(4, "reminders")]);

  focusManager.setFocused(false);
  act(() => focusManager.setFocused(true));

  await waitFor(() => expect(reads()).toBeGreaterThan(before));
  await act(async () => {});
  expect(titles()).toEqual([recent.title, words.kinds.followUpsDue.title]);
  expect(button(edit.done)).toBeDefined();
});

test("Escape saves the draft and leaves Edit mode", async () => {
  const api = await editing();
  fireEvent.click(removeOf(quiet.title));

  fireEvent.keyDown(document.body, { key: "Escape" });

  expect(await screen.findByRole("button", { name: edit.editDashboard })).toBeDefined();
  expect(api.dashboard.writes).toEqual([{ method: "PUT", body: holding([widget(1, "recentInteractions"), widget(3, "followUpsDue")]) }]);
  expect(document.activeElement).toBe(button(edit.editDashboard));
});

function stubPointer(over: (x: number, y: number) => Element | null = () => null) {
  const box = Element.prototype.getBoundingClientRect;
  Object.assign(Element.prototype, { setPointerCapture: vi.fn() });
  Object.assign(document, { elementFromPoint: over });
  const boxes = vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    return this.matches("[data-dashboard-scroller]") ? new DOMRect(0, 0, 1000, 800) : box.call(this);
  });
  onTestFinished(() => {
    Reflect.deleteProperty(Element.prototype, "setPointerCapture");
    Reflect.deleteProperty(document, "elementFromPoint");
    boxes.mockRestore();
  });
}

const lifted = () => document.querySelectorAll("[data-drop-slot], [data-slot=widget-overlay]").length;

function liftCard(cell: HTMLElement) {
  fireEvent.pointerDown(cell.querySelector("[data-slot=card-header]") as HTMLElement, { pointerId: 1, isPrimary: true, button: 0, pointerType: "mouse", clientX: 10, clientY: 10 });
  fireEvent.pointerMove(window, { pointerId: 1, pointerType: "mouse", clientX: 30, clientY: 40 });
}

test("Escape during a card drag puts the card back and stays in Edit mode, every time", async () => {
  stubPointer();
  const api = await editing();
  const cell = cellNamed(quiet.title);

  for (const _ of [1, 2]) {
    liftCard(cell);
    expect([cell.hasAttribute("data-drop-slot"), lifted()]).toEqual([true, 2]);

    fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });
    fireEvent.pointerUp(window, { pointerId: 1, pointerType: "mouse", clientX: 30, clientY: 40 });

    expect([cell.hasAttribute("data-drop-slot"), lifted()]).toEqual([false, 0]);
    expect(document.activeElement).toBe(cell);
    expect(button(edit.done)).toBeDefined();
  }
  expect(titles()).toEqual([recent.title, quiet.title, words.kinds.followUpsDue.title]);
  expect(api.dashboard.writes).toEqual([]);
});

test("a press on a header's Settings or Remove lifts nothing", async () => {
  stubPointer();
  await editing();

  for (const control of [gearOf(quiet.title), removeOf(quiet.title)]) {
    fireEvent.pointerDown(control, { pointerId: 1, isPrimary: true, button: 0, pointerType: "mouse", clientX: 10, clientY: 10 });
    fireEvent.pointerMove(window, { pointerId: 1, pointerType: "mouse", clientX: 30, clientY: 40 });
    expect(lifted()).toBe(0);
    fireEvent.pointerUp(window, { pointerId: 1, pointerType: "mouse", clientX: 30, clientY: 40 });
  }
});

test("a press on a card's body lifts the card, as its header does", async () => {
  stubPointer();
  await editing();
  const cell = cellNamed(quiet.title);

  fireEvent.pointerDown(cell.querySelector("[data-slot=widget-body]") as HTMLElement, { pointerId: 1, isPrimary: true, button: 0, pointerType: "mouse", clientX: 10, clientY: 10 });
  fireEvent.pointerMove(window, { pointerId: 1, pointerType: "mouse", clientX: 30, clientY: 40 });
  expect([cell.hasAttribute("data-drop-slot"), lifted()]).toEqual([true, 2]);
  fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });
  fireEvent.pointerUp(window, { pointerId: 1, pointerType: "mouse", clientX: 30, clientY: 40 });
});

test("leaving Edit mode mid-drag puts a card back and drops a carried Widget without opening Add Widget", async () => {
  stubPointer();
  await editing();
  const cell = cellNamed(quiet.title);

  liftCard(cell);
  fireEvent.click(button(edit.done));
  expect(await screen.findByRole("button", { name: edit.editDashboard })).toBeDefined();
  expect([cell.hasAttribute("data-drop-slot"), lifted()]).toEqual([false, 0]);

  fireEvent.click(button(edit.editDashboard));
  fireEvent.click(await screen.findByRole("button", { name: edit.addWidget }));
  const tile = within(await screen.findByRole("dialog", { name: edit.addWidget })).getByRole("button", { name: words.kinds.pipeline.title });
  fireEvent.pointerDown(tile, { pointerId: 2, isPrimary: true, button: 0, pointerType: "mouse", clientX: 10, clientY: 10 });
  fireEvent.pointerMove(window, { pointerId: 2, pointerType: "mouse", clientX: 30, clientY: 40 });
  await waitFor(() => expect(screen.queryByRole("dialog", { name: edit.addWidget })).toBeNull());
  fireEvent.click(screen.getByRole("button", { name: edit.done, hidden: true }));

  expect(await screen.findByRole("button", { name: edit.editDashboard, hidden: true })).toBeDefined();
  fireEvent.pointerUp(window, { pointerId: 2, pointerType: "mouse", clientX: 30, clientY: 40 });
  expect(lifted()).toBe(0);
  expect(screen.queryByRole("dialog", { name: edit.addWidget })).toBeNull();
  expect(cells()).toHaveLength(3);
});

test("a Widget dragged out of Add Widget closes the window and lands where it is dropped, and Escape opens the window again and adds nothing", async () => {
  let over: Element | null = null;
  stubPointer(() => over);
  const api = await editing();
  const gallery = () => screen.queryByRole("dialog", { name: edit.addWidget });
  const lift = async (title: string) => {
    fireEvent.click(button(edit.addWidget));
    const tile = within(await screen.findByRole("dialog", { name: edit.addWidget })).getByRole("button", { name: title });
    fireEvent.pointerDown(tile, { pointerId: 1, isPrimary: true, button: 0, pointerType: "mouse", clientX: 10, clientY: 10 });
    fireEvent.pointerMove(window, { pointerId: 1, pointerType: "mouse", clientX: 30, clientY: 40 });
    await waitFor(() => expect(gallery()).toBeNull());
  };

  over = cellNamed(quiet.title);
  await lift(words.kinds.pipeline.title);
  await waitFor(() => expect(document.querySelector("[data-drop-slot]")).not.toBeNull());
  fireEvent.pointerUp(window, { pointerId: 1, pointerType: "mouse", clientX: 30, clientY: 40 });

  await waitFor(() => expect(titles()).toEqual([recent.title, quiet.title, words.kinds.pipeline.title, words.kinds.followUpsDue.title]));
  expect(document.querySelectorAll("[data-drop-slot], [data-slot=widget-overlay]")).toHaveLength(0);

  await lift(words.kinds.reminders.title);
  await waitFor(() => expect(document.querySelector("[data-drop-slot]")).not.toBeNull());
  fireEvent.keyDown(document.body, { key: "Escape" });

  expect(await screen.findByRole("dialog", { name: edit.addWidget })).toBeDefined();
  expect(cells()).toHaveLength(4);
  expect(document.querySelectorAll("[data-drop-slot], [data-slot=widget-overlay]")).toHaveLength(0);
  expect(screen.getByRole("button", { name: edit.done, hidden: true })).toBeDefined();
  expect(api.dashboard.writes).toEqual([]);
});

test("a Saved View dropped on the board waits there for its view: closing the picker takes it out and leaves the draft as it was, and a pick fills it in place", async () => {
  let over: Element | null = null;
  stubPointer(() => over);
  const view = testView(1, { name: "Recruiters" });
  const api = await editing(three, (url) => (url === "/api/views?entityType=contacts" ? Response.json([view]) : undefined));
  const before = titles();
  const { savedView } = words.kinds;
  const dropView = async () => {
    fireEvent.click(button(edit.addWidget));
    const tile = within(await screen.findByRole("dialog", { name: edit.addWidget })).getByRole("button", { name: savedView.title });
    fireEvent.pointerDown(tile, { pointerId: 1, isPrimary: true, button: 0, pointerType: "mouse", clientX: 10, clientY: 10 });
    fireEvent.pointerMove(window, { pointerId: 1, pointerType: "mouse", clientX: 30, clientY: 40 });
    await waitFor(() => expect(document.querySelector("[data-drop-slot]")).not.toBeNull());
    fireEvent.pointerUp(window, { pointerId: 1, pointerType: "mouse", clientX: 30, clientY: 40 });
    return screen.findByRole("dialog", { name: savedView.choose });
  };

  over = cellNamed(quiet.title);
  fireEvent.keyDown(await dropView(), { key: "Escape" });
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(titles()).toEqual(before);
  expect(button(edit.save).hasAttribute("disabled")).toBe(true);

  const picker = await dropView();
  expect(cells()).toHaveLength(before.length + 1);
  const id = cells()[2]?.dataset.widgetId;
  expect(within(cells()[2] as HTMLElement).getByText(savedView.noView.title)).toBeDefined();
  fireEvent.click(await within(picker).findByRole("option", { name: "Recruiters" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  await waitFor(() => expect(screen.queryByText(savedView.noView.title)).toBeNull());

  fireEvent.click(button(edit.save));
  await waitFor(() => expect(api.dashboard.writes).toHaveLength(1));
  const sent = api.dashboard.writes[0]?.body as Dashboard;
  expect(sent.widgets).toHaveLength(before.length + 1);
  expect(sent.widgets.find((each) => each.id === id)?.options).toEqual({ view: view.id });
});

test("a card dragged above the board aims at the nearest place and lands there, and one dragged beside the board goes back", async () => {
  stubPointer((_, y) => (y < 0 ? document.body : y < 100 ? cellNamed(recent.title) : cellNamed(words.kinds.followUpsDue.title)));
  const api = await editing();
  const order = () => [...document.querySelectorAll<HTMLElement>("[data-slot=dashboard-board] [data-widget-id]")].map((cell) => cell.dataset.widgetId);
  const move = (x: number, y: number) => fireEvent.pointerMove(window, { pointerId: 1, pointerType: "mouse", clientX: x, clientY: y });

  liftCard(cellNamed(quiet.title));
  move(30, 300);
  await waitFor(() => expect(order()).toEqual([testId(1), testId(3), testId(2)]));
  move(30, -10);
  await waitFor(() => expect(order()).toEqual([testId(2), testId(1), testId(3)]));
  fireEvent.pointerUp(window, { pointerId: 1, pointerType: "mouse", clientX: 30, clientY: -10 });
  expect(titles()).toEqual([quiet.title, recent.title, words.kinds.followUpsDue.title]);

  liftCard(cellNamed(quiet.title));
  move(30, 300);
  await waitFor(() => expect(order()).toEqual([testId(1), testId(3), testId(2)]));
  move(1200, 300);
  await waitFor(() => expect(order()).toEqual([testId(2), testId(1), testId(3)]));
  expect(spoken()).toBe(edit.moving.outside);
  fireEvent.pointerUp(window, { pointerId: 1, pointerType: "mouse", clientX: 1200, clientY: 300 });

  expect(titles()).toEqual([quiet.title, recent.title, words.kinds.followUpsDue.title]);
  expect(lifted()).toBe(0);
  expect(api.dashboard.writes).toEqual([]);
});

const gripOf = (title: string) => within(cellNamed(title)).getByRole("button", { name: edit.named.move(title) });
const spoken = () => document.querySelector("[data-slot=dashboard-board] > [aria-live]")?.textContent;

test("Space lifts a card by its grip, an arrow moves it with focus kept on the grip, Space drops it, and Save sends the moved order in one PUT, saying the Widgets were reordered", async () => {
  const api = await editing();

  fireEvent.keyDown(gripOf(quiet.title), { key: " " });
  expect(cellNamed(quiet.title).hasAttribute("data-lifted")).toBe(true);
  expect(spoken()).toContain(edit.moving.keys);
  fireEvent.keyDown(gripOf(quiet.title), { key: "ArrowLeft" });

  await waitFor(() => expect(titles()).toEqual([quiet.title, recent.title, words.kinds.followUpsDue.title]));
  await waitFor(() => expect(document.activeElement).toBe(gripOf(quiet.title)));
  expect(spoken()).toMatch(/^Now /);

  fireEvent.keyDown(gripOf(quiet.title), { key: " " });
  expect(cellNamed(quiet.title).hasAttribute("data-lifted")).toBe(false);
  expect(spoken()).toMatch(new RegExp(`^${quiet.title} dropped`));
  expect(api.dashboard.writes).toEqual([]);

  fireEvent.click(button(edit.save));

  expect(await screen.findByRole("button", { name: edit.editDashboard })).toBeDefined();
  expect(api.dashboard.writes).toEqual([{ method: "PUT", body: holding([widget(2, "quiet"), widget(1, "recentInteractions"), widget(3, "followUpsDue")]) }]);
  expect(await screen.findByText(changeToast({ kind: "reordered", thing: copy.terms.widget }) as string)).toBeDefined();
});

test("Escape after arrows puts the lifted card back and stays in Edit mode, and Escape with nothing lifted leaves it", async () => {
  const api = await editing();

  fireEvent.keyDown(gripOf(quiet.title), { key: "Enter" });
  fireEvent.keyDown(gripOf(quiet.title), { key: "ArrowLeft" });
  await waitFor(() => expect(titles()).toEqual([quiet.title, recent.title, words.kinds.followUpsDue.title]));
  fireEvent.keyDown(gripOf(quiet.title), { key: "Escape" });

  await waitFor(() => expect(titles()).toEqual([recent.title, quiet.title, words.kinds.followUpsDue.title]));
  expect(button(edit.done)).toBeDefined();
  expect(document.activeElement).toBe(gripOf(quiet.title));
  expect(spoken()).toBe(edit.moving.putBack(quiet.title));

  fireEvent.keyDown(gripOf(quiet.title), { key: "Escape" });

  expect(await screen.findByRole("button", { name: edit.editDashboard })).toBeDefined();
  expect(api.dashboard.writes).toEqual([]);
});

test("on a phone Back saves the draft, leaves Edit mode and stays on the Dashboard", async () => {
  window.innerWidth = 400;
  const api = await editing();
  await waitFor(() => expect(window.history.state?.layers?.length).toBe(1));
  fireEvent.click(removeOf(quiet.title));

  act(() => window.history.back());

  expect(await screen.findByRole("button", { name: edit.editDashboard })).toBeDefined();
  expect(api.dashboard.writes).toHaveLength(1);
  expect(window.location.pathname).toBe("/");
});

test("on a phone Back during a card drag puts the card back and stays in Edit mode", async () => {
  stubPointer();
  window.innerWidth = 400;
  const api = await editing();
  await waitFor(() => expect(window.history.state?.layers?.length).toBe(1));
  fireEvent.click(removeOf(quiet.title));
  const cell = cellNamed(recent.title);
  liftCard(cell);

  act(() => window.history.back());

  await waitFor(() => expect([cell.hasAttribute("data-drop-slot"), lifted()]).toEqual([false, 0]));
  await waitFor(() => expect(window.history.state?.layers?.length).toBe(1));
  expect(button(edit.done)).toBeDefined();
  expect(api.dashboard.writes).toEqual([]);
});

test("a failed save stays in Edit mode with the draft and says why", async () => {
  const api = await editing(three, (url, init) => (url === dashboardPath && init?.method === "PUT" ? Response.json({ message: copy.common.unexpectedError }, { status: 500 }) : undefined));
  fireEvent.click(removeOf(quiet.title));

  fireEvent.click(button(edit.save));

  expect(await screen.findByText(failedBecause(words.saveError, copy.common.unexpectedError))).toBeDefined();
  expect(button(edit.done)).toBeDefined();
  expect(titles()).toEqual([recent.title, words.kinds.followUpsDue.title]);
  expect(api.dashboard.writes).toEqual([]);
});

test("in Edit mode Remove shows a Widget removed toast, and Ctrl+Z puts the Widget back in its place in the draft without sending anything", async () => {
  const api = await editing();
  fireEvent.click(removeOf(quiet.title));
  expect(await screen.findByText(changeToast({ kind: "removed", thing: copy.terms.widget }) ?? "")).toBeDefined();
  expect(titles()).toEqual([recent.title, words.kinds.followUpsDue.title]);

  fireEvent.keyDown(window, { key: "z", ctrlKey: true });

  await waitFor(() => expect(titles()).toEqual([recent.title, quiet.title, words.kinds.followUpsDue.title]));
  expect(button(edit.done)).toBeDefined();
  expect(api.dashboard.writes).toEqual([]);
});

async function viewing(dashboard: Dashboard = three, mainWidth = 1200) {
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(mainWidth);
  const api = fakeEntitiesApi({ records: {}, fallback: answerEmpty, dashboard });
  vi.stubGlobal("fetch", api.fetch);
  await openDashboard();
  await screen.findByRole("region", { name: quiet.title });
  return api;
}

test("out of Edit mode Remove Widget in the gear takes the card out at once, sends the Dashboard and says Widget removed", async () => {
  const api = await viewing();
  const menu = await openGear(quiet.title);

  fireEvent.click(within(menu).getByRole("option", { name: edit.removeWidget }));

  expect(await screen.findByText(changeToast({ kind: "removed", thing: copy.terms.widget }) ?? "")).toBeDefined();
  await waitFor(() => expect(api.dashboard.writes).toEqual([{ method: "PUT", body: holding([widget(1, "recentInteractions"), widget(3, "followUpsDue")]) }]));
  expect(titles()).toEqual([recent.title, words.kinds.followUpsDue.title]);
});

test("out of Edit mode a Width pick in the gear sends the new width", async () => {
  const api = await viewing();

  await pickWidth(quiet.title, "2");

  await waitFor(() => expect(api.dashboard.writes).toHaveLength(1));
  const sent = api.dashboard.writes[0]?.body as Dashboard;
  expect(sent.widgets.map((one) => one.width)).toEqual([1, 2, 1]);
});

test("Hide When Empty hides an empty Widget out of Edit mode, and Edit mode shows it with a Hidden tag", async () => {
  const api = await viewing(holding([widget(1, "recentInteractions"), widget(2, "quiet")]));
  const menu = await openGear(quiet.title);
  const toggle = within(menu).getByRole("option", { name: edit.hideEmpty });
  expect(toggle.getAttribute("aria-checked")).toBe("false");

  fireEvent.click(toggle);

  await waitFor(() => expect(api.dashboard.writes).toEqual([{ method: "PATCH", body: { options: { id: testId(2), options: { hideEmpty: true } } } }]));
  await waitFor(() => expect(screen.queryByRole("region", { name: quiet.title })).toBeNull());
  expect(await screen.findByText(changeToast({ kind: "hidden", thing: copy.terms.widget }) ?? "")).toBeDefined();
  expect(screen.queryByRole("dialog", { name: copy.dashboard.settings(quiet.title) })).toBeNull();

  fireEvent.click(await screen.findByRole("button", { name: edit.editDashboard }));
  const cell = cellNamed(quiet.title);
  expect(cell.hasAttribute("data-gone")).toBe(true);
  expect(within(cell).getByText(edit.hidden)).toBeDefined();
  expect(cellNamed(recent.title).hasAttribute("data-gone")).toBe(false);
});

test("on a wide board each main card in Even rows offers Width, a side card does not, and Save sends the width picked", async () => {
  const api = await editing({ ...three, widgets: [widget(1, "recentInteractions"), widget(2, "quiet"), { ...widget(3, "followUpsDue"), home: "right" }] });

  expect(widthGroup(await openGear(words.kinds.followUpsDue.title))).toBeNull();
  await closeGear(words.kinds.followUpsDue.title);
  expect(await pickWidth(quiet.title, "2")).toBe("2");

  fireEvent.click(button(edit.save));

  await waitFor(() => expect(api.dashboard.writes).toHaveLength(1));
  const sent = api.dashboard.writes[0]?.body as Dashboard;
  expect(sent.widgets.map((one) => one.width)).toEqual([1, 2, 1]);
});

test("a width change on one card leaves the body of an untouched card alone", async () => {
  const kind = widgetKinds.find((one) => one.slug === "followUpsDue");
  if (!kind) throw new Error("no followUpsDue kind");
  const body = vi.spyOn(kind, "Body");
  await editing({ ...three, widgets: [widget(1, "recentInteractions"), widget(2, "quiet"), { ...widget(3, "followUpsDue"), home: "right" }] });
  const before = body.mock.calls.length;

  expect(await pickWidth(quiet.title, "2")).toBe("2");

  expect(before).toBeGreaterThan(0);
  expect(body.mock.calls.length).toBe(before);
});

const tiles = (group: string) => screen.getByRole("radiogroup", { name: group });
const tile = (group: string, name: string) => within(tiles(group)).getByRole("radio", { name });
const picked = (group: string) =>
  within(tiles(group))
    .getAllByRole("radio")
    .find((one) => one.getAttribute("aria-checked") === "true")?.textContent;
const { layout, band } = edit;

test("picking Side Columns, Main Columns and Widget Heights changes the board at once, and Save sends them in one PUT", async () => {
  const api = await editing();
  const panel = document.querySelector<HTMLElement>("[data-slot=dashboard-panel]");
  expect(panel?.closest("[data-slot=side-panel-slot]")).not.toBeNull();

  fireEvent.click(tile(layout.sides.label, layout.sides.both));
  fireEvent.click(tile(layout.columns.label, layout.columns[3]));
  fireEvent.click(tile(layout.heights.label, layout.heights.stacks));

  await waitFor(() => expect(document.querySelectorAll("[data-slot=dashboard-stack]")).toHaveLength(3));
  expect([...document.querySelectorAll<HTMLElement>("[data-zone]")].map((zone) => zone.dataset.zone)).toEqual(["left", "main", "main", "main", "right"]);
  expect(screen.getByText(edit.zones.left)).toBeDefined();

  fireEvent.click(tile(layout.columns.label, layout.columns[1]));
  expect(screen.queryByRole("radiogroup", { name: layout.heights.label })).toBeNull();
  fireEvent.click(tile(layout.columns.label, layout.columns[2]));
  fireEvent.click(button(edit.save));

  await waitFor(() => expect(api.dashboard.writes).toHaveLength(1));
  expect(api.dashboard.writes[0]?.body).toMatchObject({ sides: "both", columns: 2, heights: "stacks" });
});

test("tiles move and pick by arrow keys, and Top band shows Look and Buttons only where they apply", async () => {
  const api = await editing();

  const right = tile(layout.sides.label, layout.sides.right);
  right.focus();
  fireEvent.keyDown(right, { key: "ArrowRight" });
  await waitFor(() => expect(picked(layout.sides.label)).toBe(layout.sides.both));
  expect(document.activeElement).toBe(tile(layout.sides.label, layout.sides.both));

  fireEvent.click(tile(band.show.label, band.show.hidden));
  await waitFor(() => expect(screen.queryByRole("radiogroup", { name: band.look.label })).toBeNull());
  fireEvent.click(tile(band.show.label, band.show.buttons));
  fireEvent.click(await waitFor(() => tile(band.buttons.label, band.buttons[3])));
  expect(picked(band.look.label)).toBe(band.look.card);

  fireEvent.keyDown(document.body, { key: "Escape" });
  await waitFor(() => expect(api.dashboard.writes).toHaveLength(1));
  expect(api.dashboard.writes[0]?.body).toMatchObject({ sides: "both", band: { show: "buttons", buttons: 3 } });
  expect(document.activeElement).toBe(button(edit.editDashboard));
});

test("on a narrow page the bar holds Add Widget and opens a sheet with Top band, and no Layout on a one-column board", async () => {
  await editing(three, undefined, 0);

  expect(document.activeElement).toBe(button(edit.addWidget));
  fireEvent.click(button(edit.options));
  const sheet = await screen.findByRole("dialog", { name: edit.options });

  expect(within(sheet).queryByRole("button", { name: edit.addWidget })).toBeNull();
  expect(within(sheet).getByRole("radiogroup", { name: band.show.label })).toBeDefined();
  expect(within(sheet).queryByRole("radiogroup", { name: layout.sides.label })).toBeNull();
  expect(within(sheet).getByRole("button", { name: edit.save })).toBeDefined();
});
