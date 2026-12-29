import {
  type BlockTimes,
  type CalendarMode,
  clockMinutes,
  copy,
  type DatedItem,
  type DateMoveTarget,
  datedItemsForField,
  type EntityRecord,
  isStoredField,
  isTimedCalendarField,
  type ListField,
  moveDateValue,
  type ResolvedEntityType,
  settingDefaults,
  taskDayField,
  taskType,
} from "@nextrole/shared";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { type ReactNode, useCallback, useDeferredValue, useMemo, useRef, useState } from "react";
import { browserTimeZone } from "../api/client";
import { type LoadingQuery, loadFailure } from "../api/query-client";
import { Calendar, type CalendarHead, type HeadLook, itemLabel, nounsOf, type WeekItems } from "../calendar/Calendar";
import { CalendarSteps } from "../calendar/CalendarSteps";
import { DayTasksSurface, type OpenDay } from "../calendar/DayTasks";
import { dayName } from "../calendar/item-parts";
import { headDays, monthCells } from "../calendar/layout";
import type { MonthAdd } from "../calendar/MonthGrid";
import { besideWindow, dayFromSearch, useDayNavigation, useDrilledFocus } from "../calendar/navigation";
import { CalendarModeSwitch } from "../calendar/ViewSwitch";
import { viewShape } from "../calendar/views";
import { useFitHeight } from "../components/fit-height";
import { LoadError } from "../components/LoadError";
import { usePager } from "../components/pager";
import type { Step } from "../components/swipe";
import { newLabel, newPath, recordPath } from "../entities/paths";
import { useBelow } from "../hooks/use-below";
import { useToday } from "../hooks/use-today";
import { useSettings } from "../settings/api";
import type { CardMoves } from "./use-card-moves";
import { drilledInto } from "./use-list-state";

type Search = Record<string, unknown>;

interface EntityCalendarProps {
  type: ResolvedEntityType | undefined;
  field: ListField | undefined;
  mode: CalendarMode;
  onModeChange: (mode: CalendarMode) => void;
  records: readonly EntityRecord[] | undefined;
  query: LoadingQuery<unknown>;
  name: (record: EntityRecord) => string;
  move: CardMoves["move"];
  errorTitle: string;
  empty: ReactNode;
  preview?: boolean;
}

const noItems: readonly DatedItem[] = [];
const neverResize = () => false;

export function EntityCalendar({ type, field, mode, onModeChange, records, query, name, move, errorTitle, empty, preview = false }: EntityCalendarProps) {
  const settings = { ...settingDefaults, ...useSettings().data };
  const today = useToday();
  const phone = useBelow("md");
  const navigate = useNavigate();
  const search: Search = useSearch({ strict: false });
  const day = preview ? today : dayFromSearch(search, today);
  const timedField = isTimedCalendarField(field);
  const effectiveMode: CalendarMode = timedField ? mode : "month";
  const shownMode = useDeferredValue(effectiveMode);
  const month = shownMode === "month";
  const { weekStart } = settings;
  const shape = useMemo(() => viewShape(shownMode, weekStart), [shownMode, weekStart]);
  const { oneDay } = shape;
  const start = shape.first(day);
  const days = useMemo(() => shape.days(start), [shape, start]);
  const headLook: HeadLook = oneDay ? "summary" : phone ? "counts" : "names";
  const timeZone = browserTimeZone();
  const ownField = field?.field ?? null;
  const editable = !preview && ownField !== null && isStoredField(ownField);
  const busy = records === undefined || type === undefined || ownField === null;
  const failure = loadFailure(query);

  const itemsFor = useCallback(
    (paneDays: readonly string[]): readonly DatedItem[] => {
      if (!type || !ownField || !records || paneDays.length === 0) return noItems;
      const from = paneDays[0] as string;
      const to = paneDays.at(-1) as string;
      return datedItemsForField(type, ownField, records, { from, to, timeZone, weekStart }, today, name);
    },
    [type, ownField, records, timeZone, weekStart, today, name],
  );

  const items = useMemo(() => itemsFor(days), [itemsFor, days]);
  const nounOf = useMemo(() => (type ? nounsOf([type]) : () => ""), [type]);
  const labelOf = useCallback((item: DatedItem) => itemLabel(item, nounOf(item), timeZone), [nounOf, timeZone]);
  const hours = useMemo(() => ({ from: clockMinutes(settings.calendarFrom), to: clockMinutes(settings.calendarTo) }), [settings.calendarFrom, settings.calendarTo]);
  const snap = Number(settings.calendarSnap);
  const byId = useMemo(() => new Map((records ?? []).map((record) => [record.id, record])), [records]);

  const { goToday, goStep } = useDayNavigation(shape, today, { state: true });
  const [switched, setSwitched] = useState<CalendarMode | null>(null);
  const pickMode = (picked: CalendarMode) => {
    setSwitched(picked);
    onModeChange(picked);
  };

  const noteDrill = useDrilledFocus(preview ? null : shownMode);
  const drill = (on: string, opener: HTMLElement) => {
    noteDrill(on, opener);
    setSwitched("day");
    void navigate({ to: ".", search: (current: Search) => drilledInto(current, on), state: true, resetScroll: false });
  };

  const [openDay, setOpenDay] = useState<OpenDay | null>(null);
  const press = useCallback((pressed: string, anchor: HTMLElement, overBlocks: boolean) => setOpenDay({ day: pressed, anchor, open: true, overBlocks }), []);
  const head: CalendarHead = { openDay: oneDay || !timedField ? undefined : drill, openMore: press, openTasks: press, look: headLook };

  const frame = useRef<HTMLDivElement>(null);
  const pager = usePager(frame, start, goStep, { can: () => !preview, scope: shownMode });
  const besidePane = (step: Step): WeekItems | null => {
    if (preview) return null;
    const pane = besideWindow(pager, shape, start, step);
    if (!pane.drawn) return null;
    const paneDays = shape.days(pane.start);
    return { days: paneDays, items: itemsFor(paneDays), busy };
  };
  const previous = besidePane(-1);
  const next = besidePane(1);

  const onOpen = useCallback(
    (opened: DatedItem) => {
      if (preview || !type) return;
      void navigate({ to: recordPath(type, opened.id) });
    },
    [preview, type, navigate],
  );

  const canMove = useCallback((item: DatedItem) => editable && item.ahead !== true, [editable]);

  const reschedule = useCallback(
    (item: DatedItem, target: DateMoveTarget) => {
      if (!editable || !ownField) return undefined;
      const record = byId.get(item.id);
      if (!record) return undefined;
      const value = moveDateValue(ownField, record.values[ownField.key], target, timeZone);
      move(record, ownField.key, value, item.title);
      return undefined;
    },
    [editable, ownField, byId, timeZone, move],
  );

  const onPlace = useCallback((placed: DatedItem, times: BlockTimes) => reschedule(placed, { at: times.start }), [reschedule]);
  const onMoveDay = useCallback((moved: DatedItem, targetDay: string) => reschedule(moved, { day: targetDay }), [reschedule]);

  const onSlotCreate = useCallback(
    (times: BlockTimes) => {
      if (!editable || !type || !ownField) return;
      void navigate({ to: newPath(type), search: { [ownField.key]: times.start } });
    },
    [editable, type, ownField, navigate],
  );

  const isTasks = type?.slug === taskType.slug;
  const addInlineTask = isTasks && ownField?.key === taskDayField.key;
  const monthAdd = useMemo<MonthAdd | undefined>(() => {
    if (!editable || !type || !ownField) return undefined;
    if (addInlineTask) return { direct: (on, anchor) => setOpenDay({ day: on, anchor, open: true, overBlocks: false, adding: true }) };
    return { direct: (on) => void navigate({ to: newPath(type), search: { [ownField.key]: on } }) };
  }, [editable, type, ownField, addInlineTask, navigate]);

  const sheet = useMemo(() => {
    if (!openDay || !type) return null;
    if (month) {
      const dayItems = monthCells(items, [openDay.day], timeZone).get(openDay.day) ?? [];
      if (isTasks) return { tasks: dayItems, others: [] };
      return { tasks: [], others: dayItems.length > 0 ? [{ key: field?.key ?? type.slug, label: field?.label ?? type.labels.title.many, items: dayItems }] : [] };
    }
    const { chips, tasks } = headDays(items, [openDay.day], timeZone, openDay.overBlocks).get(openDay.day) ?? { chips: [], tasks: [] };
    const others = chips.length > 0 ? [{ key: field?.key ?? type.slug, label: field?.label ?? type.labels.title.many, items: chips }] : [];
    return { tasks, others };
  }, [openDay, type, month, items, timeZone, isTasks, field]);

  const fit = useFitHeight(frame, phone && !preview, "var(--spacing-calendar-min)");
  const range = shape.title(start, today.slice(0, 4), phone);

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <div data-slot="list-calendar-bar" className="flex shrink-0 items-center gap-buttons border-b px-edge py-list-toolbar-rows">
        <p aria-live="polite" className={phone ? "me-auto min-w-0 truncate text-group-title" : "min-w-0 truncate text-group-title"}>
          {range}
        </p>
        <CalendarSteps shape={shape} onToday={() => pager.to(shape.first(today), goToday)} onStep={pager.step} className={phone ? "" : "me-auto"} />
        {!phone && timedField && <CalendarModeSwitch mode={effectiveMode} onChange={pickMode} />}
      </div>
      <div ref={frame} style={fit} data-view-switched={switched === shownMode ? shownMode : undefined} className="flex min-h-0 min-w-0 flex-1 touch-pan-y touch-pinch-zoom flex-col">
        {failure && records === undefined ? (
          <LoadError title={errorTitle} error={failure} onRetry={() => void query.refetch()} />
        ) : records?.length === 0 ? (
          empty
        ) : (
          <Calendar
            days={days}
            items={items}
            busy={busy && failure === null}
            previous={previous}
            next={next}
            month={month}
            add={month ? monthAdd : undefined}
            timeZone={timeZone}
            today={today}
            hours={hours}
            snap={snap}
            selected={null}
            draft={null}
            labelOf={labelOf}
            head={head}
            onOpen={onOpen}
            onDraft={editable && timedField ? onSlotCreate : undefined}
            onPlace={onPlace}
            onMoveDay={onMoveDay}
            canMove={canMove}
            canResize={neverResize}
            canDraft={false}
          />
        )}
      </div>
      {openDay && sheet && type && (
        <DayTasksSurface
          opened={openDay}
          title={dayName(openDay.day, today)}
          tasks={sheet.tasks}
          others={sheet.others}
          onGrid={false}
          adds={editable && addInlineTask}
          addAction={editable && !addInlineTask && ownField ? { label: newLabel(type), to: newPath(type), search: { [ownField.key]: openDay.day } } : undefined}
          emptyText={copy.lists.empty.none(type.labels.title.many)}
          today={today}
          timeZone={timeZone}
          onOpenChange={(open) => setOpenDay((was) => was && { ...was, open })}
        />
      )}
    </div>
  );
}
