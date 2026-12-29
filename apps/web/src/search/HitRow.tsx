import {
  blockTimes,
  blockType,
  copy,
  type EntityRecord,
  type EntityType,
  formatClockRange,
  formatDay,
  formatWeekdayOf,
  isArchived,
  type RecordHit,
  readReminder,
  recordIdentity,
  routineStatus,
  zonedWall,
} from "@nextrole/shared";
import { browserTimeZone } from "../api/client";
import { ArchivedMark } from "../components/ArchivedMark";
import { PickerChoiceItem, PickerItemLines, pickerTwoLines } from "../components/picker/PickerMenu";
import { entityIcon } from "../entities/look";
import { SubtitleCell } from "../entities/SubtitleCell";

export const hitValue = (hit: RecordHit) => `${hit.type}:${hit.record.id}`;

function blockWhen(record: EntityRecord): string | null {
  const times = blockTimes(record.values);
  if (!times) return null;
  const timeZone = browserTimeZone();
  const range = formatClockRange(times.start, times.end, timeZone);
  if (routineStatus(record.values) === "live") {
    const days = readReminder(record.values.start)?.days ?? [];
    return [copy.terms.routineBlock.title.one, copy.records.notes.rule.dayList(days.map((day) => formatWeekdayOf(day, "short"))), range].join(copy.common.separator);
  }
  const day = zonedWall(times.start, timeZone).day;
  return `${blockType.labels.title.one}${copy.common.separator}${copy.calendar.dayAt(formatDay(day, { weekday: "short", month: "short", day: "numeric" }), range)}`;
}

interface HitRowProps {
  value: string;
  type: EntityType;
  record: EntityRecord;
  checked?: boolean;
  mixed?: boolean;
  old?: boolean;
  touch: boolean;
  onSelect: () => void;
}

export function HitRow({ value, type, record, checked, mixed = true, old = false, touch, onSelect }: HitRowProps) {
  const Icon = entityIcon(type);
  const { title, subtitle } = recordIdentity(type, record);
  const twoLines = subtitle !== null || mixed;
  const when = type.slug === blockType.slug ? blockWhen(record) : null;
  const detail = when ?? <SubtitleCell subtitle={subtitle} values={record.values} fallback={mixed ? type.labels.title.one : null} />;
  return (
    <PickerChoiceItem
      value={value}
      checked={checked}
      disabled={old}
      touch={touch}
      className={twoLines ? pickerTwoLines : undefined}
      lead={<Icon className="size-icon opacity-menu-icon" />}
      onSelect={onSelect}
    >
      <PickerItemLines name={title} detail={detail} />
      {isArchived(record) && <ArchivedMark />}
    </PickerChoiceItem>
  );
}
