import { type CalendarMode, calendarModes, copy, type Settings } from "@nextrole/shared";
import { SegmentedControl, segmentedFill } from "../components/SegmentedControl";

export type CalendarView = Settings["calendarView"];

export const calendarModeLabels: Readonly<Record<CalendarMode, string>> = {
  day: copy.calendar.dayView,
  week: copy.calendar.weekView,
  month: copy.calendar.monthView,
};

const modeOptions: readonly { value: CalendarMode; label: string }[] = calendarModes.map((value) => ({ value, label: calendarModeLabels[value] }));

const options: readonly { value: CalendarView; label: string }[] = [...modeOptions, { value: "list", label: copy.calendar.listView }];

export const isCalendarView = (value: unknown): value is CalendarView => options.some((option) => option.value === value);

export interface ViewChoice {
  view: CalendarView;
  onChange: (view: CalendarView) => void;
}

export function ViewSwitch({ view, onChange, fill = false }: ViewChoice & { fill?: boolean }) {
  return <SegmentedControl label={copy.calendar.view} options={options} value={view} onChange={onChange} className={fill ? segmentedFill : "shrink-0"} />;
}

export function CalendarModeSwitch({ mode, onChange, fill = false }: { mode: CalendarMode; onChange: (mode: CalendarMode) => void; fill?: boolean }) {
  return <SegmentedControl label={copy.calendar.view} options={modeOptions} value={mode} onChange={onChange} className={fill ? segmentedFill : "shrink-0"} />;
}
