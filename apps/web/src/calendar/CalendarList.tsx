import { blockType, copy, type DatedItem, dayNumber, daysAfter, entityTypeOf, formatDay, isBlockItem, localDay, taskType, textSearch, wallInstant } from "@nextrole/shared";
import { CalendarIcon, CalendarRangeIcon, PlusIcon, SearchXIcon } from "lucide-react";
import { type ComponentProps, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { MoreMenu } from "../components/Actions";
import { EmptyState } from "../components/EmptyState";
import { calendarListScrollerProps } from "../components/page-scroller";
import { SkeletonLines } from "../components/SkeletonLines";
import { type RowPlace, type TimelineItem, TimelineRows } from "../components/TimelineRows";
import { LinkedRecordRow } from "../links/LinkedRecordRow";
import { entityLooks } from "../entities/look";
import { usePaletteHex } from "../option-lists/colors";
import { ColorDot, colorStyle } from "../option-lists/OptionBadge";
import { AddTaskRow } from "../tasks/AddTaskRow";
import { dayValues, TaskRow, Trailing } from "./DayTasks";
import { pieceKey } from "./layout";

export const listWeeksAtStart = 2;
const quietWeeks = 4;
const nearEnd = 0.5;

interface Placed {
  item: DatedItem;
  shown: DatedItem;
}

type ListRow = ({ kind: "item" } & Placed) | { kind: "add"; day: string };

const rowKey = (row: ListRow) => (row.kind === "item" ? `${row.item.type}:${pieceKey(row.item)}:${row.item.field}:${row.item.day}` : `add:${row.day}`);
const rowShape = (row: ListRow) => row.kind;

const timeOf = (item: DatedItem) => (item.at === null ? Number.NEGATIVE_INFINITY : Date.parse(item.at));
const byTime = ({ shown: a }: Placed, { shown: b }: Placed) => Number(a.done === true) - Number(b.done === true) || timeOf(a) - timeOf(b) || a.title.localeCompare(b.title);

function dayLabel(day: string, today: string) {
  if (day === today) return copy.common.when.today;
  if (day === daysAfter(today, 1)) return copy.common.when.tomorrow;
  return formatDay(day, { weekday: "long", month: "long", day: "numeric", ...(day.slice(0, 4) !== today.slice(0, 4) && { year: "numeric" }) });
}

function placeOf(item: DatedItem, start: string, timeZone: string): Placed & { day: string } {
  const runsInto = (day: string) => item.end !== null && (localDay(new Date(Date.parse(item.end) - 1).toISOString(), timeZone) ?? "") >= day;
  const day = item.day < start && isBlockItem(item) && runsInto(start) ? start : item.day;
  const carried = isBlockItem(item) && item.at !== null && (localDay(item.at, timeZone) ?? day) < day;
  return { item, shown: carried ? { ...item, day, at: wallInstant(day, 0, timeZone) } : item, day };
}

const shortDay = (day: string, today: string) => formatDay(day, { month: "short", day: "numeric", ...(day.slice(0, 4) !== today.slice(0, 4) && { year: "numeric" }) });

export interface CalendarListProps {
  start: string;
  items: readonly DatedItem[] | undefined;
  through: string | null;
  reading: boolean;
  search: string;
  today: string;
  timeZone: string;
  selected: string | null;
  addsTasks: boolean;
  labelOf: (item: DatedItem) => string;
  onOpen: (item: DatedItem) => void;
  onAddBlock: (day: string) => void;
  onLater: (weeks: number) => void;
  onClearSearch: () => void;
  hiding: boolean;
  onShowAll: () => void;
}

export function CalendarList({
  start,
  items,
  through,
  reading,
  search,
  today,
  timeZone,
  selected,
  addsTasks,
  labelOf,
  onOpen,
  onAddBlock,
  onLater,
  onClearSearch,
  hiding,
  onShowAll,
}: CalendarListProps) {
  const [adding, setAdding] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const focusAdding = useCallback(() => box.current?.querySelector<HTMLElement>("[data-adding] :is(input, textarea)")?.focus(), []);
  const hexOf = usePaletteHex();
  const days = useMemo(() => {
    const matches = textSearch(search);
    const byDay = new Map<string, Placed[]>();
    for (const item of items ?? []) {
      const { day, ...placed } = placeOf(item, start, timeZone);
      if (day < start || (through !== null && day > through) || (matches && !matches(item.title))) continue;
      byDay.set(day, [...(byDay.get(day) ?? []), placed]);
    }
    if (adding !== null && adding >= start && !byDay.has(adding)) byDay.set(adding, []);
    return [...byDay].sort(([a], [b]) => a.localeCompare(b)).map(([day, dayItems]) => ({ day, items: dayItems.sort(byTime) }));
  }, [items, start, through, search, adding, timeZone]);

  const rows = useMemo(
    () =>
      days.flatMap(({ day, items: dayItems }): TimelineItem<ListRow>[] => {
        const label = dayLabel(day, today);
        const actions = [
          { label: copy.records.page.new(copy.terms.block), icon: entityLooks[blockType.slug].icon, onClick: () => onAddBlock(day) },
          ...(addsTasks ? [{ label: copy.records.tasks.add, icon: entityLooks[taskType.slug].icon, onClick: () => setAdding(day), afterClose: focusAdding }] : []),
        ];
        return [
          {
            kind: "band",
            key: day,
            label,
            count: dayItems.length,
            end: (
              <span className="ms-auto flex shrink-0">
                <MoreMenu actions={actions} label={copy.calendar.addOn(label)} look="ghost" icon={PlusIcon} trigger={{ "data-day": day }} />
              </span>
            ),
          },
          ...(adding === day ? [{ kind: "row", row: { kind: "add", day } } as const] : []),
          ...dayItems.map((placed) => ({ kind: "row", row: { kind: "item", ...placed } }) as const),
        ];
      }),
    [days, today, addsTasks, adding, onAddBlock, focusAdding],
  );

  const [atEnd, setAtEnd] = useState(false);
  const measureEnd = useCallback(() => {
    const scroller = box.current;
    if (scroller) setAtEnd(scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight <= scroller.clientHeight * nearEnd);
  }, []);
  const content = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    measureEnd();
    const observer = new ResizeObserver(measureEnd);
    for (const element of [box.current, content.current]) if (element) observer.observe(element);
    return () => observer.disconnect();
  }, [measureEnd]);
  const lastDay = days.at(-1)?.day ?? daysAfter(start, -1);
  const quiet = through !== null && dayNumber(through) - dayNumber(lastDay) >= quietWeeks * 7;
  const loads = atEnd && !reading && !quiet;
  useEffect(() => {
    if (loads && through !== null) onLater(1);
  }, [loads, through, onLater]);

  const pressing = useRef(false);
  useEffect(() => {
    const down = () => {
      pressing.current = true;
    };
    const up = () => {
      pressing.current = false;
    };
    window.addEventListener("pointerdown", down, true);
    window.addEventListener("pointerup", up, true);
    window.addEventListener("pointercancel", up, true);
    return () => {
      window.removeEventListener("pointerdown", down, true);
      window.removeEventListener("pointerup", up, true);
      window.removeEventListener("pointercancel", up, true);
    };
  }, []);
  const closeAdding = (day: string, refocus: boolean) => {
    if (refocus) box.current?.querySelector<HTMLElement>(`[data-day="${day}"]`)?.focus();
    if (refocus) return setAdding(null);
    const close = () => setTimeout(() => setAdding(null));
    if (!pressing.current) return close();
    window.addEventListener("pointerup", close, { once: true });
    window.addEventListener("pointercancel", close, { once: true });
  };

  const renderRow = (row: ListRow, { index, measure }: RowPlace) => {
    const key = rowKey(row);
    if (row.kind === "add")
      return (
        <li key={key} ref={measure} data-index={index} data-adding>
          <AddTaskRow values={dayValues(row.day)} inCard ruled={false} onClose={(refocus) => closeAdding(row.day, refocus)} />
        </li>
      );
    const { item, shown } = row;
    const placed = { "data-index": index } as ComponentProps<"li">;
    if (item.type === taskType.slug) return <TaskRow key={key} ref={measure} item={placed} task={shown} today={today} timeZone={timeZone} />;
    const type = isBlockItem(item) ? blockType : entityTypeOf(item.type);
    if (!type) return null;
    const Icon = entityLooks[type.slug]?.icon;
    const piece = pieceKey(item);
    return (
      <LinkedRecordRow
        key={key}
        ref={measure}
        type={type}
        id={item.id}
        title={item.title}
        avatar={false}
        done={item.done === true}
        lead={isBlockItem(item) ? <BlockLead routine={item.routine === true} hex={hexOf(item.color)} /> : Icon && <Icon aria-hidden className="size-row-lead text-muted-foreground" />}
        trailing={<Trailing task={shown} today={today} timeZone={timeZone} />}
        press={isBlockItem(item) ? { "aria-label": labelOf(item), "data-item-type": item.type, "data-item-id": piece, onClick: () => onOpen(item) } : undefined}
        item={{ ...placed, ...(isBlockItem(item) && piece === selected && { "data-state": "selected" }) }}
        inCard
        ruled={false}
      />
    );
  };

  const from = shortDay(start, today);
  const to = through === null ? from : shortDay(through, today);
  const empty = items !== undefined && days.length === 0 && quiet;
  const showLater = () => {
    if (!reading) onLater(quietWeeks);
  };
  return (
    <div ref={box} data-slot="calendar-list" {...calendarListScrollerProps} onScroll={measureEnd} className="min-h-0 flex-1 overflow-y-auto">
      <div ref={content} className="flex min-h-full flex-col">
        {items === undefined ? (
          <SkeletonRows />
        ) : empty ? (
          search === "" ? (
            <EmptyState icon={CalendarIcon} title={copy.calendar.listEmpty} description={hiding ? copy.calendar.listHiddenBody(from, to) : copy.calendar.listEmptyBody(from, to)}>
              {hiding && <Button onClick={onShowAll}>{copy.calendar.showAll}</Button>}
              <Button variant="outline" aria-disabled={reading} onClick={showLater}>
                {copy.calendar.showLater}
              </Button>
            </EmptyState>
          ) : (
            <EmptyState icon={SearchXIcon} title={copy.common.noMatchesTitle} description={copy.calendar.listNoMatchesBody(search, from, to)}>
              <Button variant="outline" onClick={onClearSearch}>
                {copy.lists.search.clear}
              </Button>
            </EmptyState>
          )
        ) : (
          <TimelineRows items={rows} rowShape={rowShape} rowKey={rowKey} renderRow={renderRow} />
        )}
        {items !== undefined && reading && !quiet && <SkeletonRows />}
        {items !== undefined && !empty && quiet && (
          <div data-fill-row className="flex justify-center px-card py-message-y">
            <Button variant="outline" aria-disabled={reading} onClick={showLater}>
              {copy.calendar.showLater}
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}

function SkeletonRows() {
  return (
    <div aria-hidden className="flex flex-col gap-rows px-card py-linked-row-y">
      <SkeletonLines captions={0} />
      <SkeletonLines captions={0} />
      <SkeletonLines captions={0} />
    </div>
  );
}

function BlockLead({ routine, hex }: { routine: boolean; hex: string | undefined }) {
  if (!routine) return <ColorDot hex={hex} className="size-group-dot" />;
  return <CalendarRangeIcon aria-hidden data-slot="routine-mark" style={colorStyle(hex)} className="size-row-lead text-(--option-color)" />;
}
