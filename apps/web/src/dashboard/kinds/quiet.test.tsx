import { applicationType, contactType, copy, dayMs, emptyEntityValues, type EntityRecord, interactionType, organizationType, type Widget, defaultDashboard } from "@nextrole/shared";
import { QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from "@tanstack/react-router";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import { createQueryClient } from "../../api/query-client";
import { fakeEntitiesApi, testRecord } from "../../entities/fake-api";
import { waitingPath } from "../../interactions/api";
import { answerEmpty } from "../../notifications/fake-api";
import { testId } from "../../option-lists/fake-api";
import { useUpdateSettings } from "../../settings/api";
import { UndoProvider } from "../../undo/undo";
import { drawWidgetsWide, soleCard } from "../fake-api";
import { widgetKinds } from "../kinds";
import { WidgetFrame } from "../WidgetFrame";
import quiet from "./quiet";

const words = copy.dashboard.kinds.quiet;
let narrowAgain = () => {};
const now = new Date(2026, 10, 27, 12);
const daysAgo = (days: number) => new Date(now.getTime() - days * dayMs).toISOString();

const applied = { id: testId(80), name: "Applied", position: 0, color: "gray", extras: { category: "active" } };
const contact = (n: number, name: string) => testRecord(n, { ...emptyEntityValues(contactType), name });
const acme = testRecord(90, { ...emptyEntityValues(organizationType), name: "Acme" });
const globex = testRecord(91, { ...emptyEntityValues(organizationType), name: "Globex" });
const application = (n: number, organization: EntityRecord) => testRecord(n, { ...emptyEntityValues(applicationType), organization: organization.id, stage: applied.id });
const message = (n: number, occurredAt: string, links: { contacts?: string[]; applications?: string[] }, direction = "outgoing") =>
  testRecord(n, { ...emptyEntityValues(interactionType), kind: "message", direction, occurredAt, contacts: [], applications: [], ...links });

const maya = contact(1, "Maya Collins");
const noa = contact(3, "Noa Cohen");
const backend = application(10, acme);
const frontend = application(11, globex);
const named = (n: number, name: string) => {
  const organization = testRecord(n + 100, { ...emptyEntityValues(organizationType), name });
  return { organization, application: application(n, organization) };
};

beforeEach(() => {
  narrowAgain = drawWidgetsWide();
  vi.useFakeTimers({ now, toFake: ["Date"] });
});

const desktopWidth = window.innerWidth;

afterEach(() => {
  narrowAgain();
  vi.restoreAllMocks();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  window.innerWidth = desktopWidth;
});

const widget = (n: number, options: Record<string, unknown> = {}): Widget => ({ id: testId(n), kind: quiet.slug, width: 1, home: "main", stack: 0, options });

function QuietAfter({ days }: { days: number }) {
  const update = useUpdateSettings();
  return (
    <button type="button" onClick={() => update.mutate({ quietDays: days })}>
      {copy.app.settings.quietDays.label}
    </button>
  );
}

let api: ReturnType<typeof fakeEntitiesApi>;

function renderWidgets(records: Record<string, EntityRecord[]>, widgets: Widget[], stageMoves: Record<string, string> = {}) {
  api = fakeEntitiesApi({
    records: { contacts: [], organizations: [acme, globex], applications: [], interactions: [], ...records },
    fallback: answerEmpty,
    lists: { stages: [applied] },
    stageHistory: Object.fromEntries(Object.entries(stageMoves).map(([id, enteredAt]) => [id, [{ id: `${id}-applied`, stageId: applied.id, enteredAt }]])),
    dashboard: { ...defaultDashboard, widgets },
  });
  const fetch = vi.fn(async (url: string, init?: RequestInit) => {
    if (url !== "/api/settings" || init?.method !== "PATCH") return api.fetch(url, init);
    api.settings = { ...api.settings, ...JSON.parse(String(init.body)) };
    return Response.json({ data: api.settings, change: { id: testId(99), label: copy.app.settings.quietDays.label } });
  });
  vi.stubGlobal("fetch", fetch);
  const component = () => (
    <>
      <QuietAfter days={10} />
      {widgets.map((one) => (
        <WidgetFrame menu={soleCard} key={one.id} shown={{ widget: one, kind: quiet, title: quiet.words.title }} />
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
  return () => fetch.mock.calls.filter(([url]) => url === waitingPath).length;
}

const region = () => screen.findByRole("region", { name: words.title });
const rowTitles = (box: HTMLElement) =>
  within(box)
    .queryAllByText((_, element) => element?.getAttribute("data-slot") === "linked-row-title")
    .map((title) => title.textContent);

test("Quiet Applications is a known kind from its file alone, placed once", () => {
  expect(widgetKinds).toContain(quiet);
  expect(quiet.several).toBe(false);
  expect(quiet.width).toBe(1);
});

test("it lists the Applications past Quiet After, longest quiet first, each with the days since the last touch and the last message", async () => {
  const initech = named(12, "Initech");
  renderWidgets(
    {
      organizations: [acme, globex, initech.organization],
      applications: [backend, frontend, initech.application],
      interactions: [
        message(20, daysAgo(9), { applications: [backend.id] }),
        message(21, daysAgo(14), { applications: [frontend.id] }),
        message(22, daysAgo(3), { applications: [initech.application.id] }),
      ],
    },
    [widget(1)],
  );
  const box = await region();

  await waitFor(() => expect(rowTitles(box)).toEqual(["Globex", "Acme"]));
  const [first, second] = within(within(box).getByRole("list")).getAllByRole("link") as [HTMLElement, HTMLElement];
  expect(first.getAttribute("href")).toBe(`/applications/${frontend.id}`);
  expect(within(first).getByText(words.since(14))).toBeDefined();
  expect(first.querySelectorAll("[title]")).toHaveLength(2);
  expect(within(second).getByText(words.since(9))).toBeDefined();
  expect(box.textContent).not.toContain("Initech");
});

test("a Contact and their Application quiet on one message are one row that opens the Application", async () => {
  renderWidgets({ contacts: [maya], applications: [backend], interactions: [message(20, daysAgo(12), { contacts: [maya.id], applications: [backend.id] })] }, [widget(1)]);
  const box = await region();

  await waitFor(() => expect(within(box).getAllByRole("listitem")).toHaveLength(1));
  const row = within(within(box).getByRole("list")).getByRole("link");
  expect(row.getAttribute("href")).toBe(`/applications/${backend.id}`);
  expect(rowTitles(box)[0]).toContain("Acme");
  expect(within(row).getByText(copy.records.interactions.name("message", "outgoing", ["Maya Collins"]))).toBeDefined();
  expect(within(row).getByText(words.since(12))).toBeDefined();
});

test("an Application quiet since a Stage move counts days from the move and has no message line", async () => {
  renderWidgets({ applications: [frontend] }, [widget(1)], { [frontend.id]: daysAgo(8) });
  const box = await region();

  const row = within(await within(box).findByRole("list")).getByRole("link");
  expect(row.getAttribute("href")).toBe(`/applications/${frontend.id}`);
  expect(within(row).getByText(words.since(8))).toBeDefined();
  expect(row.querySelectorAll("[title]")).toHaveLength(1);
});

test("on a phone the days since go on the second line, alone when there is no message", async () => {
  window.innerWidth = 360;
  renderWidgets({ applications: [frontend] }, [widget(1)], { [frontend.id]: daysAgo(8) });
  const box = await region();

  const row = within(await within(box).findByRole("list")).getByRole("link");
  expect(row.querySelector("[data-slot=linked-row-title]")?.nextElementSibling?.textContent).toBe(words.since(8));
  expect(row.children).toHaveLength(1);
});

test("a Quiet After change reads the list again", async () => {
  const reads = renderWidgets({ applications: [backend], interactions: [message(20, daysAgo(9), { applications: [backend.id] })] }, [widget(1)]);
  const box = await region();
  expect(await within(box).findByText("Acme")).toBeDefined();

  fireEvent.click(screen.getByRole("button", { name: copy.app.settings.quietDays.label }));

  expect(await within(box).findByText(words.empty.title)).toBeDefined();
  expect(reads()).toBe(2);
});

test("it lists up to the Show limit and says how many there are", async () => {
  const made = Array.from({ length: 12 }, (_, i) => named(i + 30, `Company ${i + 1}`));
  const interactions = made.map((one, i) => message(i + 60, daysAgo(i + 8), { applications: [one.application.id] }));
  renderWidgets(
    { organizations: made.map((one) => one.organization), applications: made.map((one) => one.application), interactions },
    [widget(1), widget(2, { show: 10 }), widget(3, { show: 20 })],
    Object.fromEntries(made.map((one) => [one.application.id, daysAgo(60)])),
  );
  const [five, ten, twenty] = (await screen.findAllByRole("region", { name: words.title })) as [HTMLElement, HTMLElement, HTMLElement];

  await waitFor(() => expect(within(five).getAllByRole("listitem")).toHaveLength(5));
  expect(rowTitles(five)[0]).toBe("Company 12");
  expect(within(five).getByText(copy.dashboard.more(5, 12))).toBeDefined();
  expect(within(ten).getAllByRole("listitem")).toHaveLength(10);
  expect(within(ten).getByText(copy.dashboard.more(10, 12))).toBeDefined();
  expect(within(twenty).getAllByRole("listitem")).toHaveLength(12);
  expect(twenty.textContent).not.toContain(copy.dashboard.more(12, 12));
});

test("with no Application quiet it says how they get here, and a Contact never shows however long since its last message", async () => {
  renderWidgets({ contacts: [noa], interactions: [message(22, daysAgo(30), { contacts: [noa.id] })] }, [widget(1)]);
  const box = await region();

  expect(await within(box).findByText(words.empty.title)).toBeDefined();
  expect(within(box).getByText(words.empty.description)).toBeDefined();
});

test("Log Nudge logs one sent message to the row's Application and the row leaves", async () => {
  renderWidgets({ applications: [backend, frontend], interactions: [message(20, daysAgo(20), { applications: [backend.id] }), message(21, daysAgo(30), { applications: [frontend.id] })] }, [
    widget(1),
  ]);
  const box = await screen.findByRole("region", { name: words.title });
  await within(box).findByText("Acme");

  fireEvent.click(within(box).getByRole("button", { name: words.log.label("Acme") }));

  await waitFor(() => expect(within(box).queryByText("Acme")).toBeNull());
  expect(within(box).getByText("Globex")).toBeDefined();
  expect(api.writes.filter((write) => write.method === "POST")).toEqual([
    { method: "POST", url: `/api/entities/${interactionType.slug}`, body: { kind: "message", direction: "outgoing", applications: [backend.id] } },
  ]);
});
