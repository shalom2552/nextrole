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
export const dashboardScrollerSelector = `[${dashboardAttribute}]`;
const kanbanColumnAttribute = "data-kanban-column-scroller";
export const kanbanColumnScrollerProps = { [kanbanColumnAttribute]: "" };
export const kanbanColumnSelector = `[${kanbanColumnAttribute}]`;
const kanbanBoard = '[data-slot="kanban"]';
const dockedPanelAttribute = "data-docked-panel-scroller";
export const dockedPanelScrollerProps = { [dockedPanelAttribute]: "" };
const plannerGoalsAttribute = "data-planner-goals-scroller";
export const plannerGoalsScrollerProps = { [plannerGoalsAttribute]: "" };
const calendarListAttribute = "data-calendar-list-scroller";
export const calendarListScrollerProps = { [calendarListAttribute]: "" };
export const pageScrollerSelectors = [
  marked,
  `[${configAttribute}]`,
  `[${recordMainAttribute}]`,
  `[${recordPanelAttribute}]`,
  dashboardScrollerSelector,
  listTable,
  kanbanBoard,
  `[${dockedPanelAttribute}]`,
  `[${plannerGoalsAttribute}]`,
];

export function focusMainColumnIfLost() {
  if (document.activeElement && document.activeElement !== document.body) return;
  document.querySelector<HTMLElement>(mainColumnSelector)?.focus({ preventScroll: true });
}

const windowScroller = () => document.scrollingElement ?? document.documentElement;

export function scrollerOf(element: Element): Element {
  for (let at = element.parentElement; at; at = at.parentElement) {
    const { overflowY } = getComputedStyle(at);
    if ((overflowY === "auto" || overflowY === "scroll") && at.scrollHeight > at.clientHeight) return at;
  }
  return windowScroller();
}

export function shownSpan(scroller: Element): { top: number; bottom: number } {
  const { top, bottom } = scroller === windowScroller() ? { top: 0, bottom: window.innerHeight } : scroller.getBoundingClientRect();
  const style = getComputedStyle(scroller);
  return { top: top + (Number.parseFloat(style.scrollPaddingTop) || 0), bottom: bottom - (Number.parseFloat(style.scrollPaddingBottom) || 0) };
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
