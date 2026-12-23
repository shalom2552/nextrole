import {
  type BlockTimes,
  clockMinutes,
  copy,
  type DatedItem,
  datedGroupOf,
  datedGroups,
  dayNumber,
  daysAfter,
  entityTypeOf,
  entityTypes,
  type ExternalCalendarEvent,
  formatClock,
  isBlockItem,
  readDate,
  resolveEntityType,
  type Settings,
  shownTypes,
  weekDays,
  weekOf,
  zonedWall,
} from "@nextrole/shared";
import { Link, useNavigate } from "@tanstack/react-router";
import { CalendarRangeIcon, ChevronLeftIcon, ChevronRightIcon, CircleAlertIcon, LoaderCircleIcon, RefreshCwIcon } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { focusLost } from "@/lib/focus-lost";
import { cn } from "@/lib/utils";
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
import { settingsSections } from "../settings/layout";
import { settingsSectionPath } from "../settings/paths";
import { SearchField } from "../lists/SearchField";
import { useBesideWeeks, useDated, useDatedAhead, useDatedTicksForgotten, useDatedWeeks } from "./api";
import { useBesideExternalBusy, useSyncAllExternalCalendars, useVisibleExternalBusy } from "./external-api";
import { ExternalEventPanel } from "./ExternalEventPanel";
import { useBlockEditing } from "./block-editing";
import { Calendar, type CalendarHead, type HeadLook, itemLabel, nounsOf, type WeekItems } from "./Calendar";
import { dayName, shownOnly } from "./item-parts";
import { CalendarList, listWeeksAtStart } from "./CalendarList";
import { CalendarPanel } from "./CalendarPanel";
import { type DayGroup, DayTasksSurface, type OpenDay } from "./DayTasks";
import { dayTasks, headBusy, headDays } from "./layout";
import { useSearchOn } from "./block-route";
import { calendarPath } from "./paths";
import { ShowMenu } from "./ShowMenu";
import { daysOf, type ViewShape, viewShape, weekRanges } from "./views";
import { type BesideWindow, besideWindow, dayFromSearch, useDrilledFocus } from "./navigation";
import { useHiddenGroups } from "./shown-groups";
import { type CalendarView, isCalendarView, ViewSwitch } from "./ViewSwitch";

type Search = Record<string, unknown>;

const noItems: readonly DatedItem[] = [];
const noExternal: readonly ExternalCalendarEvent[] = [];
const noRanges: ReturnType<typeof weekRanges> = [];
const calendarSettingsPath = settingsSectionPath(settingsSections.calendar);
const viewOnly = (search: Search): Search => (isCalendarView(search.view) ? { view: search.view } : {});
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
type ExternalOf = (all: readonly ExternalCalendarEvent[]) => readonly ExternalCalendarEvent[];

function useBeside({ start, drawn }: BesideWindow, shape: ViewShape, timeZone: string, itemsOf: ItemsOf, externalOf: ExternalOf, externalEnabled: boolean): WeekItems | null {
  const ranges = useMemo(() => (drawn ? weekRanges(shape.weeks(start), timeZone, shape.weekStart) : noRanges), [drawn, shape, start, timeZone]);
  const read = useBesideWeeks(ranges, drawn);
  const externalRaw = useBesideExternalBusy(ranges, drawn, externalEnabled);
  const answered = read.reading ? undefined : read.data?.items;
  const days = useMemo(() => shape.days(start), [shape, start]);
  const items = useMemo(() => itemsOf(answered), [itemsOf, answered]);
  const external = useMemo(() => externalOf(externalRaw), [externalOf, externalRaw]);
  const busy = answered === undefined;
  return useMemo(() => (drawn ? { days, items, external, busy } : null), [drawn, days, items, external, busy]);
}

function CalendarDays({ settings }: { settings: Settings }) {
  const today = useToday();
  const phone = useBelow("md");
  const labeled = !useBelow("xl");
  const navigate = useNavigate();
  const search = useSearchOn(calendarPath);
  const day = dayFromSearch(search, today);
  const view = isCalendarView(search.view) ? search.view : phone ? "day" : settings.calendarView;
  const listing = view === "list";
  const month = view === "month";
  const { weekStart } = settings;
  const shape = useMemo(() => viewShape(view, weekStart), [view, weekStart]);
  const { oneDay } = shape;
  const start = shape.first(day);
  const days = useMemo(() => shape.days(start), [shape, start]);
  const headLook: HeadLook = oneDay ? "summary" : phone ? "counts" : "names";
  const timeZone = browserTimeZone();
  const ranges = useMemo(() => weekRanges(shape.weeks(start), timeZone, weekStart), [shape, start, timeZone, weekStart]);
  const ahead = useMemo(() => weekRanges(shape.ahead(start), timeZone, weekStart), [shape, start, timeZone, weekStart]);
  const week = useMemo(() => ({ ...weekOf(day, weekStart), timeZone, weekStart }), [day, timeZone, weekStart]);
  const dated = useDated(week);
  const [listWeeks, setListWeeks] = useState({ start, count: listWeeksAtStart });
  if (listWeeks.start !== start) setListWeeks({ start, count: listWeeksAtStart });
  const listRanges = useMemo(
    () =>
      listing
        ? weekRanges(
            Array.from({ length: listWeeks.count }, (_, index) => weekOf(daysAfter(start, index * weekDays), weekStart)),
            timeZone,
            weekStart,
          )
        : noRanges,
    [listing, listWeeks.count, start, timeZone, weekStart],
  );
  const weeksRead = useDatedWeeks(listing ? listRanges : month ? ranges : noRanges);
  const many = listing || month;
  const read = many ? weeksRead : dated;
  useDatedAhead(read.data !== undefined && !(many && weeksRead.reading), ahead);
  const later = useCallback((weeks: number) => setListWeeks((was) => ({ ...was, count: was.count + weeks })), []);
  const [query, setQuery] = useState("");
  useDatedTicksForgotten();
  const failure = loadFailure(read) ?? (many && weeksRead.reading && !weeksRead.isFetching ? weeksRead.error : null);
  const kinds = useDatedKinds();
  const { hidden, toggle, showAll } = useHiddenGroups();
  const {
    calendars: externalCalendars,
    enabled: hasExternal,
    events: external,
    filter: externalOf,
    hidden: hiddenCalendars,
    toggle: toggleCalendar,
    showAll: showAllCalendars,
  } = useVisibleExternalBusy(week, !listing && !month);
  const answered = read.data?.items;
  const [openDay, setOpenDay] = useState<OpenDay | null>(null);
  const [openExternal, setOpenExternal] = useState<ExternalCalendarEvent | null>(null);
  const closeExternal = useCallback(() => setOpenExternal(null), []);
  const tasksShown = kinds.tasks !== null && !hidden.has(kinds.tasks);
  const press = useCallback((pressed: string, anchor: HTMLElement, overBlocks: boolean) => setOpenDay({ day: pressed, anchor, open: true, overBlocks }), []);
  const itemsOf = useCallback<ItemsOf>(
    (all) => (all ? all.filter((each) => !(month && each.routine) && !hidden.has(datedGroupOf(each, kinds.groups)?.key ?? "")) : noItems),
    [month, hidden, kinds.groups],
  );
  const shown = useMemo(() => itemsOf(answered), [itemsOf, answered]);
  const through = listing ? (weeksRead.data?.range.to ?? null) : null;
  const editDays = useMemo(() => (through === null ? days : daysOf(start, Math.max(1, dayNumber(through) - dayNumber(start) + 1))), [through, days, start]);
  const own = useMemo(() => shape.own(start), [shape, start]);
  const lead = own.includes(today) ? today : start;
  const dockFrom = oneDay || listing ? "lg" : "xl";
  const docks = !useBelow(dockFrom);
  const hours = useMemo(() => ({ from: clockMinutes(settings.calendarFrom), to: clockMinutes(settings.calendarTo) }), [settings.calendarFrom, settings.calendarTo]);
  const snap = Number(settings.calendarSnap);
  const editing = useBlockEditing({ dated: read, shown, days: editDays, lead, today, timeZone, weekStart, hours, snap });
  const { items, close: closeBlock, leavePanel } = editing;
  useEffect(() => {
    if (editing.open) setOpenExternal(null);
  }, [editing.open]);
  const shownExternal = editing.open ? null : openExternal;
  const openExternalEvent = useCallback(
    (event: ExternalCalendarEvent) =>
      leavePanel(() => {
        closeBlock();
        setOpenExternal(event);
      }),
    [leavePanel, closeBlock],
  );

  const goToday = () => {
    if (listing && day === today) frame.current?.querySelector("[data-slot=calendar-list]")?.scrollTo({ top: 0 });
    return navigate({ to: calendarPath, search: viewOnly, replace: true, resetScroll: false });
  };
  const pagerOptions = { can: () => !listing && !editing.unsaved, scope: view };
  const goStep = (by: Step) =>
    navigate({ to: calendarPath, search: (current: Search) => ({ ...viewOnly(current), day: shape.step(dayFromSearch(current, today), by) }), replace: true, resetScroll: false });
  const [switched, setSwitched] = useState<CalendarView | null>(null);
  const pickView = useCallback(
    (picked: CalendarView, on = picked === "day" ? (editing.blockDay ?? (month ? lead : null)) : null, push = false) => {
      setSwitched(picked);
      void navigate({
        to: calendarPath,
        search: (current: Search) => ({ ...current, view: picked, ...(on && { day: on }) }),
        state: true,
        replace: !push,
        resetScroll: false,
      });
    },
    [editing.blockDay, month, lead, navigate],
  );
  const panelShown = docks && !editing.open && shownExternal === null && !listing && !month;
  const [panelPick, setPanelPick] = useState({ start, day: lead });
  const panelDay = panelPick.start === start && days.includes(panelPick.day) ? panelPick.day : lead;
  const pickPanelDay = useCallback((picked: string) => setPanelPick({ start, day: picked }), [start]);
  const taskOpener = useRef({ panelShown, pickPanelDay });
  taskOpener.current = { panelShown, pickPanelDay };
  const openTasks = useCallback<CalendarHead["openTasks"]>((on, anchor, overBlocks) => (taskOpener.current.panelShown ? taskOpener.current.pickPanelDay(on) : press(on, anchor, overBlocks)), [press]);
  const noteDrill = useDrilledFocus();
  const drill = useCallback(
    (on: string, opener: HTMLElement) => {
      noteDrill(on, opener);
      pickView("day", on, true);
    },
    [noteDrill, pickView],
  );
  const monthAdd = useMemo(
    () => ({ block: editing.addOn, task: tasksShown ? (on: string, anchor: HTMLElement) => setOpenDay({ day: on, anchor, open: true, overBlocks: false, adding: true }) : undefined }),
    [editing.addOn, tasksShown],
  );
  const head = useMemo<CalendarHead>(() => ({ openDay: oneDay ? undefined : drill, openMore: press, openTasks, look: headLook }), [oneDay, drill, press, openTasks, headLook]);
  const gridOnOpen = editing.grid.onOpen;
  const gridOnDraft = editing.grid.onDraft;
  const onOpenItem = useCallback(
    (item: DatedItem) => {
      setOpenExternal(null);
      gridOnOpen(item);
    },
    [gridOnOpen],
  );
  const onDraftItem = useCallback(
    (times: BlockTimes) => {
      setOpenExternal(null);
      gridOnDraft?.(times);
    },
    [gridOnDraft],
  );
  const sheet = useMemo(() => {
    if (!openDay) return null;
    const { chips, tasks } = headDays(items, [openDay.day], timeZone, openDay.overBlocks).get(openDay.day) ?? { chips: [], tasks: [] };
    const others = kinds.groups.flatMap((group): DayGroup[] => {
      const inGroup = chips.filter((item) => datedGroupOf(item, kinds.groups)?.key === group.key);
      return inGroup.length > 0 ? [{ key: group.key, label: group.label, items: inGroup }] : [];
    });
    const externalDay = headBusy(external, [openDay.day]).get(openDay.day) ?? noExternal;
    const onGrid = (dayTasks(items, [openDay.day], timeZone).get(openDay.day)?.length ?? 0) > tasks.length;
    return { tasks, others, external: externalDay, onGrid };
  }, [openDay, items, external, timeZone, kinds.groups]);
  const frame = useRef<HTMLDivElement>(null);
  const pager = usePager(frame, start, goStep, pagerOptions);
  const previous = useBeside(besideWindow(pager, shape, start, -1), shape, timeZone, itemsOf, externalOf, hasExternal);
  const next = useBeside(besideWindow(pager, shape, start, 1), shape, timeZone, itemsOf, externalOf, hasExternal);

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
  const range = shape.title(start, today.slice(0, 4), phone);
  const todayButton = (
    <Button variant="outline" onClick={() => leavePanel(() => (listing ? goToday() : pager.to(shape.first(today), goToday)))}>
      {copy.common.when.today}
    </Button>
  );
  const stepButton = (by: Step) => (
    <IconButton
      label={by < 0 ? shape.previous : shape.next}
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
  const syncAll = useSyncAllExternalCalendars();
  const syncing = syncAll.isPending;
  const syncStatus = useMemo(() => {
    if (phone || externalCalendars.length === 0) return null;
    const failed = externalCalendars.some((calendar) => calendar.lastError !== null);
    const latest = externalCalendars.reduce<string | null>((best, calendar) => {
      if (!calendar.lastSyncedAt) return best;
      return best === null || calendar.lastSyncedAt > best ? calendar.lastSyncedAt : best;
    }, null);
    const latestLabel = latest ? (zonedWall(latest, timeZone).day === today ? formatClock(latest, timeZone) : readDate(latest, today, { time: true })) : null;
    const text = failed ? copy.calendar.syncFailed : latestLabel ? copy.calendar.syncedAt(latestLabel) : copy.calendar.notSynced;
    return { failed, text };
  }, [phone, externalCalendars, timeZone, today]);
  const syncAllNow = () => syncAll.mutate(externalCalendars.map((calendar) => calendar.id));
  const syncButton =
    syncStatus &&
    (syncStatus.failed ? (
      labeled ? (
        <Button variant="outline" asChild className="text-destructive">
          <Link to={calendarSettingsPath} aria-label={`${copy.calendar.connectedCalendars}, ${syncStatus.text}`}>
            <CircleAlertIcon />
            {syncStatus.text}
          </Link>
        </Button>
      ) : (
        <IconButton
          label={`${copy.calendar.connectedCalendars}, ${syncStatus.text}`}
          tooltip={syncStatus.text}
          icon={CircleAlertIcon}
          to={calendarSettingsPath}
          variant="outline"
          size="icon"
          className="text-destructive"
        />
      )
    ) : labeled ? (
      <Button
        type="button"
        variant="outline"
        disabled={syncing}
        className={cn("text-muted-foreground", syncing && "[&_svg]:animate-spin")}
        aria-label={`${copy.calendar.connectedCalendars}, ${syncStatus.text}`}
        onClick={syncAllNow}
      >
        {syncing ? <LoaderCircleIcon /> : <RefreshCwIcon />}
        {syncStatus.text}
      </Button>
    ) : (
      <IconButton
        label={`${copy.calendar.connectedCalendars}, ${syncStatus.text}`}
        tooltip={syncStatus.text}
        icon={syncing ? LoaderCircleIcon : RefreshCwIcon}
        variant="outline"
        size="icon"
        disabled={syncing}
        className={cn("text-muted-foreground", syncing && "[&_svg]:animate-spin")}
        onClick={syncAllNow}
      />
    ));
  const showProps = {
    groups: kinds.groups,
    hidden,
    onToggle: toggle,
    onShowAll: showAll,
    calendars: hasExternal ? { list: externalCalendars, hidden: hiddenCalendars, onToggle: toggleCalendar, onShowAll: showAllCalendars } : undefined,
  };
  const create = {
    ...editing.create,
    onClick: () => {
      setOpenExternal(null);
      editing.create.onClick();
    },
    label: copy.records.page.new(copy.terms.block),
  };
  const tools = (
    <>
      {todayButton}
      <div data-joined="" className="me-auto flex">
        {stepButton(-1)}
        {stepButton(1)}
      </div>
      {syncButton}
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
          <LoadError inline title={shape.loadError} error={failure} onRetry={() => void read.refetch()} />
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
              reading={weeksRead.reading && failure === null}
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
              external={external}
              busy={(month ? weeksRead.reading : dated.data === undefined) && failure === null}
              previous={previous}
              next={next}
              month={month}
              add={month ? monthAdd : undefined}
              timeZone={timeZone}
              today={today}
              hours={hours}
              snap={snap}
              labelOf={labelOf}
              head={head}
              selectedExternal={shownExternal?.id ?? null}
              onOpenExternal={openExternalEvent}
              {...editing.grid}
              onOpen={onOpenItem}
              onDraft={onDraftItem}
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
        <ExternalEventPanel event={shownExternal} today={today} timeZone={timeZone} onClose={closeExternal} />
      </WithSidePanel>
      {openDay && sheet && (
        <DayTasksSurface
          opened={openDay}
          title={dayName(openDay.day, today)}
          tasks={sheet.tasks}
          others={sheet.others}
          external={sheet.external}
          onGrid={sheet.onGrid}
          adds={tasksShown}
          today={today}
          timeZone={timeZone}
          onOpenExternal={openExternalEvent}
          onOpenChange={(open) => setOpenDay((was) => was && { ...was, open })}
        />
      )}
      {editing.dialog}
    </Page>
  );
}
