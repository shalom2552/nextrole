import { copy, type Notification, type NotificationList, type Widget } from "@nextrole/shared";
import { QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from "@tanstack/react-router";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import { createQueryClient } from "../../api/query-client";
import { testId } from "../../option-lists/fake-api";
import { UndoProvider } from "../../undo/undo";
import { type FakeDashboardApi, fakeDashboardApi } from "../fake-api";
import { widgetKinds } from "../kinds";
import { WidgetFrame } from "../WidgetFrame";
import needsYou from "./needs-you";

const words = copy.dashboard.kinds.needsYou;
const inbox = copy.app.notifications;
const hourMs = 3_600_000;
const ago = (n: number) => new Date(Date.now() - n * hourMs).toISOString();

const followUpDue = (n: number, name: string): Notification => ({
  key: `followUpDue:contacts:${testId(n)}`,
  kind: "followUpDue",
  cause: ago(n),
  at: ago(n),
  record: { type: "contacts", id: testId(n) },
  facts: { name, note: null, timed: true },
  read: false,
});

const reply = (n: number, name: string): Notification => ({
  key: `reply:${testId(n)}`,
  kind: "reply",
  cause: ago(n),
  at: ago(n),
  record: { type: "applications", id: testId(n) },
  facts: { names: [name], message: "Lunch on Friday" },
  read: true,
});

const digest: Notification = { key: "digest", kind: "digest", cause: "2026-11-27", at: ago(0), record: null, facts: { counts: { reply: 1 } }, read: false };

const listOf = (notifications: Notification[]): NotificationList => ({
  notifications,
  total: notifications.length,
  unread: notifications.filter((notification) => !notification.read).length,
  next: null,
});

let dashboard: FakeDashboardApi;

beforeEach(() => {
  vi.useFakeTimers({ now: new Date(2026, 10, 27, 12), toFake: ["Date"] });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function serve(...answers: (NotificationList | Response | Promise<Response>)[]) {
  const reads = vi.fn(async (url: string, init?: RequestInit) => {
    if (!url.startsWith("/api/notifications?")) return dashboard.fetch(url, init);
    const answer = answers.length > 1 ? answers.shift() : answers[0];
    return answer instanceof Response || answer instanceof Promise ? answer : Response.json(answer);
  });
  vi.stubGlobal("fetch", reads);
  return () => reads.mock.calls.filter(([url]) => url.startsWith("/api/notifications?")).length;
}

const widget = (n: number, options: Record<string, unknown> = {}): Widget => ({ id: testId(n), kind: needsYou.slug, span: 1, options });

function renderWidgets(...widgets: Widget[]) {
  dashboard = fakeDashboardApi({ preset: "threeEven", widgets });
  const component = () => (
    <>
      {widgets.map((one) => (
        <WidgetFrame key={one.id} shown={{ widget: one, kind: needsYou }} />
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
}

const region = (title: string) => screen.findByRole("region", { name: title });

test("Needs You is a known kind from its file alone", () => {
  expect(widgetKinds).toContain(needsYou);
  expect(needsYou.several).toBe(true);
});

test("it shows loading rows, then a failed load with Retry that reads again", async () => {
  let fail: (answer: Response) => void = () => {};
  const failed = new Promise<Response>((resolve) => {
    fail = resolve;
  });
  serve(failed, listOf([followUpDue(1, "Lena Hartmann")]));
  renderWidgets(widget(1));
  const box = await region(words.title);

  expect(within(box).getByRole("status", { name: copy.common.loadingLabel })).toBeDefined();
  fail(Response.json({ message: copy.common.unexpectedError }, { status: 500 }));
  const alert = await within(box).findByRole("alert");
  fireEvent.click(within(alert).getByRole("button", { name: copy.common.retry }));
  expect(await within(box).findByText(inbox.followUpDue.title("Lena Hartmann"))).toBeDefined();
});

test("with nothing to show it says how Notifications get here, worded for the type picked", async () => {
  serve(listOf([reply(1, "Noa Cohen"), digest]));
  renderWidgets(widget(1, { kinds: "followUpDue" }), widget(2, { kinds: "planned" }));

  const followUps = await region(words.types.followUpDue);
  expect(await within(followUps).findByText(words.empty.followUpDue.title)).toBeDefined();
  expect(within(followUps).getByText(words.empty.followUpDue.description)).toBeDefined();
  expect(within(await region(words.types.planned)).getByText(words.empty.planned.title)).toBeDefined();
});

test("the digest alone leaves All empty", async () => {
  serve(listOf([digest]));
  renderWidgets(widget(1));

  expect(await within(await region(words.title)).findByText(words.empty.all.title)).toBeDefined();
});

test("one Notification is a row that opens its record, with what is due and when", async () => {
  const due = followUpDue(2, "Lena Hartmann");
  serve(listOf([due]));
  renderWidgets(widget(1));
  const box = await region(words.title);

  const row = await within(box).findByRole("link", { name: new RegExp(inbox.followUpDue.title("Lena Hartmann")) });
  expect(row.getAttribute("href")).toBe(`/contacts/${testId(2)}`);
  expect(within(row).getByText(inbox.followUpDue.dueToday)).toBeDefined();
  expect(within(box).getAllByRole("listitem")).toHaveLength(1);
  expect(box.textContent).not.toContain(inbox.more(1, 1));
});

test("it lists the newest up to the Show limit and says how many there are", async () => {
  const many = Array.from({ length: 12 }, (_, i) => followUpDue(i + 1, `Contact ${i + 1}`));
  serve(listOf(many));
  renderWidgets(widget(1), widget(2, { show: 10 }), widget(3, { show: 20 }));
  const [five, ten, twenty] = await screen.findAllByRole("region", { name: words.title });

  await waitFor(() => expect(within(five as HTMLElement).getAllByRole("listitem")).toHaveLength(5));
  expect(within(five as HTMLElement).getAllByRole("link")[0]?.textContent).toContain(inbox.followUpDue.title("Contact 1"));
  expect(within(five as HTMLElement).getByText(inbox.more(5, 12))).toBeDefined();
  expect(within(ten as HTMLElement).getAllByRole("listitem")).toHaveLength(10);
  expect(within(ten as HTMLElement).getByText(inbox.more(10, 12))).toBeDefined();
  expect(within(twenty as HTMLElement).getAllByRole("listitem")).toHaveLength(12);
  expect(twenty?.textContent).not.toContain(inbox.more(12, 12));
});

test("the type picked filters the rows and names the Widget, and the digest never shows", async () => {
  serve(listOf([digest, reply(1, "Noa Cohen"), followUpDue(2, "Lena Hartmann")]));
  renderWidgets(widget(1, { kinds: "reply" }), widget(2));

  const replies = await region(words.types.reply);
  expect(await within(replies).findByText(inbox.reply.title(["Noa Cohen"]))).toBeDefined();
  expect(within(replies).getAllByRole("listitem")).toHaveLength(1);
  const all = await region(words.title);
  expect(within(all).getAllByRole("listitem")).toHaveLength(2);
  expect(all.textContent).not.toContain(inbox.digest.title);
});

test("picking a type in the gear saves it as the Widget's option", async () => {
  serve(listOf([]));
  renderWidgets(widget(1));

  fireEvent.click(await screen.findByRole("button", { name: copy.dashboard.settings(words.title) }));
  const menu = await screen.findByRole("dialog", { name: copy.dashboard.settings(words.title) });
  fireEvent.click(within(within(menu).getByRole("group", { name: words.type })).getByRole("option", { name: words.types.quiet }));

  await waitFor(() => expect(dashboard.writes).toEqual([{ method: "PATCH", body: { options: { id: testId(1), options: { kinds: "quiet" } } } }]));
});

test("a long name stays on one line", async () => {
  const name = "Bartholomew Montgomery-Fitzwilliam of the Very Long Organization Name";
  serve(listOf([followUpDue(1, name), reply(2, name)]));
  renderWidgets(widget(1));
  const box = await region(words.title);

  const titles = await within(box).findAllByText((_, element) => element?.getAttribute("data-slot") === "linked-row-title");
  expect(titles).toHaveLength(2);
  for (const title of titles) expect(title.className).toContain("truncate");
  const details = within(box).getByText("Lunch on Friday");
  expect(details.className).toContain("truncate");
});

test("Needs You Widgets share one read of the Notifications list", async () => {
  const reads = serve(listOf([followUpDue(1, "Lena Hartmann")]));
  renderWidgets(widget(1), widget(2, { kinds: "followUpDue" }));

  await screen.findAllByText(inbox.followUpDue.title("Lena Hartmann"));
  expect(reads()).toBe(1);
});
