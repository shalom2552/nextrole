import { formatWeekdayOf, weekDays } from "@nextrole/shared";
import { useWeekStart } from "../settings/api";
import { SegmentedToggles } from "./SegmentedControl";

interface WeekdayTogglesProps {
  id?: string;
  label: string;
  value: readonly number[];
  invalid?: boolean;
  describedBy?: string;
  onChange: (days: number[]) => void;
}

export function WeekdayToggles({ value, onChange, ...props }: WeekdayTogglesProps) {
  const first = useWeekStart() === "monday" ? 1 : 0;
  const options = Array.from({ length: weekDays }, (_, at) => (at + first) % weekDays).map((weekday) => ({
    value: String(weekday),
    label: formatWeekdayOf(weekday, "long"),
    short: formatWeekdayOf(weekday, "short"),
  }));
  return (
    <SegmentedToggles
      {...props}
      options={options}
      value={value.map(String)}
      onChange={(picked) => {
        if (picked.length > 0) onChange(picked.map(Number));
      }}
    />
  );
}
