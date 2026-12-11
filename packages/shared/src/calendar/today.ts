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
}

export const todayQuery = ({ show, today, timeZone }: TodayAsked) => `${todayPath}?${new URLSearchParams({ show: String(show), today, timeZone })}`;

export interface TodayCut {
  items: DatedItem[];
  total: number;
}

export type MadeItem = UnnamedDatedItem & { made: string };

function todayOrder(timeZone: string) {
  const due = datedDueOrder(timeZone);
  return (a: MadeItem, b: MadeItem) => Number(a.overdue === undefined) - Number(b.overdue === undefined) || due(a, b) || byText(a.made, b.made) || byText(a.id, b.id);
}

export function todayCut(items: readonly MadeItem[], rest: number, show: number, timeZone: string): { items: UnnamedDatedItem[]; total: number } {
  const open = items.filter((item) => item.done !== true);
  return {
    items: open
      .toSorted(todayOrder(timeZone))
      .slice(0, show)
      .map(({ made: _, ...item }) => item),
    total: open.length + rest,
  };
}
