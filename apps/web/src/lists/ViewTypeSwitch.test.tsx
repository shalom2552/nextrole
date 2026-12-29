import { applicationType, copy, defaultListState, type ListState } from "@nextrole/shared";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { useState } from "react";
import { expect, test } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import type { ListChange } from "./use-list-state";
import { ViewTypeSwitch } from "./ViewTypeSwitch";

const names = copy.lists.viewType;

function Harness({ start, onState }: { start: ListState; onState: (state: ListState, patch?: Partial<ListState>) => void }) {
  const [state, setState] = useState(start);
  const onChange = (change: ListChange) =>
    setState((current) => {
      const patch = typeof change === "function" ? change(current) : change;
      const next = { ...current, ...patch };
      onState(next, patch);
      return next;
    });
  return <ViewTypeSwitch types={["table", "kanban"]} state={state} onChange={onChange} disabled={false} />;
}

function renderSwitch(initial: Partial<ListState> = {}) {
  let latest: { state: ListState; patch?: Partial<ListState> } = { state: { ...defaultListState(applicationType), ...initial } };
  render(
    <TooltipProvider>
      <Harness start={latest.state} onState={(state, patch) => (latest = { state, patch })} />
    </TooltipProvider>,
  );
  return () => latest;
}

test("is a radio group of Table and Kanban, named for screen readers, the current type checked", () => {
  renderSwitch();

  const group = screen.getByRole("radiogroup", { name: names.label });
  const radios = within(group).getAllByRole("radio");
  expect(radios.map((radio) => radio.getAttribute("aria-label"))).toEqual([names.table, names.kanban]);
  expect(radios.map((radio) => radio.textContent)).toEqual(["", ""]);
  expect(radios.map((radio) => radio.getAttribute("aria-checked"))).toEqual(["true", "false"]);
});

test.each([
  ["no group", null],
  ["a group a board can use", "role"],
  ["a group a board can't use", "tags"],
])("switching to kanban from %s writes only the view type", (_case, group) => {
  const latest = renderSwitch({ group });

  fireEvent.click(screen.getByRole("radio", { name: names.kanban }));

  expect(latest().patch).toEqual({ viewType: "kanban" });
  expect(latest().state.group).toBe(group);
});

test("switching back to table keeps the group", () => {
  const latest = renderSwitch({ viewType: "kanban", group: "role" });

  fireEvent.click(screen.getByRole("radio", { name: names.table }));

  expect(latest().patch).toEqual({ viewType: "table" });
  expect(latest().state).toMatchObject({ viewType: "table", group: "role" });
});
