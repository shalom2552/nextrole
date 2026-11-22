import { copy, defaultListState, type ListState, listFieldsOf, organizationType, resolveEntityType } from "@nextrole/shared";
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from "@tanstack/react-router";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { useState } from "react";
import { afterEach, expect, test, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import { follows, tabStops } from "../components/picker/PickerSurface";
import { DisplayButton } from "./DisplayButton";
import type { ListChange } from "./use-list-state";

const fields = listFieldsOf(resolveEntityType(organizationType, []));
const displayTitle = copy.lists.display.title;
const label = { name: copy.records.fields.name, kind: copy.terms.kind.title.one, location: copy.terms.location.title.one };
const state = defaultListState(organizationType);
const desktopWidth = window.innerWidth;

afterEach(() => {
  window.innerWidth = desktopWidth;
});

function renderIn(component: () => React.ReactElement) {
  const router = createRouter({ routeTree: createRootRoute({ component }), history: createMemoryHistory() });
  render(
    <TooltipProvider>
      <RouterProvider router={router} />
    </TooltipProvider>,
  );
}

const props = { fields, state, onChange: vi.fn(), context: { options: () => [] } };

interface HarnessProps {
  start: ListState;
  touch: boolean;
  disabled: boolean;
  onState: (state: ListState) => void;
}

function Harness({ start, touch, disabled, onState }: HarnessProps) {
  const [current, setCurrent] = useState(start);
  onState(current);
  const onChange = (change: ListChange) => setCurrent((was) => ({ ...was, ...(typeof change === "function" ? change(was) : change) }));
  return (
    <>
      <DisplayButton {...props} state={current} onChange={onChange} touch={touch} disabled={disabled} />
      <button type="button">After</button>
    </>
  );
}

function renderDisplay({ width = desktopWidth, initial = {}, disabled = false }: { width?: number; initial?: Partial<ListState>; disabled?: boolean } = {}) {
  window.innerWidth = width;
  let latest: ListState = { ...state, ...initial };
  const start = latest;
  renderIn(() => <Harness start={start} touch={width < 768} disabled={disabled} onState={(current) => (latest = current)} />);
  return { state: () => latest };
}

async function finishClosing() {
  await waitFor(() => expect(document.querySelector("[role=dialog][data-state=closed]")).not.toBeNull());
  const sheet = document.querySelector("[role=dialog][data-state=closed]") as HTMLElement;
  const end = Object.assign(new Event("animationend", { bubbles: true }), { animationName: getComputedStyle(sheet).animationName });
  act(() => {
    sheet.dispatchEvent(end);
  });
}

const panelControls = (panel: HTMLElement) =>
  [...panel.querySelectorAll("button")].map((control) => control.getAttribute("aria-label") ?? control.closest("label")?.textContent);

test("on a desktop Display is a labeled button whose popover holds Sort, its direction, Group and the column checklist, in that order", async () => {
  renderDisplay();
  const button = await screen.findByRole("button", { name: displayTitle });
  expect(button.textContent).toBe(displayTitle);
  fireEvent.click(button);

  const panel = await screen.findByRole("dialog", { name: displayTitle });
  expect(document.activeElement).toBe(panel);
  expect(panelControls(panel)).toEqual([copy.lists.display.sortedBy(label.name), copy.common.components.sortDirection.ascending, copy.lists.display.noGrouping, label.name, label.kind, label.location]);
  expect(within(panel).getByRole("group", { name: copy.lists.columns.title })).toBeDefined();
});

test("on a desktop a box opens its picker in place with Back, and a choice goes back to the panel and its box", async () => {
  const { state: current } = renderDisplay();
  fireEvent.click(await screen.findByRole("button", { name: displayTitle }));
  const panel = await screen.findByRole("dialog", { name: displayTitle });

  fireEvent.click(within(panel).getByRole("button", { name: copy.lists.display.noGrouping }));
  const list = within(panel).getByRole("listbox", { name: copy.lists.display.groupBy });
  expect(document.activeElement).toBe(list);
  expect(within(panel).getByRole("button", { name: copy.common.back })).toBeDefined();
  fireEvent.click(within(list).getByRole("option", { name: label.kind }));

  expect(current().group).toBe("kind");
  expect(screen.getByRole("dialog", { name: displayTitle })).toBe(panel);
  expect(document.activeElement).toBe(within(panel).getByRole("button", { name: copy.lists.display.groupedBy(label.kind) }));
});

test("on a phone Display is an icon button whose sheet leaves the keyboard down, and a box opens its picker with Back", async () => {
  renderDisplay({ width: 400 });
  const button = await screen.findByRole("button", { name: displayTitle });
  expect(button.textContent).toBe("");
  fireEvent.click(button);

  const sheet = await screen.findByRole("dialog", { name: displayTitle });
  expect(document.activeElement).toBe(sheet);
  fireEvent.click(within(sheet).getByRole("button", { name: copy.lists.display.sortedBy(label.name) }));
  expect(within(sheet).getByRole("listbox", { name: copy.lists.display.sortBy })).toBeDefined();
  expect(document.activeElement).toBe(within(sheet).getByRole("button", { name: copy.common.back }));
  fireEvent.click(within(sheet).getByRole("button", { name: copy.common.back }));
  expect(document.activeElement).toBe(within(sheet).getByRole("button", { name: copy.lists.display.sortedBy(label.name) }));
});

test.each([
  ["on a desktop", desktopWidth],
  ["on a phone", 400],
])("%s Escape in a picker goes back to the panel, and the next one closes it and returns to Display", async (_case, width) => {
  renderDisplay({ width });
  const button = await screen.findByRole("button", { name: displayTitle });
  fireEvent.click(button);
  const panel = await screen.findByRole("dialog", { name: displayTitle });
  fireEvent.click(within(panel).getByRole("button", { name: copy.lists.display.noGrouping }));

  fireEvent.keyDown(document.activeElement as Element, { key: "Escape" });
  expect(document.activeElement).toBe(within(panel).getByRole("button", { name: copy.lists.display.noGrouping }));
  fireEvent.keyDown(document.activeElement as Element, { key: "Escape" });
  if (width !== desktopWidth) await finishClosing();
  await waitFor(() => expect(screen.queryByRole("dialog", { name: displayTitle })).toBeNull());
  await waitFor(() => expect(document.activeElement).toBe(button));
});

test.each([
  ["on a desktop", desktopWidth],
  ["on a phone", 400],
])("%s the Display button carries a dot, and its name says what is set, while the list differs from its default", async (_case, width) => {
  renderDisplay({ width, initial: { group: "kind", columns: ["kind"] } });
  const button = await screen.findByRole("button", { name: `${displayTitle}, ${copy.lists.display.groupChanged(label.kind)}, ${copy.lists.columns.shown(2, 3)}` });
  expect(button.querySelector("[data-slot=display-cue]")).not.toBeNull();
  cleanup();

  renderDisplay({ width });
  expect((await screen.findByRole("button", { name: displayTitle })).querySelector("[data-slot=display-cue]")).toBeNull();
});

test("a disabled Display does not open and says nothing is set", async () => {
  renderDisplay({ initial: { group: "kind" }, disabled: true });
  const button = await screen.findByRole("button", { name: displayTitle });
  expect(button).toHaveProperty("disabled", true);
  fireEvent.click(button);
  expect(screen.queryByRole("dialog")).toBeNull();
});

function pressTab(shift = false) {
  const from = document.activeElement as HTMLElement;
  if (!fireEvent.keyDown(from, { key: "Tab", shiftKey: shift })) return;
  const stops = tabStops(document.body);
  const next = shift ? stops.findLast((stop) => follows(stop, from) && !stop.contains(from)) : stops.find((stop) => follows(from, stop));
  act(() => next?.focus());
}

test("on a desktop Tab walks the Display popover from the top and on out of it, and Shift+Tab from its top goes back to Display", async () => {
  renderDisplay({ initial: { columns: ["kind"] } });
  const button = await screen.findByRole("button", { name: new RegExp(`^${displayTitle}`) });
  fireEvent.click(button);
  const panel = await screen.findByRole("dialog", { name: displayTitle });

  const walked: (string | null)[] = [];
  for (let step = 0; step < 6; step++) {
    pressTab();
    walked.push(document.activeElement?.getAttribute("aria-label") ?? document.activeElement?.closest("label")?.textContent ?? document.activeElement?.textContent ?? null);
  }
  expect(walked).toEqual([copy.lists.display.sortedBy(label.name), copy.common.components.sortDirection.ascending, copy.lists.display.noGrouping, label.kind, label.location, copy.lists.columns.reset]);
  expect(panel.contains(document.activeElement)).toBe(true);

  pressTab();
  await waitFor(() => expect(screen.queryByRole("dialog", { name: displayTitle })).toBeNull());
  await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("button", { name: "After" })));

  fireEvent.click(button);
  const reopened = await screen.findByRole("dialog", { name: displayTitle });
  act(() => within(reopened).getByRole("button", { name: copy.lists.display.sortedBy(label.name) }).focus());
  pressTab(true);
  await waitFor(() => expect(screen.queryByRole("dialog", { name: displayTitle })).toBeNull());
  await waitFor(() => expect(document.activeElement).toBe(button));
});

test("in a kanban the panel has no columns, and hidden columns raise no cue", async () => {
  renderDisplay({ initial: { viewType: "kanban", group: "kind", columns: ["kind"] } });
  const button = await screen.findByRole("button", { name: displayTitle });
  expect(button.querySelector("[data-slot=display-cue]")).toBeNull();
  fireEvent.click(button);

  const panel = await screen.findByRole("dialog", { name: displayTitle });
  expect(panelControls(panel)).toEqual([copy.lists.display.sortedBy(label.name), copy.common.components.sortDirection.ascending, copy.lists.display.groupedBy(label.kind)]);
  expect(within(panel).queryByRole("group", { name: copy.lists.columns.title })).toBeNull();
});

test("on a fixed view the panel has no Group box, and its group raises no cue", async () => {
  renderIn(() => <DisplayButton {...props} state={{ ...state, viewType: "kanban", group: "location" }} fixed touch={false} disabled={false} />);
  const button = await screen.findByRole("button", { name: displayTitle });
  expect(button.querySelector("[data-slot=display-cue]")).toBeNull();
  fireEvent.click(button);

  const panel = await screen.findByRole("dialog", { name: displayTitle });
  expect(panelControls(panel)).toEqual([copy.lists.display.sortedBy(label.name), copy.common.components.sortDirection.ascending]);
  expect(within(panel).queryByText(copy.lists.display.group)).toBeNull();
});
