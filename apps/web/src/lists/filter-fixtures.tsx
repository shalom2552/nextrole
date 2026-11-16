import {
  type CustomFieldDefinition,
  defaultListState,
  type ListContext,
  type ListField,
  type ListFilter,
  type ListState,
  listFieldsOf,
  organizationType,
  resolveEntityType,
} from "@jobtracker/shared";
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from "@tanstack/react-router";
import { render } from "@testing-library/react";
import { type ReactElement, useState } from "react";
import { TooltipProvider } from "@/components/ui/tooltip";
import type { ListControls } from "./list-controls";
import type { ListChange } from "./use-list-state";

// Organizations with a custom field of each filter type, for the filter menu's and chips' tests.
const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const stages = uuid(900);
const base = { entityType: "organizations", position: 0, showInTable: true } as const;

export const ids = { headcount: uuid(1), founded: uuid(2), stage: uuid(3), remote: uuid(4), seed: uuid(901), seriesA: uuid(902) };

const custom: CustomFieldDefinition[] = [
  { ...base, id: ids.headcount, label: "Headcount", kind: "number", min: null, max: null },
  { ...base, id: ids.founded, label: "Founded", kind: "date", time: false },
  { ...base, id: ids.stage, label: "Stage", kind: "list", list: stages, several: false },
  { ...base, id: ids.remote, label: "Remote", kind: "checkbox" },
];

export const fields = listFieldsOf(resolveEntityType(organizationType, custom));

// Enough filterable fields that the menu gets a search.
export const manyFields = listFieldsOf(
  resolveEntityType(organizationType, [
    ...custom,
    ...[5, 6, 7, 8].map((n): CustomFieldDefinition => ({ ...base, id: uuid(n), label: `Flag ${n}`, kind: "checkbox" })),
  ]),
);

export const context: ListContext = {
  options: (list) =>
    list === stages
      ? [
          { id: ids.seed, name: "Seed", position: 0, color: "gray", extras: {} },
          { id: ids.seriesA, name: "Series A", position: 1, color: "gray", extras: {} },
        ]
      : [],
};

interface HarnessProps {
  view: (controls: ListControls) => ReactElement;
  initial: ListState;
  listFields: readonly ListField[];
  // Called with each state the list renders, so a test reads the latest.
  onState: (state: ListState) => void;
}

// Holds the list state as the URL would, and applies a change built from the state when it lands.
function Harness({ view, initial, listFields, onState }: HarnessProps) {
  const [state, setState] = useState(initial);
  onState(state);
  const onChange = (change: ListChange) =>
    setState((current) => ({ ...current, ...(typeof change === "function" ? change(current) : change) }));
  return view({ fields: listFields, state, onChange, context });
}

export function renderControls(view: HarnessProps["view"], filters: ListFilter[] = [], listFields: readonly ListField[] = fields) {
  let latest: ListState = { ...defaultListState(organizationType), filters };
  const initial = latest;
  const component = () => <Harness view={view} initial={initial} listFields={listFields} onState={(state) => (latest = state)} />;
  const router = createRouter({ routeTree: createRootRoute({ component }), history: createMemoryHistory() });
  render(
    <TooltipProvider>
      <RouterProvider router={router} />
    </TooltipProvider>,
  );
  return { filters: () => latest.filters };
}
