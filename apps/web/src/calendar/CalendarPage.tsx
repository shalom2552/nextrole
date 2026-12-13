import {
  clockMinutes,
  copy,
  type DatedItem,
  datedGroupOf,
  datedGroups,
  daysAfter,
  entityTypeOf,
  entityTypes,
  formatDay,
  formatDayRange,
  isBlockItem,
  isCalendarDay,
  resolveEntityType,
  type Settings,
  shownTypes,
  weekDays,
  weekOf,
} from "@nextrole/shared";
import { useLocation, useNavigate } from "@tanstack/react-router";
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { focusLost } from "@/lib/focus-lost";
import { browserTimeZone } from "../api/client";
import { loadFailure } from "../api/query-client";
import { useFitHeight } from "../components/fit-height";
import { useReturnedFrom } from "../components/history-trail";
import { IconButton } from "../components/IconButton";
import { Loaded, LoadError, LoadingBlock } from "../components/LoadError";
import { Page } from "../components/Page";
import { WithSidePanel } from "../components/page-parts";
import { usePager } from "../components/pager";
import type { Step } from "../components/swipe";
import { useAllCustomFields } from "../custom-fields/api";
import { recordPath } from "../entities/paths";
import { useBelow } from "../hooks/use-below";
import { useExit } from "../hooks/use-exit";
import { useToday } from "../hooks/use-today";
import { ToolbarShell } from "../lists/ToolbarShell";
import { useSettings } from "../settings/api";
import { useBesideDated, useDated, useDatedTicksForgotten } from "./api";
import { useBlockEditing } from "./block-editing";
import { Calendar, type CalendarHead, dayName, type HeadLook, itemLabel, nounsOf, shownOnly, type WeekItems } from "./Calendar";
import { CalendarPanel } from "./CalendarPanel";
import { type DayGroup, DayTasksSurface, type OpenDay } from "./DayTasks";
import { headDays } from "./layout";
import { calendarPath } from "./paths";
import { ShowMenu } from "./ShowMenu";
import { useHiddenGroups } from "./shown-groups";
import { type CalendarView, isCalendarView, ViewSwitch } from "./ViewSwitch";

type Search = Record<string, unknown>;

const noItems: readonly DatedItem[] = [];
const noMore: Readonly<Record<string, number>> = {};
const daysOf = (from: string, length: number) => Array.from({ length }, (_, index) => daysAfter(from, index));
const viewOnly = (search: Search): Search => (isCalendarView(search.view) ? { view: search.view } : {});
const dayOf = (search: Search, today: string) => (isCalendarDay(search.day) ? search.day : today);
const lengthOf = (view: CalendarView) => (view === "day" ? 1 : weekDays);

export function CalendarPage() {
  const settings = useSettings();
  if (settings.data) return <CalendarDays settings={settings.data} />;
  return (
    <Page title={copy.app.nav.calendar} layout="fill">
      <Loaded query={settings} title={copy.app.settings.loadError} loading={<LoadingBlock size="card" className="m-edge" />}>
        {() => null}
      </Loaded>
    </Page>
  );
}

function useDatedKinds() {
  const definitions = useAllCustomFields(shownTypes).data;
  return useMemo(() => {
    const resolved = entityTypes.map((type) => resolveEntityType(type, definitions ?? []));
    const groups = datedGroups(resolved);
    const allDay = (field: { type: string; field: string }) =>
      resolved.find((type) => type.slug === field.type)?.fields.some((each) => each.key === field.field && each.kind === "reminder" && each.allDay === true) === true;
    const tasks = groups.find((group) => group.fields.some(allDay))?.key ?? null;
    return { groups, tasks, nounOf: nounsOf(resolved) };
  }, [definitions]);
}

type ItemsOf = (all: readonly DatedItem[] | undefined) => readonly DatedItem[];

interface BesideRange {
  start: string;
  length: number;
  drawn: boolean;
}

function useBesideRange({ start, length, drawn }: BesideRange, settings: Settings, timeZone: string, itemsOf: ItemsOf): WeekItems | null {
  const { from, to } = weekOf(start, settings.weekStart);
  const { weekStart } = settings;
  const range = useMemo(() => ({ from, to, timeZone, weekStart }), [from, to, timeZone, weekStart]);
  const read = useBesideDated(range, drawn).data;
  const answered = read?.items;
  const more = read?.more ?? noMore;
  const days = useMemo(() => daysOf(start, length), [start, length]);
  const items = useMemo(() => itemsOf(answered), [itemsOf, answered]);
  const busy = answered === undefined;
  return useMemo(() => (drawn ? { days, items, more, busy } : null), [drawn, days, items, more, busy]);
}

function CalendarDays({ settings }: { settings: Settings }) {
  const today = useToday();
  const phone = useBelow("md");
  const navigate = useNavigate();
  const search = useLocation({ select: (location): Search => location.search });
  const day = dayOf(search, today);
  const view = isCalendarView(search.view) ? search.view : phone ? "day" : settings.calendarView;
  const { from, to } = weekOf(day, settings.weekStart);
  const length = lengthOf(view);
  const start = length === 1 ? day : from;
  const days = useMemo(() => daysOf(start, length), [start, length]);
  const headLook: HeadLook = !phone ? "names" : length > 1 ? "counts" : "summary";
  const timeZone = browserTimeZone();
  const { weekStart } = settings;
  const ahead = useMemo(() => [-weekDays, weekDays].map((by) => ({ from: daysAfter(from, by), to: daysAfter(to, by), timeZone, weekStart })), [from, to, timeZone, weekStart]);
  const week = useMemo(() => ({ from, to, timeZone, weekStart }), [from, to, timeZone, weekStart]);
  const dated = useDated(week, ahead);
  useDatedTicksForgotten();
  const failure = loadFailure(dated);
  const kinds = useDatedKinds();
  const { hidden, toggle, showAll } = useHiddenGroups();
  const answered = dated.data?.items;
  const [openDay, setOpenDay] = useState<OpenDay | null>(null);
  const tasksShown = kinds.tasks !== null && !hidden.has(kinds.tasks);
  const press = useCallback((pressed: string, anchor: HTMLElement) => setOpenDay({ day: pressed, anchor, open: true }), []);
  const itemsOf = useCallback<ItemsOf>((all) => (all ? all.filter((each) => !hidden.has(datedGroupOf(each, kinds.groups)?.key ?? "")) : noItems), [hidden, kinds.groups]);
  const shown = useMemo(() => itemsOf(answered), [itemsOf, answered]);
  const more = dated.data?.more ?? noMore;
  const dockFrom = length === 1 ? "lg" : "xl";
  const docks = !useBelow(dockFrom);
  const hours = useMemo(() => ({ from: clockMinutes(settings.calendarFrom), to: clockMinutes(settings.calendarTo) }), [settings.calendarFrom, settings.calendarTo]);
  const snap = Number(settings.calendarSnap);
  const editing = useBlockEditing({ dated, shown, days, today, timeZone, weekStart, hours, snap });
  const { items, leavePanel } = editing;

  const goToday = () => navigate({ to: calendarPath, search: viewOnly, replace: true, resetScroll: false });
  const pagerOptions = { can: () => !editing.unsaved };
  const goStep = (by: Step) =>
    navigate({ to: calendarPath, search: (current: Search) => ({ ...viewOnly(current), day: daysAfter(dayOf(current, today), by * length) }), replace: true, resetScroll: false });
  const [switched, setSwitched] = useState<CalendarView | null>(null);
  const pickView = (picked: CalendarView, on = picked === "day" ? editing.blockDay : null) => {
    setSwitched(picked);
    void navigate({
      to: calendarPath,
      search: (current: Search) => ({ ...current, view: picked, ...(on && { day: on }) }),
      state: true,
      replace: true,
      resetScroll: false,
    });
  };
  const head: CalendarHead = { openDay: length > 1 ? (on) => pickView("day", on) : undefined, openMore: press, adds: tasksShown, look: headLook };
  const sheet = useMemo(() => {
    if (!openDay) return null;
    const { chips, tasks } = headDays(items, [openDay.day], timeZone).get(openDay.day) ?? { chips: [], tasks: [] };
    const others = kinds.groups.flatMap((group): DayGroup[] => {
      const inGroup = chips.filter((item) => datedGroupOf(item, kinds.groups)?.key === group.key);
      return inGroup.length > 0 ? [{ key: group.key, label: group.label, items: inGroup }] : [];
    });
    return { tasks, others };
  }, [openDay, items, timeZone, kinds.groups]);
  const frame = useRef<HTMLDivElement>(null);
  const pager = usePager(frame, start, goStep, pagerOptions);
  const besideOf = (step: Step): BesideRange => {
    const at = pager.beside?.step === step ? pager.beside.at : daysAfter(start, step * length);
    const { settled } = pager;
    const drawn = settled === start || pager.beside?.at === at || (settled !== null && [-length, 0, length].some((by) => daysAfter(settled, by) === at));
    return { start: at, length, drawn };
  };
  const previous = useBesideRange(besideOf(-1), settings, timeZone, itemsOf);
  const next = useBesideRange(besideOf(1), settings, timeZone, itemsOf);

  const returned = useReturnedFrom();
  const refocused = useRef(false);
  useEffect(() => {
    if (!returned || !answered || refocused.current) return;
    refocused.current = true;
    if (!focusLost()) return;
    const opened = answered.find((each) => {
      const type = entityTypeOf(each.type);
      return type !== undefined && recordPath(type, each.id) === returned;
    });
    const first = (selector: string) => shownOnly(document, selector)[0];
    const target =
      first(`[data-slot=calendar-panel] a[href="${returned}"]`) ??
      (opened &&
        (first(`[data-slot=calendar] button[data-item-type="${opened.type}"][data-item-id="${opened.id}"]`) ??
          first(`[data-slot=calendar] :is([data-slot=calendar-more], [data-slot=calendar-day-count])[data-day="${opened.day}"]`)));
    target?.focus({ preventScroll: true });
  }, [returned, answered]);

  const panelExit = useExit((docks && !editing.open) || null);
  const panelRead = useMemo(
    () =>
      answered && {
        tasks: new Map([...headDays(items, days, timeZone)].map(([on, { tasks }]) => [on, tasks])),
        blocks: answered.filter((each) => isBlockItem(each) && days.includes(each.day)).length,
      },
    [answered, items, days, timeZone],
  );

  const labelOf = useCallback((labelled: DatedItem) => itemLabel(labelled, kinds.nounOf(labelled), timeZone), [kinds, timeZone]);
  const fit = useFitHeight(frame, phone, "var(--spacing-calendar-min)");
  const thisYear = today.slice(0, 4);
  const last = days.at(-1) ?? start;
  const twoYears = start.slice(0, 4) !== last.slice(0, 4);
  const year = (start.slice(0, 4) !== thisYear || twoYears) && !(phone && twoYears);
  const range = length === 1 ? formatDay(start, { weekday: "short", month: "short", day: "numeric", ...(year && { year: "numeric" }) }) : formatDayRange(start, last, year);
  const todayButton = (
    <Button variant="outline" onClick={() => leavePanel(() => pager.to(length === 1 ? today : weekOf(today, settings.weekStart).from, goToday))}>
      {copy.common.when.today}
    </Button>
  );
  const stepButton = (by: Step) => (
    <IconButton
      label={by < 0 ? (length === 1 ? copy.calendar.previousDay : copy.calendar.previousWeek) : length === 1 ? copy.calendar.nextDay : copy.calendar.nextWeek}
      icon={by < 0 ? ChevronLeftIcon : ChevronRightIcon}
      variant="outline"
      size="icon"
      onClick={() => leavePanel(() => pager.step(by))}
    />
  );
  const showProps = { groups: kinds.groups, hidden, onToggle: toggle, onShowAll: showAll };
  const create = { ...editing.create, label: copy.records.page.new(copy.terms.block) };
  const tools = (
    <>
      {todayButton}
      <div data-joined="" className="flex max-md:me-auto">
        {stepButton(-1)}
        {stepButton(1)}
      </div>
      {phone ? (
        <p aria-live="polite" className="sr-only">
          {range}
        </p>
      ) : (
        <h2 aria-live="polite" className="min-w-0 flex-1 truncate text-calendar-range">
          {range}
        </h2>
      )}
      {!phone && <ViewSwitch view={view} onChange={pickView} />}
      <ShowMenu {...showProps} view={phone ? { view, onChange: pickView } : undefined} />
    </>
  );

  return (
    <Page title={copy.app.nav.calendar} subtitle={range} layout="fill">
      <div className="border-b px-edge">
        <ToolbarShell phone={phone} create={create} tools={tools} />
      </div>
      {failure && (
        <div className="border-b px-edge py-list-toolbar-y">
          <LoadError inline title={copy.calendar.loadError} error={failure} onRetry={() => void dated.refetch()} />
        </div>
      )}
      <WithSidePanel dockFrom={dockFrom} className="relative min-h-0">
        <div ref={frame} style={fit} data-view-switched={switched === view ? view : undefined} className="flex min-h-0 min-w-0 flex-1 touch-pan-y touch-pinch-zoom flex-col">
          <Calendar
            days={days}
            items={items}
            more={more}
            busy={dated.data === undefined && failure === null}
            previous={previous}
            next={next}
            timeZone={timeZone}
            today={today}
            hours={hours}
            snap={snap}
            labelOf={labelOf}
            head={head}
            {...editing.grid}
          />
        </div>
        {panelExit.value && <CalendarPanel exit={panelExit.props} days={days} read={panelRead ?? null} adds={tasksShown} today={today} timeZone={timeZone} />}
        {editing.panel}
      </WithSidePanel>
      {openDay && sheet && (
        <DayTasksSurface
          opened={openDay}
          title={dayName(openDay.day, today)}
          tasks={sheet.tasks}
          others={sheet.others}
          adds={tasksShown}
          today={today}
          timeZone={timeZone}
          onOpenChange={(open) => setOpenDay((was) => was && { ...was, open })}
        />
      )}
      {editing.dialog}
    </Page>
  );
}
