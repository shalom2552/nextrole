import { copy, dayOf, daysAfter, formatDay, goalOnKey, goalWeekPath, type HandGoal, settingDefaults, type Widget, weekOf } from "@nextrole/shared";
import { QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from "@tanstack/react-router";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import { createQueryClient } from "../../api/query-client";
import { fakeGoalsApi } from "../../goals/fake-api";
import { answerEmpty } from "../../notifications/fake-api";
import { testId } from "../../option-lists/fake-api";
import { UndoProvider } from "../../undo/undo";
import { drawWidgetsWide } from "../fake-api";
import { WidgetFrame } from "../WidgetFrame";
import goals from "./goals";

const words = copy.dashboard.kinds.goals;
const today = dayOf(new Date());
const gym: HandGoal = { id: "gym", name: "Gym", number: 3, on: true };
const read: HandGoal = { id: "read", name: "Read", number: 2, on: false };

let api: ReturnType<typeof fakeGoalsApi>;
let narrowAgain = () => {};

beforeEach(() => {
  narrowAgain = drawWidgetsWide();
});

afterEach(() => {
  narrowAgain();
  vi.unstubAllGlobals();
});

function renderGoals(handGoals: HandGoal[] = [gym, read], settings: Record<string, unknown> = {}, applied = 0) {
  api = fakeGoalsApi({ goals: handGoals, today, settings, fallback: answerEmpty });
  api.week.counts.applied = applied;
  vi.stubGlobal("fetch", api.fetch);
  const placed: Widget = { id: testId(1), kind: goals.slug, width: 1, home: "main", stack: 0, options: {} };
  const router = createRouter({ routeTree: createRootRoute({ component: () => <WidgetFrame shown={{ widget: placed, kind: goals, title: words.title }} /> }), history: createMemoryHistory() });
  render(
    <QueryClientProvider client={createQueryClient()}>
      <UndoProvider>
        <TooltipProvider>
          <RouterProvider router={router} />
        </TooltipProvider>
      </UndoProvider>
    </QueryClientProvider>,
  );
  return screen.findByRole("region", { name: words.title });
}

const rows = (box: HTMLElement) =>
  [...box.querySelectorAll("[data-slot=goal-row]")].map(
    (row) => `${row.querySelector(".truncate")?.textContent}${[...row.querySelectorAll("[aria-hidden]")].map((part) => part.textContent).join("")}`,
  );
const weekAsks = () => api.fetch.mock.calls.map(([url]) => String(url)).filter((url) => url.startsWith(`${goalWeekPath}?`));

test("This Week lists each Goal that is on, counted ones first, with its count of its number; Goals that are off are left out", async () => {
  const box = await renderGoals([gym, read], {}, 4);
  await waitFor(() => expect(rows(box)).toHaveLength(3));
  expect(rows(box)).toEqual([`${copy.app.settings.goals.applied}4 / 10`, `${copy.app.settings.goals.messagesSent}0 / 20`, "Gym0 / 3"]);
  expect(within(box).getByText(words.of(0, 3))).toBeDefined();
  expect(weekAsks().at(-1)).toContain(`day=${today}`);
});

test("plus and minus on a Goal you count change its count at once, one write each with no toast, and minus is off at nought", async () => {
  const box = await renderGoals();
  const minus = await within(box).findByRole("button", { name: words.fewer("Gym") });
  expect(minus.hasAttribute("disabled")).toBe(true);
  expect(within(box).queryByRole("button", { name: words.more(copy.app.settings.goals.applied) })).toBeNull();

  const plus = within(box).getByRole("button", { name: words.more("Gym") });
  fireEvent.click(plus);
  fireEvent.click(plus);
  expect(rows(box).at(-1)).toBe("Gym2 / 3");
  await waitFor(() => expect(api.writes.filter((write) => write.method === "POST")).toHaveLength(2));
  await waitFor(() => expect(api.ticks).toHaveLength(2));

  fireEvent.click(within(box).getByRole("button", { name: words.fewer("Gym") }));
  expect(rows(box).at(-1)).toBe("Gym1 / 3");
  await waitFor(() => expect(api.ticks).toHaveLength(1));
  await waitFor(() => expect(rows(box).at(-1)).toBe("Gym1 / 3"));
  expect(api.writes.find((write) => write.method === "DELETE")?.url).toContain(`day=${today}`);
  expect(screen.queryByRole("button", { name: copy.common.undo })).toBeNull();
});

test("Last Week asks for the week before, has no plus or minus, and shows replies, Tasks done and a review Note titled with its first day", async () => {
  const box = await renderGoals();
  api.week.repliesReceived = 3;
  api.week.tasks = { done: 2, total: 5 };
  await within(box).findByRole("button", { name: words.more("Gym") });

  fireEvent.click(within(box).getByRole("radio", { name: words.lastWeek }));

  await waitFor(() => expect(weekAsks().at(-1)).toContain(`day=${daysAfter(today, -7)}`));
  expect(await within(box).findByText(words.replies)).toBeDefined();
  expect(within(box).queryByRole("button", { name: words.more("Gym") })).toBeNull();
  expect(within(box).getByText(words.of(2, 5))).toBeDefined();
  const { from } = weekOf(daysAfter(today, -7), settingDefaults.weekStart);
  const title = words.reviewTitle(formatDay(from, { month: "short", day: "numeric" }));
  expect(within(box).getByRole("link", { name: words.review }).getAttribute("href")).toBe(`/notes/new?${new URLSearchParams({ title })}`);
});

test("with no Goal on, the Widget says so and leads to Goals in Settings", async () => {
  const box = await renderGoals([read], { [goalOnKey("applied")]: false, [goalOnKey("messagesSent")]: false });
  expect(await within(box).findByText(words.empty.title)).toBeDefined();
  expect(within(box).getByRole("link", { name: words.settings }).getAttribute("href")).toBe("/settings/goals");
});
