import { applicationType, contactType, copy, dayMs, emptyEntityValues, type EntityRecord, followUpsPath, interactionType, localInstant, organizationType, type Widget, defaultDashboard } from "@nextrole/shared";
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
import { UndoProvider } from "../../undo/undo";
import { drawWidgetsWide } from "../fake-api";
import { widgetKinds } from "../kinds";
import { WidgetFrame } from "../WidgetFrame";
import waitingOnMe from "./waiting-on-me";

const words = copy.dashboard.kinds.waitingOnMe;
let narrowAgain = () => {};
const now = new Date(2026, 10, 27, 12);
const daysAgo = (days: number) => new Date(now.getTime() - days * dayMs).toISOString();

const contact = (n: number, name: string) => testRecord(n, { ...emptyEntityValues(contactType), name });
const acme = testRecord(90, { ...emptyEntityValues(organizationType), name: "Acme" });
const application = (n: number) => testRecord(n, { ...emptyEntityValues(applicationType), organization: acme.id });
const message = (n: number, occurredAt: string, links: { contacts?: string[]; applications?: string[] }, direction = "incoming") =>
  testRecord(n, { ...emptyEntityValues(interactionType), kind: "message", direction, occurredAt, contacts: [], applications: [], ...links });

const maya = contact(1, "Maya Collins");
const daniel = contact(2, "Daniel Ross");
const noa = contact(3, "Noa Cohen");
const backend = application(10);

beforeEach(() => {
  vi.useFakeTimers({ now, toFake: ["Date"] });
  narrowAgain = drawWidgetsWide();
});

const desktopWidth = window.innerWidth;

afterEach(() => {
  narrowAgain();
  vi.restoreAllMocks();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  window.innerWidth = desktopWidth;
});

const widget = (n: number, options: Record<string, unknown> = {}): Widget => ({ id: testId(n), kind: waitingOnMe.slug, width: 1, home: "main", stack: 0, options });

let api: ReturnType<typeof fakeEntitiesApi>;

function renderWidgets(records: Record<string, EntityRecord[]>, widgets: Widget[]) {
  api = fakeEntitiesApi({
    records: { contacts: [], organizations: [acme], applications: [], interactions: [], ...records },
    fallback: answerEmpty,
    dashboard: { ...defaultDashboard, widgets },
  });
  const fetch = vi.fn((url: string, init?: RequestInit) => api.fetch(url, init));
  vi.stubGlobal("fetch", fetch);
  const component = () => (
    <>
      {widgets.map((one) => (
        <WidgetFrame key={one.id} shown={{ widget: one, kind: waitingOnMe, title: waitingOnMe.words.title }} />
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
const rowTitles = (box: HTMLElement) => within(box).queryAllByText((_, element) => element?.getAttribute("data-slot") === "linked-row-title").map((title) => title.textContent);

test("Waiting on Me is a known kind from its file alone, placed once", () => {
  expect(widgetKinds).toContain(waitingOnMe);
  expect(waitingOnMe.several).toBe(false);
  expect(waitingOnMe.width).toBe(1);
});

test("it lists the threads where they wrote last, oldest reply first, each with the days since and the owed message", async () => {
  renderWidgets(
    {
      contacts: [maya, daniel, noa],
      interactions: [
        message(20, daysAgo(1), { contacts: [maya.id] }),
        message(21, daysAgo(4), { contacts: [daniel.id] }),
        message(22, daysAgo(2), { contacts: [noa.id] }, "outgoing"),
      ],
    },
    [widget(1)],
  );
  const box = await region();

  await waitFor(() => expect(rowTitles(box)).toEqual(["Daniel Ross", "Maya Collins"]));
  const [first, second] = within(box).getAllByRole("link") as [HTMLElement, HTMLElement];
  expect(first.getAttribute("href")).toBe(`/contacts/${daniel.id}`);
  expect(within(first).getByText(words.since(4))).toBeDefined();
  expect(within(first).getByText(copy.records.interactions.name("message", "incoming", ["Daniel Ross"]))).toBeDefined();
  expect(within(second).getByText(words.since(1))).toBeDefined();
  expect(box.textContent).not.toContain("Noa Cohen");
});

test("a Contact and their Application waiting on one message are one row that opens the Application", async () => {
  renderWidgets(
    { contacts: [maya], applications: [backend], interactions: [message(20, daysAgo(3), { contacts: [maya.id], applications: [backend.id] })] },
    [widget(1)],
  );
  const box = await region();

  await waitFor(() => expect(within(box).getAllByRole("listitem")).toHaveLength(1));
  const row = within(box).getByRole("link");
  expect(row.getAttribute("href")).toBe(`/applications/${backend.id}`);
  expect(rowTitles(box)[0]).toContain("Acme");
  expect(within(row).getByText(copy.records.interactions.name("message", "incoming", ["Maya Collins"]))).toBeDefined();
  expect(within(row).getByText(words.since(3))).toBeDefined();
});

test("on a phone the days since go on the second line before the owed message, so the name keeps the width", async () => {
  window.innerWidth = 360;
  renderWidgets({ contacts: [daniel], interactions: [message(21, daysAgo(4), { contacts: [daniel.id] })] }, [widget(1)]);
  const box = await region();

  const row = await within(box).findByRole("link", { name: /Daniel Ross/ });
  const second = row.querySelector("[data-slot=linked-row-title]")?.nextElementSibling;
  expect([...(second?.children ?? [])].map((part) => part.textContent)).toEqual([words.since(4), `·${copy.records.interactions.name("message", "incoming", ["Daniel Ross"])}`]);
  expect(row.children).toHaveLength(1);
});

test("a reply from today says today", async () => {
  renderWidgets({ contacts: [maya], interactions: [message(20, daysAgo(0.1), { contacts: [maya.id] })] }, [widget(1)]);
  const box = await region();

  expect(await within(box).findByText(words.since(0))).toBeDefined();
});

test("it lists up to the Show limit and says how many there are", async () => {
  const contacts = Array.from({ length: 12 }, (_, i) => contact(i + 30, `Contact ${i + 1}`));
  const interactions = contacts.map((one, i) => message(i + 60, daysAgo(i + 1), { contacts: [one.id] }));
  renderWidgets({ contacts, interactions }, [widget(1), widget(2, { show: 10 }), widget(3, { show: 20 })]);
  const [five, ten, twenty] = (await screen.findAllByRole("region", { name: words.title })) as [HTMLElement, HTMLElement, HTMLElement];

  await waitFor(() => expect(within(five).getAllByRole("listitem")).toHaveLength(5));
  expect(rowTitles(five)[0]).toBe("Contact 12");
  expect(within(five).getByText(copy.dashboard.more(5, 12))).toBeDefined();
  expect(within(ten).getAllByRole("listitem")).toHaveLength(10);
  expect(within(ten).getByText(copy.dashboard.more(10, 12))).toBeDefined();
  expect(within(twenty).getAllByRole("listitem")).toHaveLength(12);
  expect(twenty.textContent).not.toContain(copy.dashboard.more(12, 12));
});

test("with no reply owed it says no threads wait on me and how they get here", async () => {
  const reads = renderWidgets({ contacts: [maya], interactions: [message(20, daysAgo(1), { contacts: [maya.id] }, "outgoing")] }, [widget(1)]);
  const box = await region();

  expect(await within(box).findByText(words.empty.title)).toBeDefined();
  expect(within(box).getByText(words.empty.description)).toBeDefined();
  expect(reads()).toBe(1);
});

test("Follow Up Later on a merged row sets a Follow-Up on the Contact and the Application in one write, and the row leaves whole", async () => {
  const reads = renderWidgets(
    {
      contacts: [maya, daniel],
      applications: [backend],
      interactions: [message(20, daysAgo(3), { contacts: [maya.id], applications: [backend.id] }), message(21, daysAgo(1), { contacts: [daniel.id] })],
    },
    [widget(1)],
  );
  const box = await region();
  await waitFor(() => expect(rowTitles(box)).toHaveLength(2));
  const name = rowTitles(box)[0] as string;
  const later = within(box).getByRole("button", { name: words.later.label(name) });
  expect(later.closest("a")).toBeNull();

  fireEvent.click(later);
  const menu = await screen.findByRole("dialog", { name: words.later.label(name) });
  fireEvent.click(within(menu).getByRole("option", { name: new RegExp(`^${copy.dashboard.days.inDays(3)}`) }));

  await waitFor(() => expect(rowTitles(box)).toEqual(["Daniel Ross"]));
  expect(api.writes).toEqual([
    {
      method: "PATCH",
      url: followUpsPath,
      body: {
        records: [
          { type: "applications", id: backend.id },
          { type: "contacts", id: maya.id },
        ],
        followUp: { at: localInstant("2026-11-30").toISOString(), timed: false, note: null },
      },
    },
  ]);
  await waitFor(() => expect(reads()).toBeGreaterThan(1));
  expect(rowTitles(box)).toEqual(["Daniel Ross"]);
});

test("Log Reply logs one sent message linked to every member of the row, the row leaves, and the toast offers Undo", async () => {
  renderWidgets(
    {
      contacts: [maya, daniel],
      applications: [backend],
      interactions: [message(20, daysAgo(3), { contacts: [maya.id], applications: [backend.id] }), message(21, daysAgo(1), { contacts: [daniel.id] })],
    },
    [widget(1)],
  );
  const box = await region();
  await waitFor(() => expect(rowTitles(box)).toHaveLength(2));
  const name = rowTitles(box)[0] as string;
  const row = within(box).getByText(name).closest("li") as HTMLElement;
  const reply = within(box).getByRole("button", { name: words.log.label(name) });
  expect([...row.querySelectorAll("a, button")]).toEqual([within(row).getByRole("link"), reply, within(box).getByRole("button", { name: words.later.label(name) })]);

  fireEvent.click(reply);
  fireEvent.click(reply);

  await waitFor(() => expect(rowTitles(box)).toEqual(["Daniel Ross"]));
  expect(api.writes.filter((write) => write.method === "POST")).toEqual([
    { method: "POST", url: `/api/entities/${interactionType.slug}`, body: { kind: "message", direction: "outgoing", contacts: [maya.id], applications: [backend.id] } },
  ]);
  expect(await screen.findByRole("button", { name: copy.app.undo.button })).toBeDefined();
});
