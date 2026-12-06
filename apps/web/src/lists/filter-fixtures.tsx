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
} from "@nextrole/shared";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from "@tanstack/react-router";
import { render } from "@testing-library/react";
import { type ReactElement, useState } from "react";
import { TooltipProvider } from "@/components/ui/tooltip";
import type { BoardDisplay } from "./board-columns";
import { DisplayButton } from "./DisplayButton";
import type { ListControls } from "./list-controls";
import type { ListChange } from "./use-list-state";

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const stages = uuid(900);
const base = { entityType: "organizations", position: 0, showInTable: true, showOnCards: false, showOnCalendar: false } as const;

export const ids = { headcount: uuid(1), founded: uuid(2), stage: uuid(3), remote: uuid(4), referrer: uuid(10), stageList: stages, seed: uuid(901), seriesA: uuid(902), dana: uuid(801), eli: uuid(802) };

const custom: CustomFieldDefinition[] = [
  { ...base, id: ids.headcount, label: "Headcount", kind: "number", min: null, max: null },
  { ...base, id: ids.founded, label: "Founded", kind: "date", time: false },
  { ...base, id: ids.stage, label: "Stage", kind: "list", list: stages, several: false },
  { ...base, id: ids.remote, label: "Remote", kind: "checkbox" },
];

export const fields = listFieldsOf(resolveEntityType(organizationType, custom));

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
  linked: () => [],
};

interface HarnessProps {
  view: (controls: ListControls) => ReactElement;
  initial: ListState;
  listFields: readonly ListField[];
  listContext: ListContext;
  onState: (state: ListState) => void;
}

function Harness({ view, initial, listFields, listContext, onState }: HarnessProps) {
  const [state, setState] = useState(initial);
  onState(state);
  const onChange = (change: ListChange) =>
    setState((current) => ({ ...current, ...(typeof change === "function" ? change(current) : change) }));
  return view({ fields: listFields, state, onChange, context: listContext });
}

function renderState(view: HarnessProps["view"], initial: ListState, listFields: readonly ListField[], listContext = context) {
  let latest = initial;
  const component = () => <Harness view={view} initial={initial} listFields={listFields} listContext={listContext} onState={(state) => (latest = state)} />;
  const router = createRouter({ routeTree: createRootRoute({ component }), history: createMemoryHistory() });
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <TooltipProvider>
        <RouterProvider router={router} />
      </TooltipProvider>
    </QueryClientProvider>,
  );
  return () => latest;
}

export function renderControls(view: HarnessProps["view"], filters: ListFilter[] = [], listFields: readonly ListField[] = fields, listContext = context) {
  const state = renderState(view, { ...defaultListState(organizationType), filters }, listFields, listContext);
  return { filters: () => state().filters };
}

export const relationFields = listFieldsOf(
  resolveEntityType(organizationType, [{ ...base, id: ids.referrer, label: "Referrer", kind: "relation", target: "contacts", several: false }]),
);

export const relationContext: ListContext = {
  ...context,
  linked: (field) =>
    field === ids.referrer
      ? [
          { id: ids.dana, name: "Dana Cole" },
          { id: ids.eli, name: "Eli Brandt" },
        ]
      : [],
};

export const builtInFields = listFieldsOf(resolveEntityType(organizationType, []));
export const nextControl = "Next control";

interface DisplayOptions {
  width?: number;
  initial?: Partial<ListState>;
  listFields?: readonly ListField[];
  disabled?: boolean;
  fixed?: boolean;
  switchable?: boolean;
  board?: (state: ListState) => BoardDisplay;
}

export function renderDisplay({
  width = window.innerWidth,
  initial = {},
  listFields = builtInFields,
  disabled = false,
  fixed = false,
  switchable = false,
  board,
}: DisplayOptions = {}) {
  window.innerWidth = width;
  const view = (controls: ListControls) => (
    <>
      <DisplayButton {...controls} touch={width < 768} disabled={disabled} fixed={fixed} switchable={switchable} board={board?.(controls.state)} />
      <button type="button">{nextControl}</button>
    </>
  );
  return { state: renderState(view, { ...defaultListState(organizationType), ...initial }, listFields) };
}
