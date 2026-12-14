import { copy, formatWeekdayOf, weekdayOf } from "@nextrole/shared";
import { weekdayName } from "../calendar/Calendar";
import { DayTab, DayTabList } from "../calendar/DayTab";

export function WeekdayStrip({ days, value, counts }: { days: readonly string[]; value: string; counts: ReadonlyMap<string, number> | null }) {
  return (
    <DayTabList days={days} value={value} aria-label={copy.planner.weekdays} className="rounded-card border">
      {days.map((day) => {
        const name = weekdayName(day);
        const count = counts && (counts.get(day) ?? 0);
        return (
          <DayTab
            key={day}
            value={day}
            label={count === null ? name : copy.calendar.planDay(name, count)}
            face={formatWeekdayOf(weekdayOf(day), "short")}
            count={count === null ? "" : String(count)}
          />
        );
      })}
    </DayTabList>
  );
}
