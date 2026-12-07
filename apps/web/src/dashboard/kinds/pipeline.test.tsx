import { applicationType, copy, dayMs, emptyEntityValues, type EntityRecord, interactionType, type Widget, defaultDashboard } from "@nextrole/shared";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { App } from "../../App";
import { stageCountsPath } from "../../applications/stage-counts-api";
import { acme, applied, rejected, resetPage, setupApplications, titles, wishlist } from "../../entities/entity-pages-fixtures";
import { testRecord } from "../../entities/fake-api";
import { listPath, newLabel, newPath } from "../../entities/paths";
import { testId } from "../../option-lists/fake-api";
import { widgetKinds } from "../kinds";
import pipeline from "./pipeline";

const words = copy.dashboard.kinds.pipeline;
const now = new Date(2026, 10, 27, 12);
const ago = (days: number) => new Date(now.getTime() - days * dayMs).toISOString();
const stagesInOrder = ["Applied", "Wishlist", "Saved", "Accepted", "Rejected"];
const applicationsPath = "/api/entities/applications";
const hourMs = dayMs / 24;

const application = (n: number, stage: string, values: EntityRecord["values"] = {}) => testRecord(n, { ...emptyEntityValues(applicationType), organization: acme.id, stage, ...values });
const message = (n: number, application: EntityRecord, direction: "incoming" | "outgoing") =>
  testRecord(n, { ...emptyEntityValues(interactionType), kind: "message", direction, occurredAt: ago(2), contacts: [], applications: [application.id] });

const repliedTo = application(10, applied.id);
const dueToday = application(11, applied.id, { followUp: { at: ago(0.1), timed: true, note: null } });
const waitingOnThem = application(12, applied.id);
const wished = application(13, wishlist.id);
const turnedDown = application(14, rejected.id);
const all = [repliedTo, dueToday, waitingOnThem, wished, turnedDown];
const messages = [message(20, repliedTo, "incoming"), message(21, waitingOnThem, "outgoing"), message(22, turnedDown, "incoming")];

const widget: Widget = { id: testId(1), kind: pipeline.slug, width: 2, home: "main", stack: 0, options: {} };

beforeEach(() => {
  vi.useFakeTimers({ now, toFake: ["Date"] });
});

afterEach(() => {
  vi.useRealTimers();
  resetPage();
});

function open(applications: EntityRecord[], interactions: EntityRecord[] = [], answer?: (url: string) => Response | Promise<Response> | undefined) {
  const fields = setupApplications(applications, { records: { interactions }, dashboard: { ...defaultDashboard, widgets: [widget] } });
  const fetch = vi.fn(async (url: string, init?: RequestInit) => (await answer?.(url)) ?? fields.fetch(url, init));
  vi.stubGlobal("fetch", fetch);
  window.history.replaceState(null, "", "/");
  render(<App />);
  return (path: string) => fetch.mock.calls.filter(([url]) => url === path).length;
}

const region = () => screen.findByRole("region", { name: words.title });
const bodyOf = (box: HTMLElement) => box.querySelector<HTMLElement>("[data-slot=widget-body]") as HTMLElement;
const tiles = async () => {
  const box = bodyOf(await region());
  await waitFor(() => expect(within(box).getAllByRole("link")).toHaveLength(stagesInOrder.length));
  return within(box).getAllByRole("link");
};
const tileText = (tile: HTMLElement) => [...tile.children].map((line) => line.textContent);

test("Pipeline is a known kind from its file alone, placed once, full width, with no settings", () => {
  expect(widgetKinds).toContain(pipeline);
  expect(pipeline.several).toBe(false);
  expect(pipeline.width).toBe(2);
  expect(pipeline.options).toEqual({});
});

test("it shows a tile per Stage in the Stage list's order, empty Stages too, each with its count of Applications", async () => {
  open(all, messages);

  const shown = await tiles();
  expect(shown.map((tile) => tileText(tile)[0])).toEqual(stagesInOrder);
  expect(shown.map((tile) => tileText(tile)[1])).toEqual(["3", "1", "0", "0", "1"]);
  expect(screen.queryByRole("button", { name: copy.dashboard.settings(words.title) })).toBeNull();
});

test("a tile says how many need you, by the Waiting rule, only when some do, and keeps that line empty otherwise so every tile is one height", async () => {
  open(all, messages);

  const shown = await tiles();
  expect(shown.map((tile) => tileText(tile)[2])).toEqual([words.needYou(2), "", "", "", ""]);
  for (const tile of shown) expect(tileText(tile)).toHaveLength(3);
  expect(words.needYou(1)).toBe("1 needs you");
});

test("a Stage name uses the shared tile name: wraps at spaces, cuts a long word, full name one step away", async () => {
  open(all, messages);

  const [appliedTile] = (await tiles()) as HTMLElement[];
  const name = appliedTile?.querySelector("[data-slot=tile-name]");
  expect(name?.textContent).toBe("Applied");
  expect(name?.getAttribute("title")).toBe("Applied");
  expect(name?.className).toContain("line-clamp-2");
  expect(name?.className).not.toContain("wrap-break-word");
});

test("the tiles split into rows one tile apart that fill the Widget, by its width", async () => {
  const root = document.documentElement.style;
  root.setProperty("--spacing-stage-tile", "8rem");
  root.fontSize = "16px";
  const width = vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(600);
  try {
    open(all, messages);

    const shown = await tiles();
    const list = shown[0]?.closest("ul");
    expect(list?.style.getPropertyValue("--tile-columns")).toBe("repeat(6,minmax(0,1fr))");
    expect(shown.map((tile) => tile.closest("li")?.style.getPropertyValue("--tile-span"))).toEqual(["2", "2", "2", "3", "3"]);
  } finally {
    width.mockRestore();
    root.removeProperty("--spacing-stage-tile");
    root.fontSize = "";
  }
});

test("each tile is named by its Stage, its count and how many need you, so color is not the only signal", async () => {
  open(all, messages);

  const names = (await tiles()).map((tile) => tile.getAttribute("aria-label"));
  expect(names).toEqual([words.tile("Applied", 3, 2), words.tile("Wishlist", 1, 0), words.tile("Saved", 0, 0), words.tile("Accepted", 0, 0), words.tile("Rejected", 1, 0)]);
  expect(names[0]).toBe("Applied, 3 applications, 2 need you");
});

test("a tile opens the Applications list filtered to its Stage, with the same count", async () => {
  open(all, messages);

  const [appliedTile] = (await tiles()) as HTMLElement[];
  const filters = [{ field: "stage", type: "options", ids: [applied.id] }];
  expect(appliedTile?.getAttribute("href")).toBe(`/applications?filters=${encodeURIComponent(JSON.stringify(filters))}`);
  fireEvent.click(appliedTile as HTMLElement);

  await screen.findByRole("heading", { level: 1, name: copy.terms.application.title.many });
  await waitFor(() => expect(titles()).toHaveLength(3));
  expect(new URLSearchParams(window.location.search).get("filters")).toBe(JSON.stringify(filters));
});

test("with no Applications it says so in place of tiles, with the button that opens a new Application", async () => {
  open([]);

  const box = await region();
  expect(await within(box).findByText(words.empty.title)).toBeDefined();
  expect(within(box).getByText(words.empty.description)).toBeDefined();
  const add = within(box).getByRole("link", { name: newLabel(applicationType) });
  expect(within(bodyOf(box)).getAllByRole("link")).toEqual([add]);
  expect(
    within(box)
      .getByRole("link", { name: words.open(words.title) })
      .getAttribute("href"),
  ).toBe(listPath(applicationType));
  expect(add.getAttribute("href")).toBe(newPath(applicationType));
  fireEvent.click(add);

  await waitFor(() => expect(window.location.pathname).toBe(newPath(applicationType)));
  expect(await screen.findByRole("heading", { level: 1, name: newLabel(applicationType) })).toBeDefined();
});

test("while loading it shows a row of tile shapes, then a failed load says so with Retry, which reads again", async () => {
  let first = true;
  let answer: (response: Response) => void = () => {};
  const held = new Promise<Response>((resolve) => {
    answer = resolve;
  });
  const reads = open(all, messages, (url) => {
    if (url !== stageCountsPath) return undefined;
    if (first) {
      first = false;
      return held;
    }
    return undefined;
  });
  const box = await region();

  expect(await within(box).findByRole("status", { name: copy.common.loadingLabel })).toBeDefined();
  answer(Response.json({ message: copy.common.unexpectedError }, { status: 500 }));
  const alert = await within(box).findByRole("alert");
  fireEvent.click(within(alert).getByRole("button", { name: copy.common.retry }));
  expect(await tiles()).toHaveLength(stagesInOrder.length);
  expect(reads(stageCountsPath)).toBe(2);
});

test("it reads the counts per Stage, not every Application", async () => {
  const reads = open(all, messages);

  await tiles();
  expect(reads(stageCountsPath)).toBe(1);
  expect(reads(applicationsPath)).toBe(0);
});

test("a Follow-Up coming due adds to its tile with no reload", async () => {
  vi.useRealTimers();
  vi.useFakeTimers({ now, toFake: ["Date", "setTimeout", "clearTimeout"], shouldAdvanceTime: true });
  const later = application(15, applied.id, { followUp: { at: new Date(now.getTime() + 0.5 * hourMs).toISOString(), timed: true, note: null } });
  open([later]);
  const [appliedTile] = (await tiles()) as HTMLElement[];
  expect(tileText(appliedTile as HTMLElement)[2]).toBe("");

  await act(() => vi.advanceTimersByTimeAsync(0.5 * hourMs + 2000));

  await waitFor(() => expect(tileText(screen.getAllByRole("link", { name: /^Applied/ })[0] as HTMLElement)[2]).toBe(words.needYou(1)));
});
