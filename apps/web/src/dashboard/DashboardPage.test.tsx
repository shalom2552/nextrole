import { copy, type Dashboard, defaultDashboard, type Widget } from "@nextrole/shared";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { App } from "../App";
import { fakeEntitiesApi } from "../entities/fake-api";
import { answerEmpty } from "../notifications/fake-api";
import { testId } from "../option-lists/fake-api";
import { dashboardPath } from "./api";

const words = copy.dashboard;
const { waitingOnMe, quiet } = words.kinds;

const widget = (n: number, kind: string, options: Record<string, unknown> = {}): Widget => ({ id: testId(n), kind, options, width: 1, home: "main", stack: 0 });
const holding = (widgets: Widget[]): Dashboard => ({ ...defaultDashboard, widgets });

afterEach(() => {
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
  const reads = serve(holding([widget(1, "quiet")]), (url) =>
    url === dashboardPath && failing ? Response.json({ message: copy.common.unexpectedError }, { status: 500 }) : undefined,
  );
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
  const titles = [kinds.reminders.title, kinds.followUpsDue.title, kinds.quiet.title, kinds.pipeline.title, kinds.waitingOnMe.title, kinds.recentInteractions.title];
  await screen.findByRole("region", { name: kinds.recentInteractions.title });
  expect(cells().map((cell) => within(cell).getByRole("heading").textContent)).toEqual(titles);
});

test("a Dashboard with no Widgets says how they get there", async () => {
  serve(holding([]));
  await openDashboard();

  expect(await screen.findByText(words.empty.title)).toBeDefined();
  expect(screen.getByText(words.empty.description)).toBeDefined();
  expect(column()).toBeNull();
});

test("Widgets of a kind this app does not know, or no longer has, are left out, and the rest keep their order", async () => {
  serve(holding([widget(1, "waitingOnMe"), widget(2, "goneKind"), widget(3, "needsYou", { show: 10, kinds: "planned" }), widget(4, "quiet")]));
  await openDashboard();

  await screen.findByRole("region", { name: quiet.title });
  expect(cells().map((cell) => within(cell).getByRole("heading").textContent)).toEqual([waitingOnMe.title, quiet.title]);
});

test("only unknown kinds leave the Dashboard empty", async () => {
  serve(holding([widget(1, "goneKind")]));
  await openDashboard();

  expect(await screen.findByText(words.empty.title)).toBeDefined();
});

test("a both-sides layout draws left, main and right zones, and a narrow board draws one column in phone order", async () => {
  const placed = (n: number, kind: string, home: Widget["home"]) => ({ ...widget(n, kind), home });
  const both = { ...holding([placed(1, "quiet", "right"), placed(2, "waitingOnMe", "main"), placed(3, "reminders", "left"), placed(4, "followUpsDue", "main")]), sides: "both" as const };
  const { kinds } = words;
  const root = document.documentElement.style;
  root.setProperty("--spacing-widget-column", "16rem");
  root.setProperty("--spacing-dashboard-side", "16rem");
  const width = vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(1200);
  serve(both);
  const { unmount } = render(<App />);
  await screen.findByRole("region", { name: kinds.followUpsDue.title });
  const zones = [...document.querySelectorAll<HTMLElement>("[data-slot=dashboard-zone]")];
  expect(zones.map((zone) => [zone.dataset.zone, within(zone).getAllByRole("heading").map((heading) => heading.textContent)])).toEqual([
    ["left", [kinds.reminders.title]],
    ["main", [kinds.waitingOnMe.title, kinds.followUpsDue.title]],
    ["right", [quiet.title]],
  ]);
  expect(column()).toBeNull();
  unmount();

  width.mockReturnValue(600);
  serve(both);
  await openDashboard();
  await screen.findByRole("region", { name: kinds.followUpsDue.title });
  expect(document.querySelector("[data-slot=dashboard-zone]")).toBeNull();
  expect(cells().map((cell) => within(cell).getByRole("heading").textContent)).toEqual([kinds.reminders.title, waitingOnMe.title, kinds.followUpsDue.title, quiet.title]);
  root.removeProperty("--spacing-widget-column");
  root.removeProperty("--spacing-dashboard-side");
});
