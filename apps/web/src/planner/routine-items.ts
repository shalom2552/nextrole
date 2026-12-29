import {
  type BlockTimes,
  blockType,
  clockMinutes,
  type DatedItem,
  minutesInDay,
  type RoutineBlock,
  type RoutineEdits,
  routineEdits,
  routineLength,
  routineTimes,
  wallClock,
  weekdayOf,
  zonedWall,
} from "@nextrole/shared";
import { startKey } from "../calendar/panel-block";

const hourMinutes = 60;

export function routineItems(blocks: readonly RoutineBlock[], days: readonly string[], timeZone: string): DatedItem[] {
  return blocks.flatMap((block) =>
    days
      .filter((day) => block.days.includes(weekdayOf(day)))
      .map((day) => {
        const { start, end } = routineTimes(block, day, timeZone);
        return { type: blockType.slug, id: block.id, title: block.name, field: startKey, day, at: start, end, color: block.color };
      }),
  );
}

export const firstDayOf = (weekdays: readonly number[], days: readonly string[]) => days.find((day) => weekdays.includes(weekdayOf(day))) ?? days[0];

export const clocksOf = (times: BlockTimes, timeZone: string) => ({ start: wallClock(zonedWall(times.start, timeZone).minutes), end: wallClock(zonedWall(times.end, timeZone).minutes) });

export function placedEdits(block: RoutineBlock, item: DatedItem, times: BlockTimes, timeZone: string): RoutineEdits | "taken" | null {
  const from = weekdayOf(item.day);
  const to = weekdayOf(zonedWall(times.start, timeZone).day);
  if (to !== from && block.days.includes(to)) return "taken";
  return routineEdits(block, { ...clocksOf(times, timeZone), days: block.days.map((day) => (day === from ? to : day)) });
}

export function addStart(blocks: readonly RoutineBlock[], day: string, hours: { from: number; to: number }): number {
  const weekday = weekdayOf(day);
  const ends = blocks.filter((block) => block.days.includes(weekday)).map((block) => (clockMinutes(block.end) <= clockMinutes(block.start) ? minutesInDay : clockMinutes(block.end)));
  return Math.max(0, Math.min(hours.to - hourMinutes, Math.max(hours.from, ...ends)));
}

export const weeklyHours = (blocks: readonly RoutineBlock[]) => blocks.reduce((sum, block) => sum + routineLength(block) * block.days.length, 0) / hourMinutes;

export function countByDay(items: readonly DatedItem[]): ReadonlyMap<string, number> {
  const counts = new Map<string, number>();
  for (const item of items) counts.set(item.day, (counts.get(item.day) ?? 0) + 1);
  return counts;
}
