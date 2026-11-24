import {
  contactType,
  copy,
  emptyEntityValues,
  type EntityRecord,
  interactionType,
  type Notification,
  type NotificationList,
  optionLists,
} from "@nextrole/shared";
import { QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, RouterProvider } from "@tanstack/react-router";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { createQueryClient } from "../api/query-client";
import { api, openAddress, resetPage, serve } from "../entities/entity-pages-fixtures";
import { testRecord } from "../entities/fake-api";
import { fakeOptionListsApi, testId, testPalette } from "../option-lists/fake-api";
import { createAppRouter } from "../router";
import { fakeViewsApi } from "../views/fake-api";

const words = copy.app.notifications;
const hourMs = 3_600_000;
const desktopWidth = window.innerWidth;

afterEach(() => {
  window.innerWidth = desktopWidth;
  resetPage();
});

const followUpDue = (n: number, name: string, read: boolean): Notification => {
  const at = new Date(Date.now() - hourMs).toISOString();
  return { key: `followUpDue:contacts:${testId(n)}`, kind: "followUpDue", cause: at, at, record: { type: "contacts", id: testId(n) }, facts: { name, note: null }, read };
};

const listOf = (notifications: Notification[], counts: Partial<NotificationList> = {}): NotificationList => ({
  notifications,
  total: notifications.length,
  unread: notifications.filter((notification) => !notification.read).length,
  next: null,
  ...counts,
});

function serveLists(...answers: (NotificationList | Response)[]) {
  const reads = vi.fn(async (url: string) => {
    if (!url.startsWith("/api/notifications?")) return Response.json([]);
    const answer = answers.length > 1 ? answers.shift() : answers[0];
    return answer instanceof Response ? answer : Response.json(answer);
  });
  vi.stubGlobal("fetch", reads);
  return reads;
}

async function renderShell(width = 1440) {
  window.innerWidth = width;
  const router = createAppRouter({ entityNav: [], history: createMemoryHistory({ initialEntries: ["/"] }) });
  render(
    <QueryClientProvider client={createQueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  await screen.findByRole("heading", { level: 1, name: copy.app.nav.dashboard });
}

async function openInbox(unread = 0) {
  fireEvent.click(await screen.findByRole("button", { name: words.named(unread) }));
  return screen.findByRole("dialog", { name: words.title });
}

const named = (text: string) => new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));

const rows = (panel: HTMLElement) => [...panel.querySelectorAll('[data-slot="notification-row"]')];

test("the tabs count every Notification and every unread one, not only those listed, and the list says more exist", async () => {
  serveLists(listOf([followUpDue(1, "Lena Hartmann", false), followUpDue(2, "Amit Levi", true)], { total: 140, unread: 120 }));
  await renderShell();
  const panel = await openInbox(120);

  expect(await within(panel).findByRole("radio", { name: words.all(140) })).toBeDefined();
  expect(rows(panel)).toHaveLength(2);
  expect(within(panel).getByText(words.more(2, 140))).toBeDefined();

  fireEvent.click(within(panel).getByRole("radio", { name: words.unreadTab(120) }));
  expect(rows(panel)).toHaveLength(1);
  expect(within(panel).getByText(words.followUpDue.title("Lena Hartmann"))).toBeDefined();
  expect(within(panel).getByText(words.more(1, 120))).toBeDefined();
});

test("each tab says when it is empty, and no more line shows when every Notification is listed", async () => {
  serveLists(listOf([followUpDue(1, "Lena Hartmann", true)]));
  await renderShell();
  const panel = await openInbox();

  await within(panel).findByText(words.followUpDue.title("Lena Hartmann"));
  expect(panel.textContent).not.toContain(words.more(1, 1));
  fireEvent.click(within(panel).getByRole("radio", { name: words.unreadTab(0) }));
  expect(within(panel).getByText(words.emptyUnread.title)).toBeDefined();
});

test("with nothing at all the inbox says how Notifications get here", async () => {
  serveLists(listOf([]));
  await renderShell();
  const panel = await openInbox();

  expect(await within(panel).findByText(words.empty.title)).toBeDefined();
  expect(within(panel).getByText(words.empty.description)).toBeDefined();
});

test("the inbox shows loading rows, then a failed load with Retry that reads again", async () => {
  let fail: (answer: Response) => void = () => {};
  const failed = new Promise<Response>((resolve) => {
    fail = resolve;
  });
  const reads = vi.fn(async (url: string) => {
    if (!url.startsWith("/api/notifications?")) return Response.json([]);
    return reads.mock.calls.filter(([called]) => called.startsWith("/api/notifications?")).length === 1 ? failed : Response.json(listOf([followUpDue(1, "Lena Hartmann", false)]));
  });
  vi.stubGlobal("fetch", reads);
  await renderShell();
  const panel = await openInbox();

  expect(within(panel).getByRole("status", { name: copy.common.loadingLabel })).toBeDefined();
  fail(Response.json({ message: copy.common.unexpectedError }, { status: 400 }));
  expect(await within(panel).findByText(words.loadError)).toBeDefined();

  fireEvent.click(within(panel).getByRole("button", { name: copy.common.retry }));
  expect(await within(panel).findByText(words.followUpDue.title("Lena Hartmann"))).toBeDefined();
});

test("the inbox reads again when its list says it changes", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  try {
    const reads = serveLists(listOf([], { next: new Date(Date.now() + 10 * 60_000).toISOString() }));
    await renderShell();
    await waitFor(() => expect(reads.mock.calls.filter(([url]) => url.startsWith("/api/notifications?"))).toHaveLength(1));

    await vi.advanceTimersByTimeAsync(10 * 60_000 + 1000);
    await waitFor(() => expect(reads.mock.calls.filter(([url]) => url.startsWith("/api/notifications?"))).toHaveLength(2));
  } finally {
    vi.useRealTimers();
  }
});

const contact = (n: number, name: string, values: EntityRecord["values"] = {}) => testRecord(n, { ...emptyEntityValues(contactType), name, ...values });

const interaction = (n: number, values: EntityRecord["values"], updatedAt: string) => ({
  ...testRecord(n, { ...emptyEntityValues(interactionType), kind: "call", direction: "outgoing", ...values }),
  updatedAt,
});

function serveRecords(records: Record<string, EntityRecord[]>) {
  const lists = fakeOptionListsApi(optionLists, { palette: structuredClone(testPalette) });
  serve({ records: { contacts: [], organizations: [], applications: [], interactions: [], ...records }, fallback: fakeViewsApi([], lists.fetch).fetch, lists: lists.lists, settings: { notifyDigest: false } });
}

async function openInboxOnContacts(unread: number) {
  await openAddress("/contacts");
  await screen.findByRole("heading", { level: 1, name: copy.terms.contact.title.many });
  return openInbox(unread);
}

test("pressing a row opens its record, closes the inbox and marks that Notification read", async () => {
  const due = new Date(Date.now() - 2 * hourMs).toISOString();
  const lena = contact(1, "Lena Hartmann", { followUp: { at: due, timed: true, note: null } });
  serveRecords({ contacts: [lena] });
  const panel = await openInboxOnContacts(1);

  fireEvent.click(await within(panel).findByRole("link", { name: named(words.followUpDue.title("Lena Hartmann")) }));

  expect(await screen.findByRole("heading", { level: 1, name: "Lena Hartmann" })).toBeDefined();
  await waitFor(() => expect(screen.queryByRole("dialog", { name: words.title })).toBeNull());
  await waitFor(() =>
    expect(api.writes.find((write) => write.url === "/api/notifications/state")?.body).toMatchObject({
      items: [{ key: `followUpDue:contacts:${lena.id}`, cause: due }],
      read: true,
    }),
  );
  expect(await screen.findByRole("button", { name: words.named(0) })).toBeDefined();
});

test("a planned Interaction shows before it starts, then asks whether it happened, and both open it", async () => {
  const lena = contact(1, "Lena Hartmann");
  const earlier = new Date(Date.now() - 2 * 86_400_000).toISOString();
  const soon = interaction(10, { occurredAt: new Date(Date.now() + 30 * 60_000).toISOString(), contacts: [lena.id] }, earlier);
  const passed = interaction(11, { occurredAt: new Date(Date.now() - hourMs).toISOString(), contacts: [lena.id], kind: "meeting" }, earlier);
  serveRecords({ contacts: [lena], interactions: [soon, passed] });
  const panel = await openInboxOnContacts(2);

  const callName = copy.records.interactions.name("call", "outgoing", ["Lena Hartmann"]);
  const meetingName = copy.records.interactions.name("meeting", "outgoing", ["Lena Hartmann"]);
  expect(await within(panel).findByText(callName)).toBeDefined();
  fireEvent.click(within(panel).getByRole("link", { name: named(words.planned.happened(meetingName)) }));

  expect(await screen.findByRole("heading", { level: 1, name: meetingName })).toBeDefined();
});
