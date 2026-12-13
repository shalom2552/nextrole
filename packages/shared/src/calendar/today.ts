import type { WeekStart } from "../days.js";
import { byText, type DatedItem, datedDueOrder, type UnnamedDatedItem } from "./dated.js";

export const todayPath = "/api/today";

export interface TodayAsked {
  show: number;
  today: string;
  timeZone: string;
  weekStart: WeekStart;
}

export const todayQuery = ({ show, today, timeZone, weekStart }: TodayAsked) => `${todayPath}?${new URLSearchParams({ show: String(show), today, timeZone, weekStart })}`;

export interface TodayCut {
  items: DatedItem[];
  total: number;
}

export function todayCut(items: readonly UnnamedDatedItem[], show: number, timeZone: string): { items: UnnamedDatedItem[]; total: number } {
  const due = datedDueOrder(timeZone);
  return { items: items.toSorted((a, b) => due(a, b) || byText(a.id, b.id)).slice(0, show), total: items.length };
}
