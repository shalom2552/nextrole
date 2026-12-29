import {
  changeToast,
  contactType,
  copy,
  dayMs,
  dayOf,
  dayOnlyAt,
  emptyEntityValues,
  type EntityRecord,
  interactionType,
  nextReminder,
  noteType,
  type Notification,
  type NotificationList,
  optionLists,
  taskType,
} from "@nextrole/shared";
import { focusManager, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, RouterProvider } from "@tanstack/react-router";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { browserTimeZone } from "../api/client";
import { createQueryClient } from "../api/query-client";
import { api, openAddress, resetPage, serve } from "../entities/entity-pages-fixtures";
import { testRecord } from "../entities/fake-api";
import { fakeOptionListsApi, testId, testPalette } from "../option-lists/fake-api";
import { createAppRouter } from "../router";
import { fakeViewsApi } from "../views/fake-api";
import { answerEmpty } from "./fake-api";

const words = copy.app.notifications;
const hourMs = 3_600_000;
const desktopWidth = window.innerWidth;

afterEach(() => {
  window.innerWidth = desktopWidth;
  resetPage();
});

const followUpDue = (n: number, name: string, read: boolean): Notification => {
  const at = new Date(Date.now() - hourMs).toISOString();
  return { key: `followUpDue:contacts:${testId(n)}`, kind: "followUpDue", cause: at, at, record: { type: "contacts", id: testId(n) }, facts: { name, note: null, timed: true }, read };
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
    if (!url.startsWith("/api/notifications?")) return answerEmpty(url);
    const answer = answers.length > 1 ? answers.shift() : answers[0];
    return answer instanceof Response ? answer : Response.json(answer);
  });
  vi.stubGlobal("fetch", reads);
  return reads;
}

async function renderShell(width = 1440) {
  window.innerWidth = width;
  const router = createAppRouter({ entityNav: { records: [], library: [] }, history: createMemoryHistory({ initialEntries: ["/"] }) });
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

test("the tabs count every Notification and every unread one, the Unread tab lists unread ones the All list leaves out, and each list says more exist", async () => {
  const counts = { total: 140, unread: 120 };
  const reads = vi.fn(async (url: string) => {
    if (!url.startsWith("/api/notifications?")) return answerEmpty(url);
    if (url.includes("unread=true")) return Response.json(listOf([followUpDue(1, "Lena Hartmann", false), followUpDue(3, "Noa Cohen", false)], counts));
    return Response.json(listOf([followUpDue(1, "Lena Hartmann", false), followUpDue(2, "Amit Levi", true)], counts));
  });
  vi.stubGlobal("fetch", reads);
  await renderShell();
  const panel = await openInbox(120);

  expect(await within(panel).findByRole("radio", { name: words.all(140) })).toBeDefined();
  expect(rows(panel)).toHaveLength(2);
  expect(within(panel).getByText(words.more(2, 140))).toBeDefined();

  fireEvent.click(within(panel).getByRole("radio", { name: words.unreadTab(120) }));
  expect(await within(panel).findByText(words.followUpDue.title("Noa Cohen"))).toBeDefined();
  expect(rows(panel)).toHaveLength(2);
  expect(within(panel).queryByText(words.followUpDue.title("Amit Levi"))).toBeNull();
  expect(within(panel).getByText(words.more(2, 120))).toBeDefined();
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

test("the inbox shows loading rows under tabs already in place, then a failed load with Retry that reads again", async () => {
  let fail: (answer: Response) => void = () => {};
  const failed = new Promise<Response>((resolve) => {
    fail = resolve;
  });
  const reads = vi.fn(async (url: string) => {
    if (!url.startsWith("/api/notifications?")) return answerEmpty(url);
    return reads.mock.calls.filter(([called]) => called.startsWith("/api/notifications?")).length === 1 ? failed : Response.json(listOf([followUpDue(1, "Lena Hartmann", false)]));
  });
  vi.stubGlobal("fetch", reads);
  await renderShell();
  const panel = await openInbox();

  expect(within(panel).getByRole("status", { name: copy.common.loadingLabel })).toBeDefined();
  expect(within(panel).getByRole("radio", { name: words.all() })).toBeDefined();
  expect(within(panel).getByRole("radio", { name: words.unreadTab() })).toBeDefined();
  fail(Response.json({ message: copy.common.unexpectedError }, { status: 400 }));
  expect(await within(panel).findByText(words.loadError)).toBeDefined();

  fireEvent.click(within(panel).getByRole("button", { name: copy.common.retry }));
  expect(await within(panel).findByText(words.followUpDue.title("Lena Hartmann"))).toBeDefined();
});

test("the inbox reads again when its list says it changes", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true, toFake: ["Date", "setTimeout", "clearTimeout"] });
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

function serveRecords(records: Record<string, EntityRecord[]>, settings: Record<string, unknown> = {}) {
  const lists = fakeOptionListsApi(optionLists, { palette: structuredClone(testPalette) });
  serve({
    records: { contacts: [], organizations: [], applications: [], interactions: [], notes: [], ...records },
    fallback: fakeViewsApi([], lists.fetch).fetch,
    lists: lists.lists,
    settings: { notifyDigest: false, ...settings },
  });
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

test("a planned Interaction shows before it starts, then asks whether it happened with It Happened in place of Dismiss, and both open it", async () => {
  const lena = contact(1, "Lena Hartmann");
  const earlier = new Date(Date.now() - 2 * dayMs).toISOString();
  const soon = interaction(10, { occurredAt: new Date(Date.now() + 30 * 60_000).toISOString(), contacts: [lena.id] }, earlier);
  const passed = interaction(11, { occurredAt: new Date(Date.now() - hourMs).toISOString(), contacts: [lena.id], kind: "meeting" }, earlier);
  serveRecords({ contacts: [lena], interactions: [soon, passed] });
  const panel = await openInboxOnContacts(2);

  const callName = copy.records.interactions.name("call", "outgoing", ["Lena Hartmann"]);
  const meetingName = copy.records.interactions.name("meeting", "outgoing", ["Lena Hartmann"]);
  expect(await within(panel).findByText(callName)).toBeDefined();
  expect(within(rowOf(panel, callName)).getByRole("button", { name: words.dismiss })).toBeDefined();
  const happened = within(rowOf(panel, words.planned.happened(meetingName)));
  expect(happened.getAllByRole("button").map(controlName)).toEqual([words.itHappened]);
  fireEvent.click(within(panel).getByRole("link", { name: named(words.planned.happened(meetingName)) }));

  expect(await screen.findByRole("heading", { level: 1, name: meetingName })).toBeDefined();
});

test("a Note's reminder shows when due with the Note's title and how overdue it is, opens the Note, and a done one does not show", async () => {
  const note = (n: number, title: string, values: EntityRecord["values"]) => testRecord(n, { ...emptyEntityValues(noteType), title, state: "open", ...values });
  const dueAt = dayOnlyAt(dayOf(new Date(Date.now() - 2 * dayMs)));
  const cv = note(20, "Update CV", { reminder: { at: dueAt, timed: false } });
  const sent = note(21, "Send the portfolio", { reminder: { at: dueAt, timed: false }, state: "done" });
  const later = note(22, "Plan the week", { reminder: { at: new Date(Date.now() + dayMs).toISOString(), timed: true } });
  serveRecords({ notes: [cv, sent, later] });
  const panel = await openInboxOnContacts(1);

  const row = rowOf(panel, "Update CV");
  expect(within(row).getByText(copy.terms.reminder.title.one)).toBeDefined();
  expect(within(row).getByText(words.followUpDue.overdue(2))).toBeDefined();
  expect(within(panel).queryByText("Send the portfolio")).toBeNull();
  expect(within(panel).queryByText("Plan the week")).toBeNull();
  fireEvent.click(within(panel).getByRole("link", { name: named("Update CV") }));

  expect(await screen.findByRole("heading", { level: 1, name: "Update CV" })).toBeDefined();
});

test("a due Note's row has Done beside Dismiss and no read toggle: a one-time one is marked done, a repeating one moves to its next date, each row leaves, and focus goes to the next row's Done", async () => {
  const note = (n: number, title: string, values: EntityRecord["values"]) => testRecord(n, { ...emptyEntityValues(noteType), title, state: "open", ...values });
  const dueAt = new Date(Date.now() - 2 * dayMs).toISOString();
  const cv = note(20, "Update CV", { reminder: { at: dueAt, timed: false } });
  const review = note(21, "Weekly review", { reminder: { at: dueAt, timed: true, repeat: "weekly", days: [], anchor: null } });
  serveRecords({ notes: [cv, review] });
  const panel = await openInboxOnContacts(2);
  const done = copy.records.notes.markDone;

  expect(within(rowOf(panel, "Update CV")).getByRole("button", { name: words.dismiss })).toBeDefined();
  expect(within(rowOf(panel, "Update CV")).queryByRole("button", { name: words.markRead })).toBeNull();
  const first = within(rowOf(panel, "Update CV")).getByRole("button", { name: done.label("Update CV") });
  act(() => first.focus());
  fireEvent.click(first);
  await waitFor(() => expect(api.writes).toContainEqual({ method: "PATCH", url: `/api/entities/notes/${cv.id}`, body: { state: "done" } }));
  await waitFor(() => expect(within(panel).queryByText("Update CV")).toBeNull());
  expect(document.activeElement).toBe(within(rowOf(panel, "Weekly review")).getByRole("button", { name: done.label("Weekly review") }));
  const toast = (await screen.findByText(changeToast({ kind: "done", thing: copy.terms.reminder }) as string)).closest("[data-sonner-toast]") as HTMLElement;
  expect(within(toast).getByRole("button", { name: copy.app.undo.button })).toBeDefined();

  fireEvent.click(within(rowOf(panel, "Weekly review")).getByRole("button", { name: done.label("Weekly review") }));
  const next = nextReminder({ at: dueAt, timed: true, repeat: "weekly", days: [], anchor: null }, dayOf(new Date()), browserTimeZone(), "monday");
  await waitFor(() => expect(api.writes).toContainEqual({ method: "PATCH", url: `/api/entities/notes/${review.id}`, body: { reminder: next, state: "open" } }));
  await waitFor(() => expect(within(panel).queryByText("Weekly review")).toBeNull());
});

test("a failed Done on a Note's row shows one error, and the row and the focus on its Done stay", async () => {
  const note = (n: number, title: string, values: EntityRecord["values"]) => testRecord(n, { ...emptyEntityValues(noteType), title, state: "open", ...values });
  const cv = note(20, "Update CV", { reminder: { at: new Date(Date.now() - 2 * dayMs).toISOString(), timed: false } });
  serveRecords({ notes: [cv] });
  const served = api.fetch.getMockImplementation();
  api.fetch.mockImplementation(async (url: string, init?: RequestInit) =>
    init?.method === "PATCH" && url.startsWith("/api/entities/notes/") ? Response.json({ message: copy.common.unexpectedError }, { status: 500 }) : (served?.(url, init) as Promise<Response>),
  );
  const panel = await openInboxOnContacts(1);
  const done = copy.records.notes.markDone;
  const button = within(rowOf(panel, "Update CV")).getByRole("button", { name: done.label("Update CV") });
  act(() => button.focus());
  fireEvent.click(button);

  const errors = () => [...document.querySelectorAll("[data-sonner-toast]")].filter((toast) => toast.textContent?.includes(done.error));
  await waitFor(() => expect(errors()).toHaveLength(1));
  expect(within(panel).getByText("Update CV")).toBeDefined();
  expect(document.activeElement).toBe(within(rowOf(panel, "Update CV")).getByRole("button", { name: done.label("Update CV") }));
});

test("an open Task with a time rings as a Task and opens it, a day-only one does not, and Done ticks the Task and the row leaves", async () => {
  const task = (n: number, title: string, day: object) => testRecord(n, { ...emptyEntityValues(taskType), title, state: "open", day });
  const portfolio = task(30, "Send the portfolio", { at: new Date(Date.now() - hourMs).toISOString(), timed: true, repeat: "never", days: [], anchor: null });
  serveRecords({ tasks: [portfolio, task(31, "Read the brief", { at: dayOnlyAt(dayOf(new Date(Date.now() - dayMs))), timed: false, repeat: "never", days: [], anchor: null })] });
  const panel = await openInboxOnContacts(1);

  const row = rowOf(panel, "Send the portfolio");
  expect(within(row).getByText(copy.terms.task.title.one)).toBeDefined();
  expect(within(panel).queryByText("Read the brief")).toBeNull();
  fireEvent.click(within(row).getByRole("button", { name: copy.records.notes.markDone.label("Send the portfolio") }));
  await waitFor(() => expect(api.writes).toContainEqual({ method: "PATCH", url: `/api/entities/tasks/${portfolio.id}`, body: { state: "done" } }));
  await waitFor(() => expect(within(panel).queryByText("Send the portfolio")).toBeNull());
  expect(await screen.findByText(changeToast({ kind: "done", thing: copy.terms.task }) as string)).toBeDefined();
});

test("Done on a ringing repeating Task moves it to its next date and keeps it open, as on a Note", async () => {
  const at = new Date(Date.now() - hourMs).toISOString();
  const daily = testRecord(32, { ...emptyEntityValues(taskType), title: "Check the job boards", state: "open", day: { at, timed: true, repeat: "daily", days: [], anchor: null } });
  serveRecords({ tasks: [daily] });
  const panel = await openInboxOnContacts(1);

  fireEvent.click(within(rowOf(panel, "Check the job boards")).getByRole("button", { name: copy.records.notes.markDone.label("Check the job boards") }));
  const next = nextReminder({ at, timed: true, repeat: "daily", days: [], anchor: null }, dayOf(new Date()), browserTimeZone(), "monday");
  await waitFor(() => expect(api.writes).toContainEqual({ method: "PATCH", url: `/api/entities/tasks/${daily.id}`, body: { day: next, state: "open" } }));
  expect(await screen.findByText(changeToast({ kind: "done", thing: copy.terms.task }) as string)).toBeDefined();
});

test("a ringing Task's row opens the Task", async () => {
  const portfolio = testRecord(30, {
    ...emptyEntityValues(taskType),
    title: "Send the portfolio",
    state: "open",
    day: { at: new Date(Date.now() - hourMs).toISOString(), timed: true, repeat: "never", days: [], anchor: null },
  });
  serveRecords({ tasks: [portfolio] });
  const panel = await openInboxOnContacts(1);
  fireEvent.click(within(panel).getByRole("link", { name: named("Send the portfolio") }));
  expect(await screen.findByRole("heading", { level: 1, name: "Send the portfolio" })).toBeDefined();
});

const controlName = (control: Element) => (control.tagName === "A" ? "A" : (control.getAttribute("aria-label") ?? control.textContent));

const rowOf = (panel: HTMLElement, title: string) => within(panel).getByText(title).closest('[data-slot="notification-row"]') as HTMLElement;

const stateWrites = () => api.writes.filter((write) => write.url === "/api/notifications/state").map((write) => write.body);

const dueContact = (n: number, name: string) => contact(n, name, { followUp: { at: new Date(Date.now() - (n + 1) * hourMs).toISOString(), timed: true, note: null } });

test("a row's check marks it read and then unread again, and the bell and tabs follow", async () => {
  serveRecords({ contacts: [dueContact(1, "Lena Hartmann"), dueContact(2, "Amit Levi")] });
  const panel = await openInboxOnContacts(2);
  const lena = words.followUpDue.title("Lena Hartmann");
  await within(panel).findByText(lena);

  expect(rowOf(panel, lena).querySelector('[data-slot="notification-dot"][aria-hidden="true"]')).not.toBeNull();
  expect(within(rowOf(panel, lena)).getByText(words.unread)).toBeDefined();

  fireEvent.click(within(rowOf(panel, lena)).getByRole("button", { name: words.markRead }));

  expect(await within(rowOf(panel, lena)).findByRole("button", { name: words.markUnread })).toBeDefined();
  expect(rowOf(panel, lena).querySelector('[data-slot="notification-dot"]')).toBeNull();
  expect(within(panel).getByRole("radio", { name: words.unreadTab(1) })).toBeDefined();
  expect(screen.getByRole("button", { name: words.named(1) })).toBeDefined();
  expect(stateWrites().at(-1)).toMatchObject({ items: [{ key: expect.stringContaining("followUpDue:contacts:") }], read: true });

  fireEvent.click(within(rowOf(panel, lena)).getByRole("button", { name: words.markUnread }));

  expect(await within(rowOf(panel, lena)).findByRole("button", { name: words.markRead })).toBeDefined();
  expect(within(panel).getByRole("radio", { name: words.unreadTab(2) })).toBeDefined();
  expect(stateWrites().at(-1)).toMatchObject({ read: false });
  expect(document.querySelector("[data-sonner-toast]")).toBeNull();
});

test("a row's check shows it read and counts it at once, before the server answers", async () => {
  serveRecords({ contacts: [dueContact(1, "Lena Hartmann"), dueContact(2, "Amit Levi")] });
  const panel = await openInboxOnContacts(2);
  const lena = words.followUpDue.title("Lena Hartmann");
  await within(panel).findByText(lena);
  const served = globalThis.fetch;
  let answer = () => {};
  const answered = new Promise<void>((resolve) => {
    answer = resolve;
  });
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    if (url === "/api/notifications/state") await answered;
    return served(url, init);
  });

  fireEvent.click(within(rowOf(panel, lena)).getByRole("button", { name: words.markRead }));

  expect(await within(rowOf(panel, lena)).findByRole("button", { name: words.markUnread })).toBeDefined();
  expect(within(panel).getByRole("radio", { name: words.unreadTab(1) })).toBeDefined();
  expect(stateWrites()).toEqual([]);
  await act(async () => answer());
  await waitFor(() => expect(stateWrites()).toHaveLength(1));
  expect(within(rowOf(panel, lena)).getByRole("button", { name: words.markUnread })).toBeDefined();
});

test("Mark All Read marks every Notification on the server, then waits for something unread", async () => {
  serveRecords({ contacts: [dueContact(1, "Lena Hartmann"), dueContact(2, "Amit Levi")] });
  const panel = await openInboxOnContacts(2);
  const markAll = await within(panel).findByRole("button", { name: words.markAllRead });
  expect(markAll.getAttribute("aria-disabled")).toBeNull();
  markAll.focus();

  fireEvent.click(markAll);

  expect(await screen.findByRole("button", { name: words.named(0) })).toBeDefined();
  expect(stateWrites().at(-1)).toMatchObject({ all: true, read: true });
  expect(stateWrites().at(-1)).not.toHaveProperty("items");
  expect(within(panel).getByRole("radio", { name: words.unreadTab(0) })).toBeDefined();
  expect(markAll.getAttribute("aria-disabled")).toBe("true");
  expect(document.activeElement).toBe(markAll);

  fireEvent.click(markAll);
  expect(stateWrites()).toHaveLength(1);
});

test("Dismiss takes the row out at once with Undo, and Undo brings it back as read as it was", async () => {
  serveRecords({ contacts: [dueContact(1, "Lena Hartmann"), dueContact(2, "Amit Levi"), dueContact(3, "Noa Cohen")] });
  const panel = await openInboxOnContacts(3);
  const lena = words.followUpDue.title("Lena Hartmann");
  await within(panel).findByText(lena);
  fireEvent.click(within(rowOf(panel, lena)).getByRole("button", { name: words.markRead }));
  await within(rowOf(panel, lena)).findByRole("button", { name: words.markUnread });

  const dismiss = within(rowOf(panel, lena)).getByRole("button", { name: words.dismiss });
  dismiss.focus();
  fireEvent.click(dismiss);

  await waitFor(() => expect(within(panel).queryByText(lena)).toBeNull());
  expect(stateWrites().at(-1)).toMatchObject({ dismissed: true });
  expect(stateWrites().at(-1)).not.toHaveProperty("read");
  expect(within(panel).getByRole("radio", { name: words.all(2) })).toBeDefined();
  expect(document.activeElement).toBe(within(panel).getByRole("link", { name: named(words.followUpDue.title("Amit Levi")) }));
  const toast = await screen.findByText(words.dismissed);

  fireEvent.click(within(toast.closest("[data-sonner-toast]") as HTMLElement).getByRole("button", { name: copy.app.undo.button }));

  expect(await within(panel).findByText(lena)).toBeDefined();
  expect(stateWrites().at(-1)).toMatchObject({ items: [{ key: expect.stringContaining("followUpDue:contacts:") }], dismissed: false });
  expect(within(rowOf(panel, lena)).getByRole("button", { name: words.markUnread })).toBeDefined();
  expect(within(panel).getByRole("radio", { name: words.unreadTab(2) })).toBeDefined();
});

test("It Happened takes the row out with a toast that says it happened, and its Undo brings the row back with focus on it", async () => {
  const lena = contact(1, "Lena Hartmann");
  const earlier = new Date(Date.now() - 2 * dayMs).toISOString();
  const passed = interaction(11, { occurredAt: new Date(Date.now() - hourMs).toISOString(), contacts: [lena.id], kind: "meeting" }, earlier);
  serveRecords({ contacts: [lena], interactions: [passed] });
  const panel = await openInboxOnContacts(1);
  const meetingName = copy.records.interactions.name("meeting", "outgoing", ["Lena Hartmann"]);
  const asked = words.planned.happened(meetingName);
  await within(panel).findByText(asked);

  const happened = within(rowOf(panel, asked)).getByRole("button", { name: words.itHappened });
  happened.focus();
  fireEvent.click(happened);

  await waitFor(() => expect(within(panel).queryByText(asked)).toBeNull());
  const toast = await screen.findByText(words.planned.markedHappened(meetingName));
  const undo = within(toast.closest("[data-sonner-toast]") as HTMLElement).getByRole("button", { name: copy.app.undo.button });
  undo.focus();
  fireEvent.click(undo);

  expect(await within(panel).findByText(asked)).toBeDefined();
  expect(stateWrites().at(-1)).toMatchObject({ items: [{ key: `planned:${passed.id}` }], dismissed: false });
  await waitFor(() => expect(document.activeElement).toBe(within(panel).getByRole("link", { name: named(asked) })));
});

test("after the last row of a list leaves, focus goes to the row before it, then to the tabs", async () => {
  serveRecords({ contacts: [dueContact(1, "Lena Hartmann"), dueContact(2, "Amit Levi")] });
  const panel = await openInboxOnContacts(2);
  fireEvent.click(await within(panel).findByRole("radio", { name: words.unreadTab(2) }));
  const last = rows(panel).at(-1) as HTMLElement;
  const first = rows(panel)[0] as HTMLElement;
  const read = within(last).getByRole("button", { name: words.markRead });
  read.focus();
  fireEvent.click(read);

  await waitFor(() => expect(rows(panel)).toHaveLength(1));
  expect(document.activeElement).toBe(within(first).getByRole("link"));

  const dismiss = within(first).getByRole("button", { name: words.dismiss });
  dismiss.focus();
  fireEvent.click(dismiss);

  await waitFor(() => expect(rows(panel)).toHaveLength(0));
  expect(document.activeElement).toBe(within(panel).getByRole("radio", { name: words.unreadTab(0) }));
});

function intercept(url: string, answer: () => Response) {
  const served = globalThis.fetch;
  const calls = vi.fn(async (called: string, init?: RequestInit) => (called === url ? answer() : served(called, init)));
  vi.stubGlobal("fetch", calls);
  return () => calls.mock.calls.filter(([called]) => called === url).length;
}

test("Tab goes from a row's link to Dismiss and its read toggle, then on to the next row", async () => {
  serveRecords({ contacts: [dueContact(1, "Lena Hartmann"), dueContact(2, "Amit Levi")] });
  const panel = await openInboxOnContacts(2);
  await within(panel).findByText(words.followUpDue.title("Lena Hartmann"));

  const list = panel.querySelector("ul") as HTMLElement;
  const order = [...list.querySelectorAll<HTMLElement>("a[href], button:not([disabled])")].map(controlName);
  expect(order).toEqual(["A", words.dismiss, words.markRead, "A", words.dismiss, words.markRead]);
  expect(list.querySelector("a button, a a")).toBeNull();
});

test("after a read change, Ctrl+Z still asks the server to undo its last change, and no toast offers Undo", async () => {
  serveRecords({ contacts: [dueContact(1, "Lena Hartmann")] });
  const undone = intercept("/api/changes/undo-latest", () => Response.json({ undone: { id: "c1", label: "Name changed" } }));
  const panel = await openInboxOnContacts(1);
  const lena = words.followUpDue.title("Lena Hartmann");
  await within(panel).findByText(lena);
  const read = within(rowOf(panel, lena)).getByRole("button", { name: words.markRead });

  fireEvent.click(read);
  await within(rowOf(panel, lena)).findByRole("button", { name: words.markUnread });
  expect(screen.queryByRole("button", { name: copy.app.undo.button })).toBeNull();

  fireEvent.keyDown(within(rowOf(panel, lena)).getByRole("button", { name: words.markUnread }), { key: "z", ctrlKey: true });

  await waitFor(() => expect(undone()).toBe(1));
  expect(stateWrites()).toHaveLength(1);
});

test("a failed change keeps the list as the server has it and says what failed", async () => {
  serveRecords({ contacts: [dueContact(1, "Lena Hartmann")] });
  intercept("/api/notifications/state", () => Response.json({ message: "Nope." }, { status: 400 }));
  const panel = await openInboxOnContacts(1);
  const lena = words.followUpDue.title("Lena Hartmann");
  await within(panel).findByText(lena);

  fireEvent.click(within(rowOf(panel, lena)).getByRole("button", { name: words.dismiss }));

  expect(await screen.findByText(named(words.dismissError))).toBeDefined();
  expect(within(panel).getByText(lena)).toBeDefined();
  expect(screen.queryByText(words.dismissed)).toBeNull();
  expect(screen.getByRole("button", { name: words.named(1) })).toBeDefined();
});

test("an Undo the server could not carry out says so", async () => {
  serveRecords({ contacts: [dueContact(1, "Lena Hartmann"), dueContact(2, "Amit Levi")] });
  const panel = await openInboxOnContacts(2);
  const lena = words.followUpDue.title("Lena Hartmann");
  await within(panel).findByText(lena);
  fireEvent.click(within(rowOf(panel, lena)).getByRole("button", { name: words.dismiss }));
  const toast = await screen.findByText(words.dismissed);
  const served = globalThis.fetch;
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    if (url !== "/api/notifications/state") return served(url, init);
    await served(url, { ...init, body: JSON.stringify({ ...JSON.parse(String(init?.body)), items: [{ key: "gone", cause: "gone" }] }) });
    return served(`/api/notifications?timeZone=UTC`).then(async (answer) => Response.json({ data: await answer.json(), change: null, marked: [] }));
  });

  fireEvent.click(within(toast.closest("[data-sonner-toast]") as HTMLElement).getByRole("button", { name: copy.app.undo.button }));

  expect(await screen.findByText(named(copy.app.undo.error))).toBeDefined();
  expect(within(panel).queryByText(lena)).toBeNull();
});

test("a dismiss the server skipped keeps its row and says nothing was dismissed", async () => {
  serveRecords({ contacts: [dueContact(1, "Lena Hartmann")] });
  const panel = await openInboxOnContacts(1);
  const lena = words.followUpDue.title("Lena Hartmann");
  await within(panel).findByText(lena);
  const served = globalThis.fetch;
  let posted = 0;
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    if (url !== "/api/notifications/state") return served(url, init);
    posted += 1;
    return served(`/api/notifications?timeZone=UTC`).then(async (answer) => Response.json({ data: await answer.json(), change: null, marked: [] }));
  });

  fireEvent.click(within(rowOf(panel, lena)).getByRole("button", { name: words.dismiss }));

  await waitFor(() => expect(posted).toBe(1));
  await new Promise((resolve) => setTimeout(resolve, 50));
  expect(within(panel).getByText(lena)).toBeDefined();
  expect(screen.queryByText(words.dismissed)).toBeNull();
});

test("the Unread tab reads unread ones again after a change, and a row read there leaves at once", async () => {
  serveRecords({ contacts: [dueContact(1, "Lena Hartmann"), dueContact(2, "Amit Levi")] });
  const served = globalThis.fetch;
  const calls = vi.fn((url: string, init?: RequestInit) => served(url, init));
  vi.stubGlobal("fetch", calls);
  const unreadReads = () => calls.mock.calls.filter(([url]) => url.startsWith("/api/notifications?") && url.includes("unread=true")).length;
  const panel = await openInboxOnContacts(2);
  fireEvent.click(await within(panel).findByRole("radio", { name: words.unreadTab(2) }));
  const lena = words.followUpDue.title("Lena Hartmann");
  await within(panel).findByText(lena);
  const before = unreadReads();

  fireEvent.click(within(rowOf(panel, lena)).getByRole("button", { name: words.markRead }));

  await waitFor(() => expect(within(panel).queryByText(lena)).toBeNull());
  await waitFor(() => expect(unreadReads()).toBeGreaterThan(before));
  expect(rows(panel)).toHaveLength(1);
});

test("a status by the bell says the unread count when a Notification arrives, not on load nor when the user's own action raises it", async () => {
  serveRecords({ contacts: [dueContact(1, "Lena Hartmann")] });
  const panel = await openInboxOnContacts(1);
  const lena = words.followUpDue.title("Lena Hartmann");
  await within(panel).findByText(lena);
  const said = () => document.querySelector('[data-slot="notifications-said"][aria-live="polite"]')?.textContent;
  expect(said()).toBe("");

  fireEvent.click(within(rowOf(panel, lena)).getByRole("button", { name: words.markRead }));
  await screen.findByRole("button", { name: words.named(0) });
  fireEvent.click(await within(rowOf(panel, lena)).findByRole("button", { name: words.markUnread }));
  await screen.findByRole("button", { name: words.named(1) });
  fireEvent.click(within(rowOf(panel, lena)).getByRole("button", { name: words.dismiss }));
  const toast = await screen.findByText(words.dismissed);
  fireEvent.click(within(toast.closest("[data-sonner-toast]") as HTMLElement).getByRole("button", { name: copy.app.undo.button }));
  await screen.findByRole("button", { name: words.named(1) });
  expect(said()).toBe("");

  api.records.contacts?.push(dueContact(2, "Amit Levi"));
  focusManager.setFocused(false);
  focusManager.setFocused(true);

  await waitFor(() => expect(said()).toBe(words.named(2)));
});

test("the digest opens the Dashboard, closes the inbox and marks it read, and its detail may take two lines", async () => {
  serveRecords({ contacts: [dueContact(1, "Lena Hartmann")] }, { notifyDigest: true, digestTime: "00:00" });
  const panel = await openInboxOnContacts(2);
  const digest = await within(panel).findByRole("link", { name: named(words.digest.title) });
  expect(digest.getAttribute("href")).toBe("/");
  expect(digest.querySelector('[data-slot="notification-kind"]')?.textContent).toBe(words.digest.kind);
  expect(digest.querySelector('[data-slot="notification-detail"]')?.classList.contains("line-clamp-2")).toBe(true);

  fireEvent.click(digest);

  expect(await screen.findByRole("heading", { level: 1, name: copy.app.nav.dashboard })).toBeDefined();
  await waitFor(() => expect(screen.queryByRole("dialog", { name: words.title })).toBeNull());
  await waitFor(() => expect(stateWrites().at(-1)).toMatchObject({ items: [{ key: "digest" }], read: true }));
  expect(await screen.findByRole("button", { name: words.named(1) })).toBeDefined();
});

const actionOrder = (row: HTMLElement) => within(row).getAllByRole("button").map(controlName);

test("on desktop a row shows Dismiss, then its read toggle, each described by the row's title", async () => {
  serveRecords({ contacts: [dueContact(1, "Lena Hartmann")] });
  const panel = await openInboxOnContacts(1);
  const lena = words.followUpDue.title("Lena Hartmann");
  await within(panel).findByText(lena);

  expect(actionOrder(rowOf(panel, lena))).toEqual([words.dismiss, words.markRead]);
  const title = within(rowOf(panel, lena)).getByText(lena);
  for (const action of within(rowOf(panel, lena)).getAllByRole("button")) expect(action.getAttribute("aria-describedby")).toBe(title.id);
});

test("on a phone a row shows Dismiss, then its read toggle, and a digest's wrapped detail is clamped to the row and opens the Dashboard", async () => {
  serveRecords({ contacts: [dueContact(1, "Lena Hartmann")] }, { notifyDigest: true, digestTime: "00:00" });
  window.innerWidth = 360;
  const sheet = await openInboxOnContacts(2);
  const lena = words.followUpDue.title("Lena Hartmann");
  await within(sheet).findByText(lena);

  expect(actionOrder(rowOf(sheet, lena))).toEqual([words.dismiss, words.markRead]);
  expect(rowOf(sheet, words.digest.title).querySelector('[data-slot="notification-detail"]')?.classList.contains("line-clamp-2")).toBe(true);
  expect(rowOf(sheet, words.digest.title).querySelector('[data-slot="notification-kind"]')?.textContent).toBe(words.digest.kind);
  expect(within(sheet).getByRole("link", { name: words.notificationSettings })).toBeDefined();

  fireEvent.click(within(sheet).getByRole("link", { name: named(words.digest.title) }));

  expect(await screen.findByRole("heading", { level: 1, name: copy.app.nav.dashboard })).toBeDefined();
  await waitFor(() => expect(screen.queryByRole("dialog", { name: words.title })).toBeNull());
});

const drag = (row: HTMLElement, from: Element, moves: [number, number][]) => {
  Object.defineProperty(row, "offsetWidth", { configurable: true, value: 360 });
  const at = ([x, y]: [number, number]) => ({ pointerId: 1, isPrimary: true, clientX: 200 + x, clientY: 40 + y });
  fireEvent.pointerDown(from, at([0, 0]));
  for (const move of moves) fireEvent.pointerMove(from, at(move));
  fireEvent.pointerUp(from, at(moves.at(-1) ?? [0, 0]));
};

const swipe = (row: HTMLElement, by: number) => {
  const press = row.firstElementChild as HTMLElement;
  drag(row, press, [
    [by / 2, 1],
    [by, 1],
  ]);
  fireEvent.click(press);
};

test("on a phone a row swiped right is marked read and stays open, and one swiped left is dismissed with Undo", async () => {
  serveRecords({ contacts: [dueContact(1, "Lena Hartmann")] });
  window.innerWidth = 360;
  const sheet = await openInboxOnContacts(1);
  const lena = words.followUpDue.title("Lena Hartmann");
  await within(sheet).findByText(lena);

  swipe(rowOf(sheet, lena), 300);
  expect(await within(rowOf(sheet, lena)).findByRole("button", { name: words.markUnread })).toBeDefined();
  expect(screen.getByRole("dialog", { name: words.title })).toBeDefined();
  expect(stateWrites().at(-1)).toMatchObject({ read: true });

  swipe(rowOf(sheet, lena), -300);
  await waitFor(() => expect(stateWrites().at(-1)).toMatchObject({ dismissed: true }));
  expect(await screen.findByText(words.dismissed)).toBeDefined();
});

test("on a phone a short swipe, a vertical drag and a drag from a row's buttons do nothing, and a passed planned row has nothing to swipe left to", async () => {
  const lena = contact(1, "Lena Hartmann");
  const passed = interaction(11, { occurredAt: new Date(Date.now() - hourMs).toISOString(), contacts: [lena.id], kind: "meeting" }, new Date(Date.now() - 2 * dayMs).toISOString());
  serveRecords({ contacts: [lena, dueContact(2, "Mara Lind")], interactions: [passed] });
  window.innerWidth = 360;
  const sheet = await openInboxOnContacts(2);
  const mara = words.followUpDue.title("Mara Lind");
  await within(sheet).findByText(mara);
  const row = rowOf(sheet, mara);

  swipe(row, 60);
  drag(row, row.firstElementChild as HTMLElement, [
    [8, 30],
    [300, 30],
  ]);
  drag(row, within(row).getByRole("button", { name: words.dismiss }), [
    [-150, 0],
    [-300, 0],
  ]);
  swipe(rowOf(sheet, words.planned.happened(copy.records.interactions.name("meeting", "outgoing", ["Lena Hartmann"]))), -300);
  await act(async () => {});

  expect(stateWrites()).toEqual([]);
  expect(screen.getByRole("dialog", { name: words.title })).toBeDefined();
});

test("on desktop a row does not swipe", async () => {
  serveRecords({ contacts: [dueContact(1, "Lena Hartmann")] });
  const panel = await openInboxOnContacts(1);
  const lena = words.followUpDue.title("Lena Hartmann");
  await within(panel).findByText(lena);

  drag(rowOf(panel, lena), rowOf(panel, lena).firstElementChild as HTMLElement, [
    [150, 1],
    [300, 1],
  ]);
  await act(async () => {});

  expect(stateWrites()).toEqual([]);
  expect(rowOf(panel, lena).querySelector('[data-slot="notification-swipe"]')).toBeNull();
});

test("the popover keeps the tallest height it reached while open", async () => {
  const observed: ((entries: ResizeObserverEntry[]) => void)[] = [];
  const Observer = window.ResizeObserver;
  window.ResizeObserver = class {
    constructor(callback: (entries: ResizeObserverEntry[]) => void) {
      observed.push(callback);
    }
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
  try {
    serveRecords({ contacts: [dueContact(1, "Lena Hartmann"), dueContact(2, "Amit Levi")] });
    const panel = await openInboxOnContacts(2);
    await within(panel).findByText(words.followUpDue.title("Lena Hartmann"));
    let height = 420;
    panel.getBoundingClientRect = () => new DOMRect(0, 0, 0, height);
    const resized = () => {
      for (const callback of observed) callback([]);
    };

    resized();
    expect(panel.style.getPropertyValue("--held-height")).toBe("420px");

    height = 300;
    fireEvent.click(within(panel).getByRole("radio", { name: words.unreadTab(2) }));
    resized();
    expect(panel.style.getPropertyValue("--held-height")).toBe("420px");
  } finally {
    window.ResizeObserver = Observer;
  }
});

test("Dismiss All dismisses every Notification with one Undo that brings back only those, and waits for something to dismiss", async () => {
  serveRecords({ contacts: [dueContact(1, "Lena Hartmann"), dueContact(2, "Amit Levi"), dueContact(3, "Noa Cohen")] });
  const panel = await openInboxOnContacts(3);
  const noa = words.followUpDue.title("Noa Cohen");
  await within(panel).findByText(noa);
  fireEvent.click(within(rowOf(panel, noa)).getByRole("button", { name: words.dismiss }));
  await waitFor(() => expect(rows(panel)).toHaveLength(2));
  const dismissAll = within(panel).getByRole("button", { name: words.dismissAll });
  expect(dismissAll.getAttribute("aria-disabled")).toBeNull();
  dismissAll.focus();

  fireEvent.click(dismissAll);

  expect(await within(panel).findByText(words.empty.title)).toBeDefined();
  expect(stateWrites().at(-1)).toMatchObject({ all: true, dismissed: true });
  expect(dismissAll.getAttribute("aria-disabled")).toBe("true");
  expect(document.activeElement).toBe(dismissAll);
  expect(screen.getByRole("button", { name: words.named(0) })).toBeDefined();
  fireEvent.click(dismissAll);
  expect(stateWrites()).toHaveLength(2);
  const toast = await screen.findByText(words.dismissedAll(2));

  fireEvent.click(within(toast.closest("[data-sonner-toast]") as HTMLElement).getByRole("button", { name: copy.app.undo.button }));

  await waitFor(() => expect(rows(panel)).toHaveLength(2));
  expect(stateWrites().at(-1)).toMatchObject({ dismissed: false, items: [{ key: expect.any(String) }, { key: expect.any(String) }] });
  expect(within(panel).queryByText(noa)).toBeNull();
  expect(within(panel).getByRole("radio", { name: words.all(2) })).toBeDefined();
});

test("a list read already on its way when a change lands does not bring the dismissed rows back", async () => {
  serveRecords({ contacts: [dueContact(1, "Lena Hartmann"), dueContact(2, "Amit Levi")] });
  const panel = await openInboxOnContacts(2);
  await within(panel).findByText(words.followUpDue.title("Lena Hartmann"));
  const served = globalThis.fetch;
  let release = () => {};
  let held = false;
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    if (held || !url.startsWith("/api/notifications?") || url.includes("unread=true")) return served(url, init);
    held = true;
    const before = await (await served(url, init)).json();
    await new Promise<void>((resolve) => {
      release = resolve;
    });
    return Response.json(before);
  });
  focusManager.setFocused(false);
  focusManager.setFocused(true);
  await waitFor(() => expect(held).toBe(true));

  fireEvent.click(within(panel).getByRole("button", { name: words.dismissAll }));
  expect(await within(panel).findByText(words.empty.title)).toBeDefined();
  release();

  await new Promise((resolve) => setTimeout(resolve, 50));
  expect(rows(panel)).toHaveLength(0);
  expect(screen.getByRole("button", { name: words.named(0) })).toBeDefined();
});

function answerStateWith(change: (body: { items?: unknown[] }) => object) {
  const served = globalThis.fetch;
  vi.stubGlobal("fetch", (url: string, init?: RequestInit) => {
    if (url !== "/api/notifications/state") return served(url, init);
    return served(url, { ...init, body: JSON.stringify(change(JSON.parse(String(init?.body)))) });
  });
}

test("a Dismiss All Undo that brings back fewer than it dismissed says how many it could not restore", async () => {
  serveRecords({ contacts: [dueContact(1, "Lena Hartmann"), dueContact(2, "Amit Levi")] });
  const panel = await openInboxOnContacts(2);
  await within(panel).findByText(words.followUpDue.title("Lena Hartmann"));
  fireEvent.click(within(panel).getByRole("button", { name: words.dismissAll }));
  const toast = await screen.findByText(words.dismissedAll(2));
  answerStateWith((body) => ({ ...body, items: body.items?.slice(0, 1) }));

  fireEvent.click(within(toast.closest("[data-sonner-toast]") as HTMLElement).getByRole("button", { name: copy.app.undo.button }));

  expect(await screen.findByText(named(words.notRestored(1)))).toBeDefined();
  expect(screen.queryByText(named(copy.app.undo.error))).toBeNull();
  expect(rows(panel)).toHaveLength(1);
});

test("a Dismiss All Undo that brings back none says the undo failed", async () => {
  serveRecords({ contacts: [dueContact(1, "Lena Hartmann"), dueContact(2, "Amit Levi")] });
  const panel = await openInboxOnContacts(2);
  await within(panel).findByText(words.followUpDue.title("Lena Hartmann"));
  fireEvent.click(within(panel).getByRole("button", { name: words.dismissAll }));
  const toast = await screen.findByText(words.dismissedAll(2));
  answerStateWith((body) => ({ ...body, items: [] }));

  fireEvent.click(within(toast.closest("[data-sonner-toast]") as HTMLElement).getByRole("button", { name: copy.app.undo.button }));

  expect(await screen.findByText(named(copy.app.undo.error))).toBeDefined();
  expect(rows(panel)).toHaveLength(0);
});

test("a dismiss the server skipped on the Unread tab, of a row the All list does not reach, shows no dismissed toast", async () => {
  const listed = followUpDue(1, "Lena Hartmann", true);
  const beyond = followUpDue(2, "Amit Levi", false);
  const all = listOf([listed], { total: 101, unread: 1 });
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      if (url === "/api/notifications/state") return Response.json({ data: all, change: null, marked: [] });
      if (!url.startsWith("/api/notifications?")) return answerEmpty(url);
      return Response.json(url.includes("unread=true") ? listOf([beyond], { total: 101, unread: 1 }) : all);
    }),
  );
  await renderShell();
  const panel = await openInbox(1);
  fireEvent.click(await within(panel).findByRole("radio", { name: words.unreadTab(1) }));
  const amit = words.followUpDue.title("Amit Levi");
  await within(panel).findByText(amit);

  fireEvent.click(within(rowOf(panel, amit)).getByRole("button", { name: words.dismiss }));

  await new Promise((resolve) => setTimeout(resolve, 50));
  expect(screen.queryByText(words.dismissed)).toBeNull();
});

test("Mark All Read offers Undo, which marks unread again only the ones it marked, outside Ctrl+Z's history", async () => {
  serveRecords({ contacts: [dueContact(1, "Lena Hartmann"), dueContact(2, "Amit Levi"), dueContact(3, "Noa Cohen")] });
  const undone = intercept("/api/changes/undo-latest", () => Response.json({ undone: { id: "c1", label: "Name changed" } }));
  const panel = await openInboxOnContacts(3);
  const lena = words.followUpDue.title("Lena Hartmann");
  await within(panel).findByText(lena);
  fireEvent.click(within(rowOf(panel, lena)).getByRole("button", { name: words.markRead }));
  await screen.findByRole("button", { name: words.named(2) });

  fireEvent.click(within(panel).getByRole("button", { name: words.markAllRead }));
  const toast = await screen.findByText(words.markedAllRead(2));
  expect(screen.getByRole("button", { name: words.named(0) })).toBeDefined();

  fireEvent.click(within(toast.closest("[data-sonner-toast]") as HTMLElement).getByRole("button", { name: copy.app.undo.button }));

  expect(await screen.findByRole("button", { name: words.named(2) })).toBeDefined();
  expect(stateWrites().at(-1)).toMatchObject({ read: false, items: [{ key: expect.any(String) }, { key: expect.any(String) }] });
  expect(within(rowOf(panel, lena)).getByRole("button", { name: words.markUnread })).toBeDefined();
  expect(undone()).toBe(0);
});

test("Ctrl+Z while a dismiss's Undo toast shows runs that Undo and nothing else, then works on the history again", async () => {
  serveRecords({ contacts: [dueContact(1, "Lena Hartmann"), dueContact(2, "Amit Levi")] });
  const undone = intercept("/api/changes/undo-latest", () => Response.json({ undone: { id: "c1", label: "Name changed" } }));
  const panel = await openInboxOnContacts(2);
  const lena = words.followUpDue.title("Lena Hartmann");
  await within(panel).findByText(lena);
  fireEvent.click(within(rowOf(panel, lena)).getByRole("button", { name: words.dismiss }));
  await screen.findByText(words.dismissed);

  fireEvent.keyDown(panel, { key: "z", ctrlKey: true });

  expect(await within(panel).findByText(lena)).toBeDefined();
  expect(stateWrites().at(-1)).toMatchObject({ dismissed: false });
  expect(undone()).toBe(0);
  await waitFor(() => expect(screen.queryByText(words.dismissed)).toBeNull());

  fireEvent.keyDown(panel, { key: "z", ctrlKey: true });

  await waitFor(() => expect(undone()).toBe(1));
  expect(stateWrites()).toHaveLength(2);
});

test("Dismiss hides the row and updates counts before the server answers, and puts it back if the write fails", async () => {
  serveRecords({ contacts: [dueContact(1, "Lena Hartmann"), dueContact(2, "Amit Levi")] });
  let settle: (response: Response) => void = () => {};
  const pending = new Promise<Response>((resolve) => {
    settle = resolve;
  });
  const fetchRest = globalThis.fetch;
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => (url === "/api/notifications/state" ? pending : fetchRest(url, init)));

  const panel = await openInboxOnContacts(2);
  const lena = words.followUpDue.title("Lena Hartmann");
  await within(panel).findByText(lena);

  fireEvent.click(within(rowOf(panel, lena)).getByRole("button", { name: words.dismiss }));

  await waitFor(() => expect(within(panel).queryByText(lena)).toBeNull());
  expect(within(panel).getByRole("radio", { name: words.all(1) })).toBeDefined();
  expect(within(panel).getByRole("radio", { name: words.unreadTab(1) })).toBeDefined();

  settle(Response.json({ message: copy.common.unexpectedError }, { status: 500 }));
  expect(await within(panel).findByText(lena)).toBeDefined();
  expect(within(panel).getByRole("radio", { name: words.all(2) })).toBeDefined();
});
