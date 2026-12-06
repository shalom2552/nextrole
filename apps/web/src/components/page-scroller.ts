import { SharedValue, useAnyCounted, useCountWhile } from "@/lib/shared-value";
import { useBelow } from "../hooks/use-below";

const attribute = "data-page-scroller";
const marked = `[${attribute}]`;
export const pageScrollerProps = { [attribute]: "" };
const configAttribute = "data-config-scroller";
export const configScrollerProps = { [configAttribute]: "", tabIndex: -1 };
const recordMainAttribute = "data-record-main-scroller";
export const recordMainScrollerProps = { [recordMainAttribute]: "", tabIndex: -1 };
const recordPanelAttribute = "data-record-panel-scroller";
export const recordPanelScrollerProps = { [recordPanelAttribute]: "" };
export const mainColumnSelector = `[${recordMainAttribute}], [${configAttribute}]`;
const listTable = '[data-slot="table-frame"] > [data-slot="table-container"]';
const dashboardAttribute = "data-dashboard-scroller";
export const dashboardScrollerProps = { [dashboardAttribute]: "", tabIndex: -1 };
const kanbanColumnAttribute = "data-kanban-column-scroller";
export const kanbanColumnScrollerProps = { [kanbanColumnAttribute]: "" };
export const kanbanColumnSelector = `[${kanbanColumnAttribute}]`;
const kanbanBoard = '[data-slot="kanban"]';
export const pageScrollerSelectors = [marked, `[${configAttribute}]`, `[${recordMainAttribute}]`, `[${recordPanelAttribute}]`, `[${dashboardAttribute}]`, listTable, kanbanBoard];

export function focusMainColumnIfLost() {
  if (document.activeElement && document.activeElement !== document.body) return;
  document.querySelector<HTMLElement>(mainColumnSelector)?.focus({ preventScroll: true });
}

const scrollsPage = { "data-scrolls-page": "" };
const innerScrollers = new SharedValue(0);

export function useScrollsPage() {
  return useAnyCounted(innerScrollers) ? undefined : scrollsPage;
}

export function useInnerScrollsPage(scrolls = true) {
  const wide = !useBelow("md");
  useCountWhile(innerScrollers, scrolls && wide);
  return scrolls && wide ? scrollsPage : undefined;
}
