import { copy, formatWeekdayOf, weekdayOf } from "@nextrole/shared";
import { Tabs } from "radix-ui";
import { weekdayName } from "../calendar/Calendar";
import { DayTab } from "../calendar/DayTab";

export function WeekdayStrip({ days, counts }: { days: readonly string[]; counts: ReadonlyMap<string, number> | null }) {
  return (
    <Tabs.List aria-label={copy.planner.weekdays} className="grid grid-cols-7 rounded-card border p-segment">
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
    </Tabs.List>
  );
}
