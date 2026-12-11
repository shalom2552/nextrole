import { copy, optionLists } from "@nextrole/shared";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test } from "vitest";
import { fakeOptionListsApi } from "../option-lists/fake-api";
import { fakeViewsApi } from "../views/fake-api";
import { api, loadedRows, openAddress, resetPage, serve, titles } from "./entity-pages-fixtures";
import { testRecord } from "./fake-api";

const words = copy.records.tasks;
const day = (date: string) => ({ at: `${date}T00:00:00.000Z`, timed: false, repeat: "never", days: [], anchor: null });

beforeEach(() => {
  const lists = fakeOptionListsApi(optionLists, {});
  serve({
    records: {
      tasks: [
        testRecord(1, { title: "Send the portfolio", day: day("2026-12-09"), state: "open", notes: null }),
        testRecord(2, { title: "Book the mock interview", day: day("2026-12-01"), state: "open", notes: null }),
        testRecord(3, { title: "Thank Dana", day: day("2026-12-02"), state: "done", notes: null }),
      ],
    },
    fallback: fakeViewsApi([], lists.fetch).fetch,
    lists: lists.lists,
  });
});

afterEach(resetPage);

test("Tasks opens on To Do: open Tasks only, earliest day first", async () => {
  await openAddress("/tasks");
  await screen.findByRole("heading", { level: 1, name: copy.terms.task.title.many });
  await loadedRows();

  const tabs = within(screen.getByRole("tablist", { name: copy.lists.views.tabs })).getAllByRole("tab");
  expect(tabs[0]).toBe(screen.getByRole("tab", { name: copy.lists.views.todo }));
  expect(tabs[0]?.getAttribute("aria-selected")).toBe("true");
  await waitFor(() => expect(titles()).toEqual(["Book the mock interview", "Send the portfolio"]));
});

test("a New Task's Due card takes a day and time but offers no Repeat, and Save sends them with the title in one write", async () => {
  await openAddress("/tasks/new");
  await screen.findByRole("heading", { level: 1, name: copy.records.page.new(copy.terms.task) });

  fireEvent.change(screen.getByRole("textbox", { name: words.title }), { target: { value: "Call Acme" } });
  fireEvent.click(screen.getByRole("switch", { name: words.day }));
  const date = await screen.findByLabelText(copy.records.notes.date);
  act(() => date.focus());
  fireEvent.change(date, { target: { value: "2026-12-03" } });
  fireEvent.keyDown(date, { key: "Enter" });
  expect(screen.queryByRole("radiogroup", { name: copy.records.notes.repeat })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: copy.common.save }));

  const posts = () => api.writes.filter((write) => write.method === "POST" && write.url === "/api/entities/tasks");
  await waitFor(() => expect(posts()).toHaveLength(1));
  expect(posts()[0]?.body).toMatchObject({ title: "Call Acme", day: { timed: false, repeat: "never" } });
});
