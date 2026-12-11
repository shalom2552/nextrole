import type { WeekStart } from "../days.js";
import { blockType } from "../entities/blocks.js";
import { taskType } from "../entities/tasks.js";
import type { EntitySlug } from "../registry.js";
import { byText, type DatedItem, datedDueOrder, type UnnamedDatedItem } from "./dated.js";

export const todayPath = "/api/today";

export const todayTypes: readonly EntitySlug[] = [blockType.slug as EntitySlug, taskType.slug as EntitySlug];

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

function todayOrder(timeZone: string) {
  const due = datedDueOrder(timeZone);
  return (a: UnnamedDatedItem, b: UnnamedDatedItem) => Number(a.overdue === undefined) - Number(b.overdue === undefined) || due(a, b) || byText(a.id, b.id);
}

export function todayCut(items: readonly UnnamedDatedItem[], rest: number, show: number, timeZone: string): { items: UnnamedDatedItem[]; total: number } {
  const open = items.filter((item) => item.done !== true);
  return { items: open.toSorted(todayOrder(timeZone)).slice(0, show), total: open.length + rest };
}
