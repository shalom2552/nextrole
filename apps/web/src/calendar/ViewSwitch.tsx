import { copy, type Settings } from "@nextrole/shared";
import { SegmentedControl, segmentedFill } from "../components/SegmentedControl";

export type CalendarView = Settings["calendarView"];

const options: readonly { value: CalendarView; label: string }[] = [
  { value: "day", label: copy.calendar.dayView },
  { value: "week", label: copy.calendar.weekView },
  { value: "month", label: copy.calendar.monthView },
  { value: "list", label: copy.calendar.listView },
];

export const isCalendarView = (value: unknown): value is CalendarView => options.some((option) => option.value === value);

export interface ViewChoice {
  view: CalendarView;
  onChange: (view: CalendarView) => void;
}

export function ViewSwitch({ view, onChange, fill = false }: ViewChoice & { fill?: boolean }) {
  return <SegmentedControl label={copy.calendar.view} options={options} value={view} onChange={onChange} className={fill ? segmentedFill : "shrink-0"} />;
}
