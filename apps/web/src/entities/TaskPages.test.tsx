import { changeToast, contactType, copy, doneFieldOf, emptyEntityValues, type EntityRecord, fieldTextLimits, type Option, optionLists, reminderStates, starterViews } from "@nextrole/shared";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, onTestFinished, test, vi } from "vitest";
import { dragByKeys, mouseDrag, stubColumnHeight } from "../components/kanban-fixtures";
import { testCustomField } from "../custom-fields/fake-api";
import { fakeOptionListsApi, testId } from "../option-lists/fake-api";
import { fakeViewsApi, testView } from "../views/fake-api";
import { api, backend, elsewhere, json, loadedRows, openAddress, pickOption, resetPage, serve, setupApplications, titles, toastOf, typeInto, watchUndo } from "./entity-pages-fixtures";
import { testRecord } from "./fake-api";
import { dayTimeText } from "./fields/cells";

const words = copy.records.tasks;
const taskSaid = (kind: "done" | "reopened", n?: number) => changeToast({ kind, thing: copy.terms.task, n }) as string;
const day = (date: string) => ({ at: `${date}T00:00:00.000Z`, timed: false, repeat: "never", days: [], anchor: null });
const todoState = starterViews.find((view) => view.entityType === "tasks")?.state;
const todo = testView(1, { entityType: "tasks", name: copy.lists.views.todo, ...(todoState && { state: todoState }) });

function serveTasks(more: EntityRecord[] = []) {
  const lists = fakeOptionListsApi(optionLists, {});
  serve({
    records: {
      tasks: [
        testRecord(1, { title: "Send the portfolio", day: day("2026-12-09"), state: "open", notes: null }),
        testRecord(2, { title: "Book the mock interview", day: day("2026-12-01"), state: "open", notes: null }),
        testRecord(3, { title: "Thank Dana", day: day("2026-12-02"), state: "done", notes: null }),
        ...more,
      ],
    },
    fallback: fakeViewsApi([todo], lists.fetch).fetch,
    lists: lists.lists,
  });
}

beforeEach(() => serveTasks());

afterEach(resetPage);

test("Tasks opens on All in To Do order, open Tasks earliest day first and done ones last, a done one ticked with its title faint and struck; To Do is the second tab", async () => {
  await openAddress("/tasks");
  await screen.findByRole("heading", { level: 1, name: copy.terms.task.title.many });
  await loadedRows();

  const tabs = within(screen.getByRole("tablist", { name: copy.lists.views.tabs })).getAllByRole("tab");
  expect(tabs).toEqual([screen.getByRole("tab", { name: copy.lists.views.all }), screen.getByRole("tab", { name: copy.lists.views.todo })]);
  expect(tabs[0]?.getAttribute("aria-selected")).toBe("true");
  await waitFor(() => expect(titles()).toEqual(["Book the mock interview", "Send the portfolio", "Thank Dana"]));
  expect(tickOf("Thank Dana").getAttribute("aria-checked")).toBe("true");
  expect(screen.getByRole("link", { name: "Thank Dana" }).className).toMatch(/line-through.*text-faint|text-faint.*line-through/);
  expect(screen.getByRole("link", { name: "Send the portfolio" }).className).not.toContain("line-through");
});

test("a New Task's Due card takes a day, a time and a Repeat, and Save sends them with the title in one write", async () => {
  await openAddress("/tasks/new");
  await screen.findByRole("heading", { level: 1, name: copy.records.page.new(copy.terms.task) });

  fireEvent.change(screen.getByRole("textbox", { name: words.title }), { target: { value: "Call Acme" } });
  fireEvent.click(screen.getByRole("switch", { name: words.day }));
  const date = await screen.findByLabelText(copy.records.notes.date);
  act(() => date.focus());
  fireEvent.change(date, { target: { value: "2026-12-03" } });
  fireEvent.keyDown(date, { key: "Enter" });
  fireEvent.click(screen.getByRole("button", { name: new RegExp(`^${copy.records.notes.repeat}`) }));
  const repeat = screen.getByRole("radiogroup", { name: copy.records.notes.repeat });
  const daily = within(repeat).getByRole("radio", { name: copy.optionLists.fixed.repeats.daily });
  fireEvent.click(daily);
  await waitFor(() => expect(daily.getAttribute("aria-checked")).toBe("true"));
  fireEvent.click(screen.getByRole("button", { name: copy.common.save }));

  const posts = () => api.writes.filter((write) => write.method === "POST" && write.url === "/api/entities/tasks");
  await waitFor(() => expect(posts()).toHaveLength(1));
  expect(posts()[0]?.body).toMatchObject({ title: "Call Acme", day: { timed: false, repeat: "daily" } });
});

const undoCalls = () => api.fetch.mock.calls.map(([url]) => String(url)).filter((url) => /^\/api\/changes\/.+\/undo$/.test(url));

const tickOf = (title: string) => screen.getByRole("checkbox", { name: title });

test("in All a row's round tick marks its Task done in one write without opening it; the row stays in its place, shown done, and Undo is on the toast", async () => {
  await openAddress("/tasks");
  await loadedRows();
  const tick = await waitFor(() => tickOf("Send the portfolio"));
  expect(tick.getAttribute("aria-checked")).toBe("false");
  expect(tick.tabIndex).toBe(0);

  fireEvent.click(tick);

  const patches = () => api.writes.filter((write) => write.method === "PATCH");
  await waitFor(() => expect(patches()).toEqual([{ method: "PATCH", url: `/api/entities/tasks/${testId(1)}`, body: { state: "done" } }]));
  expect(window.location.pathname).toBe("/tasks");
  const toast = toastOf(await screen.findByText(taskSaid("done")));
  await waitFor(() => expect(screen.getByRole("link", { name: "Send the portfolio" }).className).toContain("line-through"));
  await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
  expect(titles()).toEqual(["Book the mock interview", "Send the portfolio", "Thank Dana"]);
  expect(tickOf("Send the portfolio").getAttribute("aria-checked")).toBe("true");
  fireEvent.click(within(toast).getByRole("button", { name: copy.common.undo }));
  await waitFor(() => expect(undoCalls()).toHaveLength(1));
  expect(patches()).toHaveLength(1);
});

test("in To Do a ticked row leaves with an Undo toast", async () => {
  await openAddress("/tasks");
  await loadedRows();
  fireEvent.click(screen.getByRole("tab", { name: copy.lists.views.todo }));
  await waitFor(() => expect(titles()).toEqual(["Book the mock interview", "Send the portfolio"]));

  fireEvent.click(tickOf("Send the portfolio"));

  const toast = toastOf(await screen.findByText(taskSaid("done")));
  await waitFor(() => expect(titles()).toEqual(["Book the mock interview"]));
  fireEvent.click(within(toast).getByRole("button", { name: copy.common.undo }));
  await waitFor(() => expect(undoCalls()).toHaveLength(1));
});

async function openBoard() {
  const restore = stubColumnHeight();
  onTestFinished(restore);
  await openAddress("/tasks?type=kanban");
  await waitFor(() => expect(document.querySelector("[data-slot=kanban-card]")).not.toBeNull());
}

const boardColumn = (name: string) =>
  [...document.querySelectorAll<HTMLElement>("[data-slot=kanban-column]")].find((column) => column.querySelector("[data-slot=kanban-head]")?.textContent?.startsWith(name)) as HTMLElement;

const cardTitles = (name: string) => [...boardColumn(name).querySelectorAll("[data-slot=kanban-card]")].map((card) => card.querySelector(".text-row-title")?.textContent);

test("Tasks show as a board by Status, Open then Done, each card led by its tick, which sits outside the card's link", async () => {
  await openBoard();

  const columns = [...document.querySelectorAll("[data-slot=kanban-head]")].map((head) => head.textContent?.replace(/\d+$/, ""));
  expect(columns).toEqual(reminderStates.values.map((entry) => entry.label));
  expect(cardTitles("Open")).toEqual(["Book the mock interview", "Send the portfolio"]);
  expect(cardTitles("Done")).toEqual(["Thank Dana"]);
  const done = tickOf("Thank Dana");
  expect(done.getAttribute("aria-checked")).toBe("true");
  expect(done.closest("a")).toBeNull();
  expect(boardColumn("Done").contains(done)).toBe(true);
  expect(tickOf("Send the portfolio").getAttribute("aria-checked")).toBe("false");
});

test("a press on a card's tick never starts a drag or opens the Task; a click ticks it in one write", async () => {
  await openBoard();
  const tick = tickOf("Send the portfolio");

  await mouseDrag(tick, 10, 310);
  expect(api.writes.filter((write) => write.method === "PATCH")).toEqual([]);
  expect(window.location.pathname).toBe("/tasks");

  fireEvent.click(tick);
  await waitFor(() => expect(api.writes.filter((write) => write.method === "PATCH")).toEqual([{ method: "PATCH", url: `/api/entities/tasks/${testId(1)}`, body: { state: "done" } }]));
  expect(window.location.pathname).toBe("/tasks");
  await screen.findByText(taskSaid("done"));
});

test("a card moved from Open to Done is one write of Done, its toast says the Task is done, and its Undo takes back that change by its id", async () => {
  await openBoard();
  const watched = watchUndo();

  await dragByKeys(within(boardColumn("Open")).getByRole("link", { name: /^Send the portfolio/ }), ["Space", "ArrowRight", "Space"]);

  await waitFor(() => expect(api.writes.filter((write) => write.method === "PATCH")).toEqual([{ method: "PATCH", url: `/api/entities/tasks/${testId(1)}`, body: { state: "done" } }]));
  expect(cardTitles("Done")).toContain("Send the portfolio");
  const toast = toastOf(await screen.findByText(taskSaid("done")));
  fireEvent.click(within(toast).getByRole("button", { name: copy.common.undo }));
  await waitFor(() => expect(watched.undone).toEqual(watched.written));
  expect(watched.written).toHaveLength(1);
});

test("a repeating Task moved to Done goes through Done: one write moves its Due to the next date and keeps it open, and the toast says when it is next", async () => {
  onFriday();
  serveTasks([boards]);
  await openBoard();

  await dragByKeys(within(boardColumn("Open")).getByRole("link", { name: /^Check the job boards/ }), ["Space", "ArrowRight", "Space"]);

  const next = repeating("2026-12-12", "daily");
  await waitFor(() => expect(api.writes.filter((write) => write.method === "PATCH")).toEqual([{ method: "PATCH", url: `/api/entities/tasks/${testId(4)}`, body: { day: next, state: "open" } }]));
  const toast = toastOf(await screen.findByText(taskSaid("done")));
  expect(within(toast).getByText(copy.fields.reminder.next(dayTimeText({ at: next.at, timed: false }, "2026-12-11") ?? ""))).toBeDefined();
  await waitFor(() => expect(cardTitles("Open")).toContain("Check the job boards"));
  expect(cardTitles("Done")).not.toContain("Check the job boards");
});

test("a repeating Task moved to Done on a board keeps its place in Open while the board stays open", async () => {
  onFriday();
  serveTasks([boards, testRecord(5, { title: "Write the cover letter", day: day("2026-12-11"), state: "open", notes: null })]);
  await openBoard();
  const before = cardTitles("Open");

  await dragByKeys(within(boardColumn("Open")).getByRole("link", { name: /^Check the job boards/ }), ["Space", "ArrowRight", "Space"]);

  await screen.findByText(taskSaid("done"));
  await waitFor(() => expect(cardTitles("Open")).toEqual(before));
});

test("New Task in the Done column opens New on Status Done", async () => {
  await openBoard();
  expect(screen.getByRole("link", { name: copy.lists.kanban.newIn(copy.terms.task, "Done") }).getAttribute("href")).toBe("/tasks/new?state=done");
});

test("a New Task asked for with Status Done starts on Done, and Save sends it", async () => {
  await openAddress("/tasks/new?state=done");
  await screen.findByRole("heading", { level: 1, name: copy.records.page.new(copy.terms.task) });
  const done = within(screen.getByRole("radiogroup", { name: words.state })).getByRole("radio", { name: copy.optionLists.fixed.reminderStates.done });
  await waitFor(() => expect(done.getAttribute("aria-checked")).toBe("true"));

  typeInto(words.title, "Filed the expenses");
  const save = screen.getByRole("button", { name: copy.common.save });
  act(() => save.focus());
  fireEvent.click(save);

  const posts = () => api.writes.filter((write) => write.method === "POST" && write.url === "/api/entities/tasks");
  await waitFor(() => expect(posts()).toHaveLength(1));
  expect(posts()[0]?.body).toMatchObject({ title: "Filed the expenses", state: "done" });
});

const pick = (title: string) => fireEvent.click(screen.getByRole("checkbox", { name: copy.common.components.selectRow(title) }));

test("the bulk bar marks picked Tasks done in one write and offers Mark as Open once a done one is picked", async () => {
  await openAddress("/tasks");
  await loadedRows();
  pick("Book the mock interview");
  pick("Send the portfolio");
  const bar = await screen.findByRole("toolbar", { name: copy.lists.bulk.selected(2) });
  expect(within(bar).queryByRole("button", { name: copy.lists.bulk.markOpen })).toBeNull();

  fireEvent.click(within(bar).getByRole("button", { name: copy.lists.bulk.markDone }));

  const patches = () => api.writes.filter((write) => write.method === "PATCH");
  await waitFor(() => expect(patches()).toEqual([{ method: "PATCH", url: "/api/entities/tasks", body: { ids: [testId(2), testId(1)], values: { state: "done" } } }]));
  await waitFor(() => expect(screen.queryByRole("toolbar", { name: copy.lists.bulk.selected(2) })).toBeNull());
  expect(titles()).toEqual(["Book the mock interview", "Send the portfolio", "Thank Dana"]);

  pick("Thank Dana");
  const again = await screen.findByRole("toolbar", { name: copy.lists.bulk.selected(1) });
  expect(within(again).queryByRole("button", { name: copy.lists.bulk.markDone })).toBeNull();
  fireEvent.click(within(again).getByRole("button", { name: copy.lists.bulk.markOpen }));
  await waitFor(() => expect(patches()).toHaveLength(2));
  expect(patches()[1]?.body).toEqual({ ids: [testId(3)], values: { state: "open" } });
  expect(copy.lists.bulk.markOpen).toBe(words.reopen);
});

const repeating = (date: string, repeat: string, more: object = {}) => ({ ...day(date), repeat, ...more });

function onFriday() {
  vi.useFakeTimers({ now: new Date(2026, 11, 11, 12), toFake: ["Date"] });
  onTestFinished(() => {
    vi.useRealTimers();
  });
}

const boards = testRecord(4, { title: "Check the job boards", day: repeating("2026-12-09", "daily"), state: "open", notes: null });

test("a tick on a repeating Task moves its Due to the next date and leaves it open, in one write; the toast says when it is next, and one Undo restores it", async () => {
  onFriday();
  serveTasks([boards]);
  await openAddress("/tasks");
  await loadedRows();

  fireEvent.click(await waitFor(() => tickOf("Check the job boards")));

  const next = repeating("2026-12-12", "daily");
  const patches = () => api.writes.filter((write) => write.method === "PATCH");
  await waitFor(() => expect(patches()).toEqual([{ method: "PATCH", url: `/api/entities/tasks/${testId(4)}`, body: { day: next, state: "open" } }]));
  const toast = toastOf(await screen.findByText(taskSaid("done")));
  expect(within(toast).getByText(copy.fields.reminder.next(dayTimeText({ at: next.at, timed: false }, "2026-12-11") ?? ""))).toBeDefined();
  await waitFor(() => expect(tickOf("Check the job boards").getAttribute("aria-checked")).toBe("false"));
  fireEvent.click(within(toast).getByRole("button", { name: copy.common.undo }));
  await waitFor(() => expect(undoCalls()).toHaveLength(1));
  expect(patches()).toHaveLength(1);
});

test("a tick on a repeating Task stays ticked for a beat once the write answers, then the row shows it open on its next date", async () => {
  onFriday();
  serveTasks([boards]);
  document.documentElement.style.setProperty("--duration-page", "400ms");
  onTestFinished(() => {
    document.documentElement.style.removeProperty("--duration-page");
  });
  await openAddress("/tasks");
  await loadedRows();

  fireEvent.click(await waitFor(() => tickOf("Check the job boards")));
  await screen.findByText(taskSaid("done"));
  expect(tickOf("Check the job boards").getAttribute("aria-checked")).toBe("true");
  await waitFor(() => expect(tickOf("Check the job boards").getAttribute("aria-checked")).toBe("false"));
});

test("Done on a repeating Task's page moves it on", async () => {
  onFriday();
  serveTasks([boards]);
  await openAddress(`/tasks/${testId(4)}`);
  await screen.findByRole("heading", { level: 1, name: "Check the job boards" });
  fireEvent.click(screen.getByRole("button", { name: copy.records.notes.markDone.tooltip }));
  await waitFor(() => expect(api.writes).toContainEqual({ method: "PATCH", url: `/api/entities/tasks/${testId(4)}`, body: { day: repeating("2026-12-12", "daily"), state: "open" } }));
});

test("Done on a repeating Task past its end day makes it done on the date it had and keeps its repeat, so a reopen gives back the repeating Task", async () => {
  onFriday();
  const rule = repeating("2026-12-04", "weekly", { days: [5], until: "2026-12-10" });
  serveTasks([testRecord(5, { title: "Send the weekly update", day: rule, state: "open", notes: null })]);
  await openAddress(`/tasks/${testId(5)}`);
  await screen.findByRole("heading", { level: 1, name: "Send the weekly update" });
  fireEvent.click(screen.getByRole("button", { name: copy.records.notes.markDone.tooltip }));
  await waitFor(() => expect(api.writes).toContainEqual({ method: "PATCH", url: `/api/entities/tasks/${testId(5)}`, body: { state: "done" } }));
  fireEvent.click(await screen.findByRole("button", { name: words.reopen }));
  await waitFor(() => expect(api.writes.at(-1)).toEqual({ method: "PATCH", url: `/api/entities/tasks/${testId(5)}`, body: { state: "open", day: rule } }));
});

test("the bulk bar leaves repeating Tasks out of Mark as Done, and its toast counts the ones marked; with only repeating ones picked it keeps its place and says why nothing was ticked", async () => {
  serveTasks([boards]);
  await openAddress("/tasks");
  await loadedRows();
  pick("Check the job boards");
  const alone = await screen.findByRole("toolbar", { name: copy.lists.bulk.selected(1) });
  const firstButton = (bar: HTMLElement) => within(bar).getAllByRole("button")[0]?.textContent;
  expect(firstButton(alone)).toBe(copy.lists.bulk.markDone);
  fireEvent.click(within(alone).getByRole("button", { name: copy.lists.bulk.markDone }));
  expect(await screen.findByText(copy.lists.bulk.repeatingLeftOpen(1))).toBeDefined();
  expect(api.writes.filter((write) => write.method === "PATCH")).toEqual([]);
  expect(screen.getByRole("toolbar", { name: copy.lists.bulk.selected(1) })).toBeDefined();

  pick("Send the portfolio");
  pick("Book the mock interview");
  const bar = await screen.findByRole("toolbar", { name: copy.lists.bulk.selected(3) });
  fireEvent.click(within(bar).getByRole("button", { name: copy.lists.bulk.markDone }));

  const patches = () => api.writes.filter((write) => write.method === "PATCH");
  await waitFor(() => expect(patches()).toEqual([{ method: "PATCH", url: "/api/entities/tasks", body: { ids: [testId(2), testId(1)], values: { state: "done" } } }]));
  const toast = toastOf(await screen.findByText(taskSaid("done", 2)));
  expect(within(toast).getByText(copy.lists.bulk.repeatingLeftOpen(1))).toBeDefined();
});

test("on a phone Display offers Select Tasks: the bar opens with nothing picked, each tick turns to a box, a tap picks a row, and the bar's close ends it", async () => {
  const width = window.innerWidth;
  onTestFinished(() => {
    window.innerWidth = width;
  });
  window.innerWidth = 360;
  await openAddress("/tasks");
  await screen.findByRole("link", { name: "Send the portfolio" });
  expect(screen.getAllByRole("checkbox", { name: "Send the portfolio" })).toHaveLength(1);

  fireEvent.click(screen.getByRole("button", { name: new RegExp(`^${copy.lists.display.title}`) }));
  fireEvent.click(await screen.findByRole("button", { name: copy.lists.bulk.select(copy.terms.task.title.many) }));
  const bar = await screen.findByRole("toolbar", { name: copy.lists.bulk.selected("0"), hidden: true });
  const hidden = { hidden: true };
  const listed = (role: string, name: string) => screen.queryAllByRole(role, { name, ...hidden }).filter((node) => !node.closest("[data-beside]"));
  expect(within(bar).queryByRole("button", { name: copy.lists.bulk.markDone, ...hidden })).toBeNull();
  await waitFor(() => expect(listed("checkbox", "Send the portfolio")).toEqual([]));
  fireEvent.click(listed("link", "Send the portfolio")[0] as HTMLElement);
  expect(listed("checkbox", copy.common.components.selectRow("Send the portfolio"))[0]?.getAttribute("aria-checked")).toBe("true");
  expect(window.location.pathname).toBe("/tasks");
  const one = await screen.findByRole("toolbar", { name: copy.lists.bulk.selected("1"), ...hidden });
  fireEvent.click(within(one).getByRole("button", { name: copy.lists.bulk.clearSelection, ...hidden }));
  await waitFor(() => expect(screen.queryByRole("toolbar", hidden)).toBeNull());
  expect(listed("checkbox", "Send the portfolio")).toHaveLength(1);
});

test("a done Task's page offers Mark as Not Done, which reopens it with an Undo toast; its Due card heads no state", async () => {
  await openAddress(`/tasks/${testId(3)}`);
  await screen.findByRole("heading", { level: 1, name: "Thank Dana" });
  expect(screen.getByRole("region", { name: words.day }).querySelector("[data-slot=reminder-state]")).toBeNull();

  fireEvent.click(screen.getByRole("button", { name: words.reopen }));

  await waitFor(() => expect(api.writes).toContainEqual({ method: "PATCH", url: `/api/entities/tasks/${testId(3)}`, body: { state: "open" } }));
  const toast = toastOf(await screen.findByText(taskSaid("reopened")));
  fireEvent.click(within(toast).getByRole("button", { name: copy.common.undo }));
  await waitFor(() => expect(undoCalls()).toHaveLength(1));
});

test("an open Task's page has Done in its header and Status in Details, not a second Open or Done switch by the title", async () => {
  await openAddress(`/tasks/${testId(1)}`);
  await screen.findByRole("heading", { level: 1, name: "Send the portfolio" });

  fireEvent.click(screen.getByRole("button", { name: copy.records.notes.markDone.tooltip }));

  await waitFor(() => expect(api.writes).toContainEqual({ method: "PATCH", url: `/api/entities/tasks/${testId(1)}`, body: { state: "done" } }));
  expect(await screen.findByText(taskSaid("done"))).toBeDefined();
  const statuses = screen.getAllByRole("radiogroup", { name: words.state });
  expect(statuses).toHaveLength(1);
  expect(screen.getByRole("region", { name: copy.records.page.detailsTitle }).contains(statuses[0] as HTMLElement)).toBe(true);
});

const addBox = () => screen.getByRole("textbox", { name: words.add }) as HTMLTextAreaElement;
const creates = () => api.writes.filter((write) => write.method === "POST" && write.url === "/api/entities/tasks");

function typeAndEnter(text: string) {
  fireEvent.change(addBox(), { target: { value: text } });
  fireEvent.keyDown(addBox(), { key: "Enter" });
}

test("the Add Task row makes a Task from its title on Enter, one write each, clears and keeps focus for the next; the new Tasks show right under it in the order typed, with no toast", async () => {
  await openAddress("/tasks");
  await loadedRows();
  expect(document.activeElement).not.toBe(addBox());
  act(() => addBox().focus());

  typeAndEnter("Call Acme");
  expect(addBox().value).toBe("");
  typeAndEnter("Email Dana");

  await waitFor(() => expect(creates().map((write) => write.body)).toEqual([{ title: "Call Acme" }, { title: "Email Dana" }]));
  expect(document.activeElement).toBe(addBox());
  await waitFor(() => expect(titles()).toEqual(["Call Acme", "Email Dana", "Book the mock interview", "Send the portfolio", "Thank Dana"]));
  expect(document.querySelector("[data-sonner-toast]")).toBeNull();
});

test("the Add Task row sends nothing for an empty line, Escape clears it, and a refused title stays with the reason at the field", async () => {
  await openAddress("/tasks");
  await loadedRows();

  typeAndEnter("   ");
  fireEvent.change(addBox(), { target: { value: "Half typed" } });
  fireEvent.keyDown(addBox(), { key: "Escape" });
  expect(addBox().value).toBe("");
  expect(creates()).toHaveLength(0);

  const long = "x".repeat(fieldTextLimits.text + 1);
  typeAndEnter(long);
  await waitFor(() => expect(addBox().getAttribute("aria-invalid")).toBe("true"));
  expect(addBox().value).toBe(long);
  expect(document.getElementById(addBox().getAttribute("aria-describedby") ?? "")?.textContent).toContain(words.title);
});

test("an Application's page lists its Tasks with ticks, open ones first in To Do order; ticking one is one write", async () => {
  const linked = (n: number, title: string, when: string | null, state: string, application: string) =>
    testRecord(n, { title, day: when && day(when), state, notes: null, links: [{ type: "applications", id: application }] });
  setupApplications([backend, elsewhere], {
    records: {
      tasks: [
        linked(11, "Thank Dana", "2026-12-01", "done", backend.id),
        linked(12, "Ask about the team", null, "open", backend.id),
        linked(13, "Send the take-home", "2026-12-09", "open", backend.id),
        linked(14, "Not this one", null, "open", elsewhere.id),
      ],
    },
  });
  await openAddress(`/applications/${backend.id}`);
  const section = await screen.findByRole("region", { name: copy.terms.task.title.many });
  const shown = () => [...section.querySelectorAll("[data-slot=linked-row-title]")].map((title) => title.textContent);
  await waitFor(() => expect(shown()).toEqual(["Send the take-home", "Ask about the team", "Thank Dana"]));
  expect(within(section).getByRole("checkbox", { name: "Thank Dana" }).getAttribute("aria-checked")).toBe("true");
  expect(within(section).getByText("Thank Dana").className).toContain("line-through");
  expect(within(section).getByText("Send the take-home").className).not.toContain("line-through");

  fireEvent.click(within(section).getByRole("checkbox", { name: "Send the take-home" }));

  await waitFor(() => expect(api.writes.filter((write) => write.method === "PATCH")).toEqual([{ method: "PATCH", url: `/api/entities/tasks/${testId(13)}`, body: { state: "done" } }]));
  expect(window.location.pathname).toBe(`/applications/${backend.id}`);
});

test("on an Application's page a tick stays ticked and in place once its write is saved, while its Tasks are still being read again", async () => {
  const linked = (n: number, title: string) => testRecord(n, { title, day: null, state: "open", notes: null, links: [{ type: "applications", id: backend.id }] });
  setupApplications([backend], { records: { tasks: [linked(11, "Ask about the team"), linked(12, "Send the take-home")] } });
  await openAddress(`/applications/${backend.id}`);
  const section = await screen.findByRole("region", { name: copy.terms.task.title.many });
  const shown = () => [...section.querySelectorAll("[data-slot=linked-row-title]")].map((title) => title.textContent);
  await waitFor(() => expect(shown()).toEqual(["Ask about the team", "Send the take-home"]));
  const rest = globalThis.fetch;
  let written = false;
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    if (init?.method === "PATCH") written = true;
    else if (written && url.endsWith("/tasks") && (init?.method ?? "GET") === "GET") return new Promise<Response>(() => {});
    return rest(url, init);
  });

  fireEvent.click(within(section).getByRole("checkbox", { name: "Ask about the team" }));

  await waitFor(() => expect(api.writes.filter((write) => write.method === "PATCH")).toHaveLength(1));
  await screen.findByText(taskSaid("done"));
  expect(within(section).getByRole("checkbox", { name: "Ask about the team" }).getAttribute("aria-checked")).toBe("true");
  expect(shown()).toEqual(["Ask about the team", "Send the take-home"]);
});

const addFromSection = async (address: string, title: string) => {
  await openAddress(address);
  const section = await screen.findByRole("region", { name: copy.terms.task.title.many });
  const box = (await within(section).findByRole("textbox", { name: words.add })) as HTMLTextAreaElement;
  expect(within(section).queryByText(copy.common.components.record.empty(copy.terms.task))).toBeNull();
  fireEvent.change(box, { target: { value: title } });
  fireEvent.keyDown(box, { key: "Enter" });
  await within(section).findByRole("checkbox", { name: title });
};

test("a Contact with no Tasks shows the Add Task row, which makes a Task linked to that Contact", async () => {
  const dana = testRecord(21, { ...emptyEntityValues(contactType), name: "Dana Levi" });
  setupApplications([backend], { records: { contacts: [dana], tasks: [] } });
  await addFromSection(`/contacts/${dana.id}`, "Thank Dana");
  expect(creates().map((write) => write.body)).toEqual([{ title: "Thank Dana", links: [{ type: "contacts", id: dana.id }] }]);
});

test("an Application's Add Task row makes a Task linked to that Application", async () => {
  setupApplications([backend], { records: { tasks: [] } });
  await addFromSection(`/applications/${backend.id}`, "Send the take-home");
  expect(creates().map((write) => write.body)).toEqual([{ title: "Send the take-home", links: [{ type: "applications", id: backend.id }] }]);
});

const statusList = testId(60);
const statuses: Option[] = ["Planned", "In Progress", "Done"].map((name, position) => ({ id: testId(61 + position), name, position, color: "", extras: {} }));
const [toDo, inProgress, finished] = statuses as [Option, Option, Option];
const progress = testCustomField(10, { entityType: "tasks", label: "Progress", kind: "list", list: statusList, several: false, done: finished.id, showInTable: true });

function serveProgress(tasks: EntityRecord[]) {
  const lists = fakeOptionListsApi(optionLists, { [statusList]: structuredClone(statuses) });
  lists.userLists.push({ id: statusList, title: "Task Statuses", colored: false });
  serve({ records: { tasks }, fallback: fakeViewsApi([todo], lists.fetch).fetch, lists: lists.lists, doneField: doneFieldOf([progress]) }, [progress]);
}

function holdReadsAfterWrites() {
  const through = globalThis.fetch;
  let written = false;
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    if ((init?.method ?? "GET") !== "GET") {
      written = true;
      return through(url, init);
    }
    return written && url.startsWith("/api/entities/") ? new Promise<Response>(() => {}) : through(url, init);
  });
}

function holdWrites() {
  const through = globalThis.fetch;
  vi.stubGlobal("fetch", (url: string, init?: RequestInit) => ((init?.method ?? "GET") === "GET" ? through(url, init) : new Promise<Response>(() => {})));
}

const portfolio = (choice: Option | null) => testRecord(1, { title: "Send the portfolio", day: day("2026-12-09"), state: "open", notes: null, [progress.id]: choice?.id ?? null });

const progressShown = () => screen.getByRole("combobox", { name: "Progress" }).textContent ?? "";

test("choosing a field's done option on a Task's page shows the Task done at once, with no read after the write", async () => {
  serveProgress([portfolio(toDo)]);
  await openAddress(`/tasks/${testId(1)}`);
  await screen.findByRole("heading", { level: 1, name: "Send the portfolio" });
  await waitFor(() => expect(progressShown()).toContain(toDo.name));
  holdReadsAfterWrites();

  await pickOption("Progress", finished.name);

  await waitFor(() => expect(api.writes).toContainEqual({ method: "PATCH", url: `/api/entities/tasks/${testId(1)}`, body: { [progress.id]: finished.id } }));
  expect(await screen.findByRole("button", { name: words.reopen })).toBeDefined();
});

test("Done on a Task's page chooses the field's done option, and reopening empties it, with no read after either write", async () => {
  serveProgress([portfolio(null)]);
  await openAddress(`/tasks/${testId(1)}`);
  await screen.findByRole("heading", { level: 1, name: "Send the portfolio" });
  holdReadsAfterWrites();

  fireEvent.click(screen.getByRole("button", { name: copy.records.notes.markDone.tooltip }));
  await waitFor(() => expect(progressShown()).toContain(finished.name));

  fireEvent.click(await screen.findByRole("button", { name: words.reopen }));
  await waitFor(() => expect(api.writes.at(-1)?.body).toEqual({ state: "open" }));
  await waitFor(() => expect(progressShown()).not.toContain(finished.name));
});

test("reopening a Task keeps a field option that is not the done one", async () => {
  serveProgress([testRecord(1, { title: "Send the portfolio", day: day("2026-12-09"), state: "done", notes: null, [progress.id]: inProgress.id })]);
  await openAddress(`/tasks/${testId(1)}`);
  await screen.findByRole("heading", { level: 1, name: "Send the portfolio" });
  holdReadsAfterWrites();

  fireEvent.click(await screen.findByRole("button", { name: words.reopen }));

  expect(await screen.findByRole("button", { name: copy.records.notes.markDone.tooltip })).toBeDefined();
  expect(progressShown()).toContain(inProgress.name);
});

test("a tick in the Tasks list shows the field's done option in its column, with no read after the write", async () => {
  serveProgress([portfolio(toDo)]);
  await openAddress("/tasks");
  await loadedRows();
  const row = () => screen.getByRole("link", { name: "Send the portfolio" }).closest("[data-row]") as HTMLElement;
  await waitFor(() => expect(row().textContent).toContain(toDo.name));
  holdReadsAfterWrites();

  fireEvent.click(tickOf("Send the portfolio"));

  await waitFor(() => expect(row().textContent).toContain(finished.name));
  expect(tickOf("Send the portfolio").getAttribute("aria-checked")).toBe("true");
});

test("on a repeating Task, choosing the done option sends just that choice, the saved Task is on its next date with the field empty, and the toast says when it is next", async () => {
  onFriday();
  serveProgress([testRecord(4, { title: "Check the job boards", day: repeating("2026-12-09", "daily"), state: "open", notes: null, [progress.id]: inProgress.id })]);
  await openAddress(`/tasks/${testId(4)}`);
  await screen.findByRole("heading", { level: 1, name: "Check the job boards" });
  await waitFor(() => expect(progressShown()).toContain(inProgress.name));

  await pickOption("Progress", finished.name);

  const next = repeating("2026-12-12", "daily");
  await waitFor(() => expect(api.writes.filter((write) => write.method === "PATCH")).toEqual([{ method: "PATCH", url: `/api/entities/tasks/${testId(4)}`, body: { [progress.id]: finished.id } }]));
  const toast = toastOf(await screen.findByText(taskSaid("done")));
  expect(within(toast).getByText(copy.fields.reminder.next(dayTimeText({ at: next.at, timed: false }, "2026-12-11") ?? ""))).toBeDefined();
  await waitFor(() => expect(progressShown()).not.toContain(inProgress.name));
});

test("with the done option gone from its list, a tick on a Task's page leaves the field as it was", async () => {
  const gone = testId(99);
  const lists = fakeOptionListsApi(optionLists, { [statusList]: structuredClone(statuses) });
  lists.userLists.push({ id: statusList, title: "Task Statuses", colored: false });
  const orphan = { ...progress, done: gone };
  serve({ records: { tasks: [portfolio(toDo)] }, fallback: fakeViewsApi([todo], lists.fetch).fetch, lists: lists.lists }, [orphan]);
  await openAddress(`/tasks/${testId(1)}`);
  await screen.findByRole("heading", { level: 1, name: "Send the portfolio" });
  await waitFor(() => expect(progressShown()).toContain(toDo.name));
  holdWrites();

  fireEvent.click(screen.getByRole("button", { name: copy.records.notes.markDone.tooltip }));

  expect(await screen.findByRole("button", { name: words.reopen })).toBeDefined();
  expect(progressShown()).toContain(toDo.name);
});

test("a repeating Task dragged to the done option on a board by that field goes straight to its empty column, never to the done one, and the toast says it is done", async () => {
  onFriday();
  serveProgress([testRecord(4, { title: "Check the job boards", day: repeating("2026-12-09", "daily"), state: "open", notes: null, [progress.id]: inProgress.id })]);
  const restore = stubColumnHeight();
  onTestFinished(restore);
  await openAddress(`/tasks?type=kanban&group=${json(progress.id)}`);
  await waitFor(() => expect(cardTitles(inProgress.name)).toContain("Check the job boards"));

  await dragByKeys(within(boardColumn(inProgress.name)).getByRole("link", { name: /^Check the job boards/ }), ["Space", "ArrowRight", "Space"]);

  expect(cardTitles(finished.name)).not.toContain("Check the job boards");
  expect(cardTitles(copy.lists.state.noValue(progress.label))).toContain("Check the job boards");
  await waitFor(() => expect(api.writes.filter((write) => write.method === "PATCH")).toEqual([{ method: "PATCH", url: `/api/entities/tasks/${testId(4)}`, body: { [progress.id]: finished.id } }]));
  const toast = toastOf(await screen.findByText(taskSaid("done")));
  expect(within(toast).getByText(copy.fields.reminder.next(dayTimeText({ at: repeating("2026-12-12", "daily").at, timed: false }, "2026-12-11") ?? ""))).toBeDefined();
  expect(cardTitles(finished.name)).not.toContain("Check the job boards");
});

test("a card moved to the done option on a board by that field says the Task is done, and moved off it says reopened", async () => {
  serveProgress([portfolio(inProgress)]);
  const restore = stubColumnHeight();
  onTestFinished(restore);
  await openAddress(`/tasks?type=kanban&group=${json(progress.id)}`);
  await waitFor(() => expect(cardTitles(inProgress.name)).toContain("Send the portfolio"));

  await dragByKeys(within(boardColumn(inProgress.name)).getByRole("link", { name: /^Send the portfolio/ }), ["Space", "ArrowRight", "Space"]);
  await screen.findByText(taskSaid("done"));

  await dragByKeys(within(boardColumn(finished.name)).getByRole("link", { name: /^Send the portfolio/ }), ["Space", "ArrowLeft", "Space"]);
  await screen.findByText(taskSaid("reopened"));
});

test("a tick on a board by the done field moves the card to the done column at once, before the write answers", async () => {
  serveProgress([portfolio(inProgress)]);
  const restore = stubColumnHeight();
  onTestFinished(restore);
  await openAddress(`/tasks?type=kanban&group=${json(progress.id)}`);
  await waitFor(() => expect(cardTitles(inProgress.name)).toContain("Send the portfolio"));
  holdWrites();

  fireEvent.click(tickOf("Send the portfolio"));

  await waitFor(() => expect(cardTitles(finished.name)).toContain("Send the portfolio"));
});

test("ticking a Task in the list marks its checkbox, strikes its title, and dims its Due cell together before the write answers", async () => {
  await openAddress("/tasks");
  await loadedRows();
  holdWrites();

  fireEvent.click(await waitFor(() => tickOf("Send the portfolio")));

  await waitFor(() => expect(tickOf("Send the portfolio").getAttribute("aria-checked")).toBe("true"));
  const link = screen.getByRole("link", { name: "Send the portfolio" });
  expect(link.className).toContain("line-through");
  expect(within(link.closest("tr") as HTMLElement).getByTitle("Dec 9").className).toContain("text-faint");
});
