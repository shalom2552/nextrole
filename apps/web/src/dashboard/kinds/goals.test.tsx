import { copy, dayOf, daysAfter, goalActivities, goalOnKey, goalWeekPath, type HandGoal, type Widget } from "@nextrole/shared";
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
import { drawWidgetsWide, soleCard } from "../fake-api";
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
  const router = createRouter({
    routeTree: createRootRoute({ component: () => <WidgetFrame menu={soleCard} shown={{ widget: placed, kind: goals, title: words.title }} /> }),
    history: createMemoryHistory(),
  });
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

const rows = (box: HTMLElement) => [...box.querySelectorAll("[data-slot=goal-row]")].map((row) => `${row.querySelector(".truncate")?.textContent} ${row.querySelector(".sr-only")?.textContent}`);
const weekAsks = () => api.fetch.mock.calls.map(([url]) => String(url)).filter((url) => url.startsWith(`${goalWeekPath}?`));

test("This Week lists each Goal that is on, counted ones first, with its count of its number; Goals that are off are left out", async () => {
  const box = await renderGoals([gym, read], {}, 4);
  await waitFor(() => expect(rows(box)).toHaveLength(4));
  expect(rows(box)).toEqual([
    `${copy.goals.applied} ${copy.goals.of(4, 10)}`,
    `${copy.goals.messagesSent} ${copy.goals.of(0, 20)}`,
    `${copy.goals.tasksDone} ${copy.goals.of(0, 10)}`,
    `Gym ${copy.goals.of(0, 3)}`,
  ]);
  expect(within(box).getByText(copy.goals.of(0, 3))).toBeDefined();
  expect(weekAsks().at(-1)).toContain(`day=${today}`);
});

test("plus and minus on a Goal you count change its count at once, one write each with no toast, and minus is off at nought", async () => {
  const box = await renderGoals();
  const minus = await within(box).findByRole("button", { name: copy.goals.fewer("Gym") });
  expect(minus.getAttribute("aria-disabled")).toBe("true");
  expect(within(box).queryByRole("button", { name: copy.goals.more(copy.goals.applied) })).toBeNull();

  const plus = within(box).getByRole("button", { name: copy.goals.more("Gym") });
  fireEvent.click(plus);
  fireEvent.click(plus);
  expect(rows(box).at(-1)).toBe(`Gym ${copy.goals.of(2, 3)}`);
  await waitFor(() => expect(api.writes.filter((write) => write.method === "POST")).toHaveLength(2));
  await waitFor(() => expect(api.ticks).toHaveLength(2));

  fireEvent.click(within(box).getByRole("button", { name: copy.goals.fewer("Gym") }));
  expect(rows(box).at(-1)).toBe(`Gym ${copy.goals.of(1, 3)}`);
  await waitFor(() => expect(api.ticks).toHaveLength(1));
  await waitFor(() => expect(rows(box).at(-1)).toBe(`Gym ${copy.goals.of(1, 3)}`));
  expect(api.writes.find((write) => write.method === "DELETE")?.url).toContain(`day=${today}`);
  expect(screen.queryByRole("button", { name: copy.common.undo })).toBeNull();
});

test("Last Week asks for the week before and has no plus or minus", async () => {
  const box = await renderGoals();
  await within(box).findByRole("button", { name: copy.goals.more("Gym") });

  fireEvent.click(within(box).getByRole("radio", { name: words.lastWeek }));

  await waitFor(() => expect(weekAsks().at(-1)).toContain(`day=${daysAfter(today, -7)}`));
  await waitFor(() => expect(within(box).queryByRole("button", { name: copy.goals.more("Gym") })).toBeNull());
  expect(rows(box).at(-1)).toBe(`Gym ${copy.goals.of(0, 3)}`);
});

test("with no Goal on, the Widget says so and leads to the Planner's Goals, as its open button does", async () => {
  const box = await renderGoals([read], Object.fromEntries(goalActivities.map(({ key }) => [goalOnKey(key), false])));
  expect(await within(box).findByText(words.empty.title)).toBeDefined();
  expect(within(box).getByRole("link", { name: words.planner }).getAttribute("href")).toBe("/planner?show=goals");
  expect(
    within(box)
      .getByRole("link", { name: words.open(words.title) })
      .getAttribute("href"),
  ).toBe("/planner?show=goals");
});
