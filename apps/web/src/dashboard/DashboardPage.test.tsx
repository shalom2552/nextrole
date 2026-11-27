import { copy, dashboardPresets, presetOf, type StoredDashboard, type Widget } from "@nextrole/shared";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { App } from "../App";
import { fakeEntitiesApi } from "../entities/fake-api";
import { answerEmpty } from "../notifications/fake-api";
import { testId } from "../option-lists/fake-api";
import { columnsAt, spanAt } from "./DashboardGrid";
import { dashboardPath } from "./api";

const words = copy.dashboard;
const needsYou = words.kinds.needsYou;

const widget = (n: number, kind: string, span: Widget["span"], options: Record<string, unknown> = {}): Widget => ({ id: testId(n), kind, span, options });

afterEach(() => {
  vi.unstubAllGlobals();
  window.history.replaceState(null, "", "/");
});

function serve(dashboard: StoredDashboard | null, answer?: (url: string) => Response | Promise<Response> | undefined) {
  const api = fakeEntitiesApi({ records: {}, fallback: answerEmpty, dashboard });
  const fetch = vi.fn(async (url: string, init?: RequestInit) => (await answer?.(url)) ?? api.fetch(url, init));
  vi.stubGlobal("fetch", fetch);
  return () => fetch.mock.calls.filter(([url]) => url === dashboardPath).length;
}

async function openDashboard() {
  render(<App />);
  await screen.findByRole("heading", { level: 1, name: copy.app.nav.dashboard });
}

const grid = () => document.querySelector<HTMLElement>("[data-slot=dashboard-grid]");
const cells = () => [...document.querySelectorAll<HTMLElement>("[data-slot=dashboard-widget]")];
const spans = () => cells().map((cell) => [cell.style.getPropertyValue("--widget-two"), cell.style.getPropertyValue("--widget-three")]);

test("it shows a loading block, then the saved Widgets", async () => {
  let answer: (response: Response) => void = () => {};
  const held = new Promise<Response>((resolve) => {
    answer = resolve;
  });
  serve({ preset: "threeEven", widgets: [widget(1, "needsYou", 1)] }, (url) => (url === dashboardPath ? held : undefined));
  await openDashboard();

  expect(screen.getByRole("status", { name: copy.common.loadingLabel })).toBeDefined();
  answer(Response.json({ preset: "threeEven", widgets: [widget(1, "needsYou", 1)], custom: true }));
  expect(await screen.findByRole("region", { name: needsYou.title })).toBeDefined();
  expect(screen.queryByRole("status", { name: copy.common.loadingLabel })).toBeNull();
});

test("a failed load says so with Retry, which reads again", async () => {
  let failing = true;
  const reads = serve({ preset: "threeEven", widgets: [widget(1, "needsYou", 1)] }, (url) =>
    url === dashboardPath && failing ? Response.json({ message: copy.common.unexpectedError }, { status: 500 }) : undefined,
  );
  await openDashboard();

  const alert = await screen.findByRole("alert");
  expect(within(alert).getByText(words.loadError)).toBeDefined();
  failing = false;
  fireEvent.click(within(alert).getByRole("button", { name: copy.common.retry }));
  expect(await screen.findByRole("region", { name: needsYou.title })).toBeDefined();
  expect(reads()).toBe(2);
});

test("with nothing saved it shows the default layout", async () => {
  serve(null);
  await openDashboard();

  const { kinds } = words;
  const titles = [kinds.followUpsDue.title, kinds.waitingOnMe.title, kinds.quiet.title, kinds.pipeline.title, kinds.recentInteractions.title];
  await screen.findByRole("region", { name: kinds.recentInteractions.title });
  expect(cells().map((cell) => within(cell).getByRole("heading").textContent)).toEqual(titles);
  expect(spans()).toEqual([
    ["1", "1"],
    ["1", "1"],
    ["2", "1"],
    ["2", "3"],
    ["2", "3"],
  ]);
  expect(screen.queryByRole("region", { name: needsYou.title })).toBeNull();
});

test("Needs You reads the Notifications the bell already read, with no read of its own", async () => {
  const fetch = vi.fn(async (url: string, init?: RequestInit) => {
    if (url === dashboardPath) await new Promise((resolve) => setTimeout(resolve, 50));
    return api.fetch(url, init);
  });
  const api = fakeEntitiesApi({ records: {}, fallback: answerEmpty, dashboard: { preset: "threeEven", widgets: [widget(1, "needsYou", 1), widget(2, "needsYou", 1)] } });
  vi.stubGlobal("fetch", fetch);
  await openDashboard();
  await screen.findAllByRole("region", { name: needsYou.title });

  expect(fetch.mock.calls.filter(([url]) => url.startsWith("/api/notifications?"))).toHaveLength(1);
});

test("a Dashboard with no Widgets says how they get there", async () => {
  serve({ preset: "threeEven", widgets: [] });
  await openDashboard();

  expect(await screen.findByText(words.empty.title)).toBeDefined();
  expect(screen.getByText(words.empty.description)).toBeDefined();
  expect(grid()).toBeNull();
});

test("Widgets of a kind this app does not know are left out, and the rest keep their order", async () => {
  serve({
    preset: "threeEven",
    widgets: [widget(1, "needsYou", 1, { kinds: "reply" }), widget(2, "goneKind", 1), widget(3, "needsYou", 1, { kinds: "quiet" })],
  });
  await openDashboard();

  await screen.findByRole("region", { name: needsYou.types.reply });
  expect(cells().map((cell) => within(cell).getByRole("heading").textContent)).toEqual([needsYou.types.reply, needsYou.types.quiet]);
});

test("only unknown kinds leave the Dashboard empty", async () => {
  serve({ preset: "threeEven", widgets: [widget(1, "goneKind", 1)] });
  await openDashboard();

  expect(await screen.findByText(words.empty.title)).toBeDefined();
});

test("the grid takes the preset's columns, and each Widget its width clamped to the columns shown, a row's last widened to fill it", async () => {
  serve({ preset: "wideCenter", widgets: [widget(1, "needsYou", 1), widget(2, "needsYou", 2), widget(3, "needsYou", 3)] });
  await openDashboard();
  await screen.findAllByRole("region", { name: needsYou.title });

  expect(grid()?.style.getPropertyValue("--dashboard-three")).toBe("minmax(0,1fr) minmax(0,2fr) minmax(0,1fr)");
  expect(grid()?.style.getPropertyValue("--dashboard-two")).toBe("minmax(0,1fr) minmax(0,1fr)");
  expect(spans()).toEqual([
    ["2", "1"],
    ["2", "2"],
    ["2", "3"],
  ]);
});

test("a two-column preset keeps its shares at two columns and caps a full-width Widget at two", async () => {
  serve({ preset: "wideLeft", widgets: [widget(1, "needsYou", 3)] });
  await openDashboard();
  await screen.findByRole("region", { name: needsYou.title });

  expect(grid()?.style.getPropertyValue("--dashboard-three")).toBe("minmax(0,2fr) minmax(0,1fr)");
  expect(grid()?.style.getPropertyValue("--dashboard-two")).toBe("minmax(0,2fr) minmax(0,1fr)");
  expect(spans()).toEqual([["2", "2"]]);
});

const expected = {
  threeEven: { columns: [[1], [1, 1], [1, 1, 1]], spans: [[1, 1, 1], [1, 2, 2], [1, 2, 3]] },
  wideCenter: { columns: [[1], [1, 1], [1, 2, 1]], spans: [[1, 1, 1], [1, 2, 2], [1, 2, 3]] },
  wideLeft: { columns: [[1], [2, 1], [2, 1]], spans: [[1, 1, 1], [1, 2, 2], [1, 2, 2]] },
  wideRight: { columns: [[1], [1, 2], [1, 2]], spans: [[1, 1, 1], [1, 2, 2], [1, 2, 2]] },
  twoEven: { columns: [[1], [1, 1], [1, 1]], spans: [[1, 1, 1], [1, 2, 2], [1, 2, 2]] },
};

test.each(dashboardPresets.map((preset) => preset.key))("%s: columns and widths at one, two and three columns shown", (key) => {
  const preset = presetOf(key);
  const shown = [1, 2, 3] as const;

  expect(shown.map((count) => columnsAt(preset, count))).toEqual(expected[key].columns);
  expect(shown.map((count) => ([1, 2, 3] as const).map((span) => spanAt(span, preset, count)))).toEqual(expected[key].spans);
});
