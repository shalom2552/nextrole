import {
  clockMinutes,
  copy,
  type DatedItem,
  datedGroupOf,
  datedGroups,
  dayNumber,
  daysAfter,
  entityTypeOf,
  entityTypes,
  formatDay,
  formatDayRange,
  isBlockItem,
  isCalendarDay,
  monthStart,
  monthsAfter,
  monthWeeks,
  resolveEntityType,
  type Settings,
  shownTypes,
  weekDays,
  weekOf,
} from "@nextrole/shared";
import { Link, useLocation, useNavigate } from "@tanstack/react-router";
import { CalendarRangeIcon, ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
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
import { plannerPath } from "../planner/paths";
import { useToday } from "../hooks/use-today";
import { ToolbarShell } from "../lists/ToolbarShell";
import { useSettings } from "../settings/api";
import { SearchField } from "../lists/SearchField";
import { useBesideDated, useDated, useDatedAhead, useDatedTicksForgotten, useDatedWeeks } from "./api";
import { useBlockEditing } from "./block-editing";
import { Calendar, type CalendarHead, type HeadLook, itemLabel, nounsOf, type WeekItems } from "./Calendar";
import { dayName, shownOnly } from "./item-parts";
import { monthTitle } from "./MonthGrid";
import { CalendarList, listWeeksAtStart } from "./CalendarList";
import { CalendarPanel } from "./CalendarPanel";
import { type DayGroup, DayTasksSurface, type OpenDay } from "./DayTasks";
import { dayTasks, headDays } from "./layout";
import { useSearchOn } from "./block-route";
import { calendarPath } from "./paths";
import { ShowMenu } from "./ShowMenu";
import { useHiddenGroups } from "./shown-groups";
import { type CalendarView, isCalendarView, ViewSwitch } from "./ViewSwitch";

type Search = Record<string, unknown>;

const noItems: readonly DatedItem[] = [];
const daysOf = (from: string, length: number) => Array.from({ length }, (_, index) => daysAfter(from, index));
const viewOnly = (search: Search): Search => (isCalendarView(search.view) ? { view: search.view } : {});
const dayOf = (search: Search, today: string) => (isCalendarDay(search.day) ? search.day : today);
const lengthOf = (view: CalendarView) => (view === "day" ? 1 : weekDays);
const settleNothing = () => {};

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
  const days = useMemo(() => daysOf(start, length), [start, length]);
  const items = useMemo(() => itemsOf(answered), [itemsOf, answered]);
  const busy = answered === undefined;
  return useMemo(() => (drawn ? { days, items, busy } : null), [drawn, days, items, busy]);
}

const gridDays = (weeks: readonly { from: string }[]) => daysOf(weeks[0]?.from ?? "", weeks.length * weekDays);

function useBesideMonth({ start, drawn }: BesideRange, settings: Settings, timeZone: string, itemsOf: ItemsOf): WeekItems | null {
  const { weekStart } = settings;
  const weeks = useMemo(() => (drawn ? monthWeeks(start, weekStart) : []), [drawn, start, weekStart]);
  const ranges = useMemo(() => weeks.map((week) => ({ ...week, timeZone, weekStart })), [weeks, timeZone, weekStart]);
  const read = useDatedWeeks(ranges, false);
  const answered = read.reading ? undefined : read.data?.items;
  const days = useMemo(() => gridDays(weeks), [weeks]);
  const items = useMemo(() => itemsOf(answered), [itemsOf, answered]);
  const busy = answered === undefined;
  return useMemo(() => (drawn ? { days, items, busy } : null), [drawn, days, items, busy]);
}

function CalendarDays({ settings }: { settings: Settings }) {
  const today = useToday();
  const phone = useBelow("md");
  const labeled = !useBelow("xl");
  const navigate = useNavigate();
  const search = useSearchOn(calendarPath);
  const day = dayOf(search, today);
  const view = isCalendarView(search.view) ? search.view : phone ? "day" : settings.calendarView;
  const { from, to } = weekOf(day, settings.weekStart);
  const length = lengthOf(view);
  const listing = view === "list";
  const month = view === "month";
  const { weekStart } = settings;
  const start = listing || length === 1 ? day : month ? monthStart(day) : from;
  const weeks = useMemo(() => (month ? monthWeeks(start, weekStart) : []), [month, start, weekStart]);
  const days = useMemo(() => (month ? gridDays(weeks) : daysOf(start, length)), [month, weeks, start, length]);
  const headLook: HeadLook = length === 1 ? "summary" : phone ? "counts" : "names";
  const timeZone = browserTimeZone();
  const ahead = useMemo(
    () => (listing || month ? [] : [-weekDays, weekDays]).map((by) => ({ from: daysAfter(from, by), to: daysAfter(to, by), timeZone, weekStart })),
    [listing, month, from, to, timeZone, weekStart],
  );
  const week = useMemo(() => ({ from, to, timeZone, weekStart }), [from, to, timeZone, weekStart]);
  const dated = useDated(week, ahead);
  const [listWeeks, setListWeeks] = useState({ start, count: listWeeksAtStart });
  if (listWeeks.start !== start) setListWeeks({ start, count: listWeeksAtStart });
  const listRanges = useMemo(
    () => (listing ? Array.from({ length: listWeeks.count }, (_, index) => ({ from: daysAfter(from, index * weekDays), to: daysAfter(to, index * weekDays), timeZone, weekStart })) : []),
    [listing, listWeeks.count, from, to, timeZone, weekStart],
  );
  const listDated = useDatedWeeks(listRanges);
  const monthRanges = useMemo(() => weeks.map((each) => ({ ...each, timeZone, weekStart })), [weeks, timeZone, weekStart]);
  const monthDated = useDatedWeeks(monthRanges);
  const monthsBeside = useMemo(
    () => (month ? [-1, 1].flatMap((by) => monthWeeks(monthsAfter(start, by), weekStart)).map((each) => ({ ...each, timeZone, weekStart })) : []),
    [month, start, timeZone, weekStart],
  );
  useDatedAhead(monthDated.data !== undefined && !monthDated.reading, monthsBeside);
  const weeksRead = listing ? listDated : month ? monthDated : null;
  const later = useCallback((weeks: number) => setListWeeks((was) => ({ ...was, count: was.count + weeks })), []);
  const [query, setQuery] = useState("");
  const read = weeksRead ?? dated;
  useDatedTicksForgotten();
  const failure = loadFailure(read) ?? (weeksRead?.reading && !weeksRead.isFetching ? weeksRead.error : null);
  const kinds = useDatedKinds();
  const { hidden, toggle, showAll } = useHiddenGroups();
  const answered = read.data?.items;
  const [openDay, setOpenDay] = useState<OpenDay | null>(null);
  const tasksShown = kinds.tasks !== null && !hidden.has(kinds.tasks);
  const press = useCallback((pressed: string, anchor: HTMLElement, overBlocks: boolean) => setOpenDay({ day: pressed, anchor, open: true, overBlocks }), []);
  const itemsOf = useCallback<ItemsOf>(
    (all) => (all ? all.filter((each) => !(month && each.routine) && !hidden.has(datedGroupOf(each, kinds.groups)?.key ?? "")) : noItems),
    [month, hidden, kinds.groups],
  );
  const shown = useMemo(() => itemsOf(answered), [itemsOf, answered]);
  const through = listing ? (listDated.data?.range.to ?? null) : null;
  const ownDays = useMemo(() => (month ? daysOf(start, dayNumber(monthsAfter(start, 1)) - dayNumber(start)) : days), [month, start, days]);
  const editDays = useMemo(() => (through === null ? ownDays : daysOf(start, Math.max(1, dayNumber(through) - dayNumber(start) + 1))), [through, ownDays, start]);
  const dockFrom = length === 1 || listing ? "lg" : "xl";
  const docks = !useBelow(dockFrom);
  const hours = useMemo(() => ({ from: clockMinutes(settings.calendarFrom), to: clockMinutes(settings.calendarTo) }), [settings.calendarFrom, settings.calendarTo]);
  const snap = Number(settings.calendarSnap);
  const editing = useBlockEditing({ dated: read, shown, days: editDays, today, timeZone, weekStart, hours, snap });
  const { items, leavePanel } = editing;

  const goToday = () => {
    if (listing && day === today) frame.current?.querySelector("[data-slot=calendar-list]")?.scrollTo({ top: 0 });
    return navigate({ to: calendarPath, search: viewOnly, replace: true, resetScroll: false });
  };
  const pagerOptions = { can: () => !listing && !editing.unsaved };
  const stepAt = (at: string, by: number) => (month ? monthsAfter(at, by) : daysAfter(at, by * length));
  const goStep = (by: Step) => navigate({ to: calendarPath, search: (current: Search) => ({ ...viewOnly(current), day: stepAt(dayOf(current, today), by) }), replace: true, resetScroll: false });
  const [switched, setSwitched] = useState<CalendarView | null>(null);
  const pickView = (picked: CalendarView, on = picked === "day" ? editing.blockDay : null, push = false) => {
    setSwitched(picked);
    void navigate({
      to: calendarPath,
      search: (current: Search) => ({ ...current, view: picked, ...(on && { day: on }) }),
      state: true,
      replace: !push,
      resetScroll: false,
    });
  };
  const panelShown = docks && !editing.open && !listing && !month;
  const lead = days.includes(today) ? today : start;
  const [panelPick, setPanelPick] = useState({ start, day: lead });
  const panelDay = panelPick.start === start && days.includes(panelPick.day) ? panelPick.day : lead;
  const pickPanelDay = useCallback((picked: string) => setPanelPick({ start, day: picked }), [start]);
  const openTasks = useCallback<CalendarHead["openTasks"]>((on, anchor, overBlocks) => (panelShown ? pickPanelDay(on) : press(on, anchor, overBlocks)), [panelShown, pickPanelDay, press]);
  const at = useLocation({ select: (location) => location.state.__TSR_index });
  const drilled = useRef<{ at: number; selector: string } | null>(null);
  const drill = (on: string, opener: HTMLElement) => {
    drilled.current = { at, selector: `[data-slot="${opener.dataset.slot}"][data-day="${on}"]` };
    pickView("day", on, true);
  };
  useEffect(() => {
    const from = drilled.current;
    if (from?.at !== at) return;
    drilled.current = null;
    const frame = requestAnimationFrame(() => {
      if (focusLost()) shownOnly(document, `[data-slot=calendar] ${from.selector}`)[0]?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [at]);
  const monthAdd = useMemo(
    () => ({ block: editing.addOn, task: tasksShown ? (on: string, anchor: HTMLElement) => setOpenDay({ day: on, anchor, open: true, overBlocks: false, adding: true }) : undefined }),
    [editing.addOn, tasksShown],
  );
  const head: CalendarHead = { openDay: length > 1 ? drill : undefined, openMore: press, openTasks, look: headLook };
  const sheet = useMemo(() => {
    if (!openDay) return null;
    const { chips, tasks } = headDays(items, [openDay.day], timeZone, openDay.overBlocks).get(openDay.day) ?? { chips: [], tasks: [] };
    const others = kinds.groups.flatMap((group): DayGroup[] => {
      const inGroup = chips.filter((item) => datedGroupOf(item, kinds.groups)?.key === group.key);
      return inGroup.length > 0 ? [{ key: group.key, label: group.label, items: inGroup }] : [];
    });
    const onGrid = (dayTasks(items, [openDay.day], timeZone).get(openDay.day)?.length ?? 0) > tasks.length;
    return { tasks, others, onGrid };
  }, [openDay, items, timeZone, kinds.groups]);
  const frame = useRef<HTMLDivElement>(null);
  const pager = usePager(frame, start, goStep, pagerOptions);
  const besideOf = (step: Step, inMonth: boolean): BesideRange => {
    const at = pager.beside?.step === step ? pager.beside.at : stepAt(start, step);
    const { settled } = pager;
    const drawn = settled === start || pager.beside?.at === at || (settled !== null && [-1, 0, 1].some((by) => stepAt(settled, by) === at));
    return { start: at, length, drawn: drawn && month === inMonth };
  };
  const previousWeek = useBesideRange(besideOf(-1, false), settings, timeZone, itemsOf);
  const nextWeek = useBesideRange(besideOf(1, false), settings, timeZone, itemsOf);
  const previousMonth = useBesideMonth(besideOf(-1, true), settings, timeZone, itemsOf);
  const nextMonth = useBesideMonth(besideOf(1, true), settings, timeZone, itemsOf);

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
      first(`:is([data-slot=docked-panel], [data-slot=calendar-list]) a[href="${returned}"]`) ??
      (opened &&
        (first(`[data-slot=calendar] button[data-item-type="${opened.type}"][data-item-id="${opened.id}"]`) ??
          first(`[data-slot=calendar] :is([data-slot=calendar-head-tasks], [data-slot=calendar-more], [data-slot=calendar-day-count], [data-slot=calendar-day-summary])[data-day="${opened.day}"]`)));
    target?.focus({ preventScroll: true });
  }, [returned, answered]);

  const panelRead = useMemo(
    () =>
      answered && {
        tasks: dayTasks(items, days, timeZone),
        blocks: answered.filter((each) => isBlockItem(each) && days.includes(each.day)).length,
      },
    [answered, items, days, timeZone],
  );
  const panelView = useMemo(() => (panelShown ? { days, picked: panelDay, read: panelRead ?? null, adds: tasksShown } : null), [panelShown, days, panelDay, panelRead, tasksShown]);
  const panelExit = useExit(panelView);

  const labelOf = useCallback((labelled: DatedItem) => itemLabel(labelled, kinds.nounOf(labelled), timeZone), [kinds, timeZone]);
  const fit = useFitHeight(frame, phone, "var(--spacing-calendar-min)");
  const thisYear = today.slice(0, 4);
  const last = days.at(-1) ?? start;
  const twoYears = start.slice(0, 4) !== last.slice(0, 4);
  const year = (start.slice(0, 4) !== thisYear || twoYears) && !(phone && twoYears);
  const range = month
    ? start.slice(0, 4) === thisYear
      ? formatDay(start, { month: "long" })
      : monthTitle(start)
    : length === 1 || listing
      ? formatDay(start, { weekday: "short", month: "short", day: "numeric", ...(year && { year: "numeric" }) })
      : formatDayRange(start, last, year);
  const todayButton = (
    <Button variant="outline" onClick={() => leavePanel(() => (listing ? goToday() : pager.to(month ? monthStart(today) : length === 1 ? today : weekOf(today, settings.weekStart).from, goToday)))}>
      {copy.common.when.today}
    </Button>
  );
  const stepButton = (by: Step) => (
    <IconButton
      label={
        by < 0
          ? month
            ? copy.calendar.previousMonth
            : length === 1
              ? copy.calendar.previousDay
              : copy.calendar.previousWeek
          : month
            ? copy.calendar.nextMonth
            : length === 1
              ? copy.calendar.nextDay
              : copy.calendar.nextWeek
      }
      icon={by < 0 ? ChevronLeftIcon : ChevronRightIcon}
      variant="outline"
      size="icon"
      onClick={() => leavePanel(() => (listing ? goStep(by) : pager.step(by)))}
    />
  );
  const plannerButton = labeled ? (
    <Button variant="outline" asChild>
      <Link to={plannerPath}>
        <CalendarRangeIcon />
        {copy.app.nav.planner}
      </Link>
    </Button>
  ) : (
    <IconButton label={copy.app.nav.planner} icon={CalendarRangeIcon} to={plannerPath} variant="outline" size="icon" />
  );
  const showProps = { groups: kinds.groups, hidden, onToggle: toggle, onShowAll: showAll };
  const create = { ...editing.create, label: copy.records.page.new(copy.terms.block) };
  const tools = (
    <>
      {todayButton}
      <div data-joined="" className="me-auto flex">
        {stepButton(-1)}
        {stepButton(1)}
      </div>
      {plannerButton}
      {!phone && <ViewSwitch view={view} onChange={pickView} />}
      <ShowMenu
        {...showProps}
        note={month ? copy.calendar.routineInMonth : undefined}
        view={phone ? { view, onChange: pickView } : undefined}
        goals={phone ? { day: today, timeZone, weekStart } : undefined}
      />
    </>
  );

  return (
    <Page title={copy.app.nav.calendar} subtitle={range} layout="fill">
      <div className="border-b px-edge">
        <ToolbarShell
          phone={phone}
          create={create}
          tools={tools}
          search={listing && !phone ? { value: query, searching: { typeSearch: setQuery, settleSearch: settleNothing } } : undefined}
          below={listing && phone ? <SearchField value={query} onChange={setQuery} onSettle={settleNothing} /> : undefined}
        />
      </div>
      {failure && (
        <div className="border-b px-edge py-list-toolbar-y">
          <LoadError inline title={month ? copy.calendar.monthLoadError : copy.calendar.loadError} error={failure} onRetry={() => void read.refetch()} />
        </div>
      )}
      <WithSidePanel dockFrom={dockFrom} className="relative min-h-0">
        <div ref={frame} style={fit} data-view-switched={switched === view ? view : undefined} className="flex min-h-0 min-w-0 flex-1 touch-pan-y touch-pinch-zoom flex-col">
          {listing ? (
            <CalendarList
              key={start}
              start={start}
              items={answered && items}
              through={through}
              reading={listDated.reading && failure === null}
              search={query}
              today={today}
              timeZone={timeZone}
              selected={editing.grid.selected}
              addsTasks={tasksShown}
              labelOf={labelOf}
              onOpen={editing.grid.onOpen}
              onAddBlock={editing.addOn}
              onLater={later}
              onClearSearch={() => setQuery("")}
              hiding={hidden.size > 0}
              onShowAll={showAll}
            />
          ) : (
            <Calendar
              days={days}
              items={items}
              busy={(month ? monthDated.reading : dated.data === undefined) && failure === null}
              previous={month ? previousMonth : previousWeek}
              next={month ? nextMonth : nextWeek}
              month={month}
              add={month ? monthAdd : undefined}
              timeZone={timeZone}
              today={today}
              hours={hours}
              snap={snap}
              labelOf={labelOf}
              head={head}
              {...editing.grid}
            />
          )}
        </div>
        {panelExit.value && (
          <CalendarPanel
            exit={panelExit.props}
            days={panelExit.value.days}
            picked={panelExit.value.picked}
            onPick={pickPanelDay}
            read={panelExit.value.read}
            adds={panelExit.value.adds}
            today={today}
            timeZone={timeZone}
            weekStart={weekStart}
          />
        )}
        {editing.panel}
      </WithSidePanel>
      {openDay && sheet && (
        <DayTasksSurface
          opened={openDay}
          title={dayName(openDay.day, today)}
          tasks={sheet.tasks}
          others={sheet.others}
          onGrid={sheet.onGrid}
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
