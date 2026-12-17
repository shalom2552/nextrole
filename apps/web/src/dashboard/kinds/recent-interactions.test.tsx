import { contactType, copy, dayMs, emptyEntityValues, type EntityRecord, interactionType, type Option, type Widget, defaultDashboard } from "@nextrole/shared";
import { QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from "@tanstack/react-router";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import { createQueryClient } from "../../api/query-client";
import { applicationLists } from "../../entities/entity-pages-fixtures";
import { fakeEntitiesApi, testRecord } from "../../entities/fake-api";
import { listPath, newLabel, newPath } from "../../entities/paths";
import { recentInteractionsPath, useLogInteraction } from "../../interactions/api";
import { answerEmpty } from "../../notifications/fake-api";
import { testId, testPalette } from "../../option-lists/fake-api";
import { UndoProvider } from "../../undo/undo";
import { drawWidgetsWide, soleCard } from "../fake-api";
import { widgetKinds } from "../kinds";
import { WidgetFrame } from "../WidgetFrame";
import recentInteractions from "./recent-interactions";

const words = copy.dashboard.kinds.recentInteractions;
let narrowAgain = () => {};
const made = copy.records.interactions.name;
const now = new Date(2026, 10, 27, 12);
const ago = (days: number) => new Date(now.getTime() - days * dayMs).toISOString();
const notes = (line: string) => ({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: line }] }] });
const linkedin: Option = { id: testId(60), name: "LinkedIn", position: 0, color: testPalette[0]?.id as string, extras: {} };

const lena = testRecord(1, { ...emptyEntityValues(contactType), name: "Lena Hartmann" });
const amit = testRecord(2, { ...emptyEntityValues(contactType), name: "Amit Levi" });
const interaction = (n: number, occurredAt: string, values: EntityRecord["values"] = {}) =>
  testRecord(n, { ...emptyEntityValues(interactionType), kind: "message", direction: "outgoing", occurredAt, contacts: [lena.id], ...values });

const desktopWidth = window.innerWidth;
let api: ReturnType<typeof fakeEntitiesApi>;

beforeEach(() => {
  narrowAgain = drawWidgetsWide();
  vi.useFakeTimers({ now, toFake: ["Date"] });
});

afterEach(() => {
  narrowAgain();
  vi.restoreAllMocks();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  window.innerWidth = desktopWidth;
});

const widget = (n: number, options: Record<string, unknown> = {}): Widget => ({ id: testId(n), kind: recentInteractions.slug, width: 1, home: "main", stack: 0, options });

function LogMessage() {
  const log = useLogInteraction();
  return (
    <button type="button" onClick={() => log.mutate({ values: { kind: "call", direction: "incoming", contacts: [amit.id], occurredAt: new Date().toISOString() } })}>
      {copy.records.interactions.logShown.call}
    </button>
  );
}

function renderWidgets(interactions: EntityRecord[], widgets: Widget[], { answer, withLog = false }: { answer?: () => Response | Promise<Response> | undefined; withLog?: boolean } = {}) {
  const lists = applicationLists({ mediums: [structuredClone(linkedin)] });
  api = fakeEntitiesApi({
    records: { contacts: [lena, amit], organizations: [], applications: [], interactions: structuredClone(interactions) },
    fallback: async (url, init) => (url.startsWith("/api/option-lists") || url === "/api/settings" ? lists.fetch(url, init) : answerEmpty(url)),
    lists: lists.lists,
    dashboard: { ...defaultDashboard, widgets },
  });
  const fetch = vi.fn(async (url: string, init?: RequestInit) => (url === recentInteractionsPath ? answer?.() : undefined) ?? api.fetch(url, init));
  vi.stubGlobal("fetch", fetch);
  const component = () => (
    <>
      {withLog && <LogMessage />}
      {widgets.map((one) => (
        <WidgetFrame menu={soleCard} key={one.id} shown={{ widget: one, kind: recentInteractions, title: recentInteractions.words.title }} />
      ))}
    </>
  );
  const router = createRouter({ routeTree: createRootRoute({ component }), history: createMemoryHistory() });
  render(
    <QueryClientProvider client={createQueryClient()}>
      <UndoProvider>
        <TooltipProvider>
          <RouterProvider router={router} />
        </TooltipProvider>
      </UndoProvider>
    </QueryClientProvider>,
  );
  return () => fetch.mock.calls.filter(([url]) => url === recentInteractionsPath).length;
}

const region = () => screen.findByRole("region", { name: words.title });
const bodyOf = (box: HTMLElement) => box.querySelector<HTMLElement>("[data-slot=widget-body]") as HTMLElement;
const rows = (box: HTMLElement) => within(bodyOf(box)).queryAllByRole("link");
const rowTitles = (box: HTMLElement) => rows(box).map((link) => link.querySelector("[data-slot=linked-row-title]")?.textContent);

test("Recent Interactions is a known kind from its file alone, placed once, one column wide", () => {
  expect(widgetKinds).toContain(recentInteractions);
  expect(recentInteractions.several).toBe(false);
  expect(recentInteractions.width).toBe(1);
});

test("it lists the Interactions that happened, newest first, named with every record, and leaves out planned ones", async () => {
  renderWidgets(
    [
      interaction(10, ago(3), { kind: "call" }),
      interaction(11, ago(1), { direction: "incoming", contacts: [lena.id, amit.id] }),
      interaction(12, ago(-2), { kind: "meeting" }),
      interaction(13, ago(2), { kind: "meeting", contacts: [amit.id] }),
    ],
    [widget(1)],
  );
  const box = await region();

  await waitFor(() => expect(rows(box)).toHaveLength(3));
  expect(rowTitles(box)).toEqual([made("message", "incoming", ["Lena Hartmann", "Amit Levi"]), made("meeting", "outgoing", ["Amit Levi"]), made("call", "outgoing", ["Lena Hartmann"])]);
});

test("each row opens its Interaction, with the notes' first line and the Medium under the name and the day at the end, worded as the bell words it", async () => {
  const logged = interaction(10, ago(1), { medium: linkedin.id, notes: notes("Asked about the team") });
  renderWidgets([logged], [widget(1)]);
  const box = await region();

  const row = await within(box).findByRole("link", { name: /Lena Hartmann/ });
  expect(row.getAttribute("href")).toBe(`/interactions/${logged.id}`);
  expect(within(row).getByText("Asked about the team")).toBeDefined();
  expect(await within(row).findByText(linkedin.name)).toBeDefined();
  expect(within(row).getByText(copy.common.when.yesterday)).toBeDefined();
});

test("on a phone the date takes the notes' place under the name", async () => {
  window.innerWidth = 360;
  renderWidgets([interaction(10, ago(1), { medium: linkedin.id, notes: notes("Asked about the team") })], [widget(1)]);
  const box = await region();

  const row = await within(box).findByRole("link", { name: /Lena Hartmann/ });
  const second = row.querySelector("[data-slot=linked-row-title]")?.nextElementSibling;
  expect(second?.textContent).toContain(copy.common.when.yesterday);
  expect(row.textContent).not.toContain("Asked about the team");
});

test("it lists up to the Show limit, with no count line", async () => {
  const many = Array.from({ length: 22 }, (_, i) => interaction(10 + i, ago(i + 1)));
  renderWidgets(many, [widget(1), widget(2, { show: 10 }), widget(3, { show: 20 })]);
  const [five, ten, twenty] = (await screen.findAllByRole("region", { name: words.title })) as HTMLElement[];

  await waitFor(() => expect(rows(five as HTMLElement)).toHaveLength(5));
  expect(rows(five as HTMLElement)[0]?.getAttribute("href")).toBe(`/interactions/${many[0]?.id}`);
  expect(rows(ten as HTMLElement)).toHaveLength(10);
  expect(rows(twenty as HTMLElement)).toHaveLength(20);
  for (const box of [five, ten, twenty]) expect(box?.querySelector("p")).toBeNull();
});

test("the gear offers Show 5, 10 and 20 Interactions and saves the pick", async () => {
  renderWidgets([], [widget(1)]);

  fireEvent.click(await screen.findByRole("button", { name: copy.dashboard.settings(words.title) }));
  const menu = await screen.findByRole("dialog", { name: copy.dashboard.settings(words.title) });
  const show = within(within(menu).getByRole("group", { name: copy.dashboard.show })).getAllByRole("option");
  expect(show.map((option) => option.textContent)).toEqual([5, 10, 20].map(words.shown));
  fireEvent.click(show[2] as HTMLElement);

  await waitFor(() => expect(api.dashboard.writes).toEqual([{ method: "PATCH", body: { options: { id: testId(1), options: { show: 20 } } } }]));
});

test("with nothing logged, or only planned ones, it says how Interactions get here, with the button that opens a new Interaction", async () => {
  renderWidgets([interaction(10, ago(-1))], [widget(1)]);
  const box = await region();

  expect(await within(box).findByText(words.empty.title)).toBeDefined();
  expect(within(box).getByText(words.empty.description)).toBeDefined();
  const add = within(box).getByRole("link", { name: newLabel(interactionType) });
  expect(within(bodyOf(box)).getAllByRole("link")).toEqual([add]);
  expect(
    within(box)
      .getByRole("link", { name: words.open(words.title) })
      .getAttribute("href"),
  ).toBe(listPath(interactionType));
  expect(add.getAttribute("href")).toBe(newPath(interactionType));
});

test("a row with no notes and no Medium keeps the row's height and has no empty second line", async () => {
  renderWidgets([interaction(10, ago(1)), interaction(11, ago(2), { medium: linkedin.id })], [widget(1)]);
  const box = await region();

  await waitFor(() => expect(rows(box)).toHaveLength(2));
  await within(box).findByText(linkedin.name);
  const [bare, withMedium] = rows(box).map((link) => link.closest("li") as HTMLElement);
  expect(bare?.querySelector("[data-slot=linked-row-title]")?.nextElementSibling).toBeNull();
  expect(withMedium?.querySelector("[data-slot=linked-row-title]")?.nextElementSibling?.textContent).toBe(linkedin.name);
  expect(bare?.className).toContain("min-h-linked-row-min");
  expect(withMedium?.className).toContain("min-h-linked-row-min");
});

test("it shows loading rows, then a failed load with Retry that reads again", async () => {
  let fail: (answer: Response) => void = () => {};
  const failed = new Promise<Response>((resolve) => {
    fail = resolve;
  });
  let first = true;
  renderWidgets([interaction(10, ago(1))], [widget(1)], {
    answer: () => {
      if (!first) return undefined;
      first = false;
      return failed;
    },
  });
  const box = await region();

  expect(within(box).getByRole("status", { name: copy.common.loadingLabel })).toBeDefined();
  fail(Response.json({ message: copy.common.unexpectedError }, { status: 500 }));
  const alert = await within(box).findByRole("alert");
  expect(within(alert).getByText(copy.common.shortReason.wentWrong)).toBeDefined();
  fireEvent.click(within(alert).getByRole("button", { name: copy.common.retry }));
  expect(await within(box).findByRole("link", { name: /Lena Hartmann/ })).toBeDefined();
});

test("an Interaction logged on a record shows at the top at once", async () => {
  const reads = renderWidgets([interaction(10, ago(1))], [widget(1)], { withLog: true });
  const box = await region();
  await waitFor(() => expect(rows(box)).toHaveLength(1));

  fireEvent.click(screen.getByRole("button", { name: copy.records.interactions.logShown.call }));

  await waitFor(() => expect(rowTitles(box)[0]).toBe(made("call", "incoming", ["Amit Levi"])));
  expect(rows(box)).toHaveLength(2);
  expect(reads()).toBe(2);
});

test("a planned Interaction shows once its time comes, with no reload", async () => {
  vi.useRealTimers();
  vi.useFakeTimers({ now, toFake: ["Date", "setTimeout", "clearTimeout"], shouldAdvanceTime: true });
  const halfHour = 1_800_000;
  const reads = renderWidgets([interaction(10, new Date(now.getTime() + halfHour).toISOString())], [widget(1)]);
  const box = await region();
  expect(await within(box).findByText(words.empty.title)).toBeDefined();

  await act(() => vi.advanceTimersByTimeAsync(halfHour));

  expect(await within(box).findByRole("link", { name: /Lena Hartmann/ })).toBeDefined();
  expect(reads()).toBe(2);
});
