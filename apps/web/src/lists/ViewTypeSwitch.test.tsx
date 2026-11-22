import { applicationType, copy, defaultListState, type ListState, listFieldsOf, resolveEntityType } from "@nextrole/shared";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { useState } from "react";
import { expect, test } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import type { ListChange } from "./use-list-state";
import { ViewTypeSwitch } from "./ViewTypeSwitch";

const builtIn = listFieldsOf(resolveEntityType(applicationType, []));
const several = builtIn.find((field) => field.key === "role");
if (!several?.grouping) throw new Error("no Role field");
const fields = [...builtIn, { ...several, key: "tags", label: "Tags", grouping: { ...several.grouping, dropValue: null } }];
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
  return <ViewTypeSwitch fields={fields} state={state} onChange={onChange} context={{ options: () => [] }} disabled={false} />;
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

test("switching to kanban with no group writes the kanban type and the board's default group", () => {
  const latest = renderSwitch();

  fireEvent.click(screen.getByRole("radio", { name: names.kanban }));

  expect(latest().patch).toEqual({ viewType: "kanban", group: "stage" });
});

test("switching to kanban keeps a group a board can use", () => {
  const latest = renderSwitch({ group: "role" });

  fireEvent.click(screen.getByRole("radio", { name: names.kanban }));

  expect(latest().patch).toEqual({ viewType: "kanban", group: "role" });
});

test("switching to kanban from a group a board can't use writes the board's default group", () => {
  const latest = renderSwitch({ group: "tags" });

  fireEvent.click(screen.getByRole("radio", { name: names.kanban }));

  expect(latest().patch).toEqual({ viewType: "kanban", group: "stage" });
});

test("switching back to table keeps the group", () => {
  const latest = renderSwitch({ viewType: "kanban", group: "role" });

  fireEvent.click(screen.getByRole("radio", { name: names.table }));

  expect(latest().patch).toEqual({ viewType: "table" });
  expect(latest().state).toMatchObject({ viewType: "table", group: "role" });
});
