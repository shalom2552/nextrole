import { clockMinutes, copy, type DatedItem, daysAfter, type Settings, weekDays, weekdayOf, weekStartOf } from "@nextrole/shared";
import { CalendarCogIcon, CalendarRangeIcon, TargetIcon } from "lucide-react";
import { Tabs } from "radix-ui";
import { useCallback, useId, useMemo, useRef, useState } from "react";
import { browserTimeZone } from "../api/client";
import { loadFailure } from "../api/query-client";
import { Calendar, itemLabel, type WeekItems, weekdayName } from "../calendar/Calendar";
import { useFitHeight } from "../components/fit-height";
import { Loaded, LoadError, LoadingBlock } from "../components/LoadError";
import { Page } from "../components/Page";
import { DockedPanel, SectionDescription, WithSidePanel } from "../components/page-parts";
import { usePager } from "../components/pager";
import { plannerGoalsScrollerProps, useInnerScrollsPage } from "../components/page-scroller";
import { PageNav, type PageNavItem } from "../components/PageNav";
import { SegmentedNav } from "../components/SegmentedNav";
import type { Step } from "../components/swipe";
import { useBelow } from "../hooks/use-below";
import { useToday } from "../hooks/use-today";
import { useSettings } from "../settings/api";
import { useSearchOn } from "../calendar/block-route";
import { useExit } from "../hooks/use-exit";
import { calendarPath } from "../calendar/paths";
import { useRoutine } from "./api";
import { plannerGoals, plannerPath, plannerWeek } from "./paths";
import { PlannerGoals } from "./PlannerGoals";
import { countByDay, weeklyHours } from "./routine-items";
import { useRoutineEditing } from "./use-routine-editing";
import { WeekdayStrip } from "./WeekdayStrip";

const noMore: Readonly<Record<string, number>> = {};
const title = copy.app.nav.planner;

type Shown = "routine" | "goals" | "week";

const shows: readonly PageNavItem[] = [
  { label: copy.planner.routine, icon: CalendarRangeIcon, to: plannerPath },
  { label: copy.goals.title, icon: TargetIcon, to: plannerPath, search: plannerGoals },
  { label: copy.planner.week, icon: CalendarCogIcon, to: plannerPath, search: plannerWeek },
];

const calendarParent = { to: calendarPath, label: copy.app.nav.calendar };

export function PlannerPage() {
  const settings = useSettings();
  if (settings.data) return <PlannerWeek settings={settings.data} />;
  return (
    <Page title={title} parent={calendarParent} layout="fill">
      <Loaded query={settings} title={copy.app.settings.loadError} loading={<LoadingBlock size="card" className="m-edge" />}>
        {() => null}
      </Loaded>
    </Page>
  );
}

function PlannerWeek({ settings }: { settings: Settings }) {
  const today = useToday();
  const phone = useBelow("md");
  const docks = !useBelow("xl");
  const asked = useSearchOn(plannerPath).show;
  const shown: Shown = !docks && (asked === "goals" || asked === "week") ? asked : "routine";
  const goalsTitle = useId();
  const timeZone = browserTimeZone();
  const { weekStart } = settings;
  const from = weekStartOf(today, weekStart);
  const week = useMemo(() => Array.from({ length: weekDays }, (_, index) => daysAfter(from, index)), [from]);
  const read = useRoutine();
  const failure = loadFailure(read);
  const hours = useMemo(() => ({ from: clockMinutes(settings.calendarFrom), to: clockMinutes(settings.calendarTo) }), [settings.calendarFrom, settings.calendarTo]);
  const snap = Number(settings.calendarSnap);
  const editing = useRoutineEditing({ routine: read.data, days: week, today, timeZone, weekStart, hours, snap });
  const loaded = read.data !== undefined;
  const counts = useMemo(() => (loaded ? countByDay(editing.items) : null), [loaded, editing.items]);
  const plan = useMemo(() => ({ counts, onAdd: editing.addOn }), [counts, editing.addOn]);
  const labelOf = useCallback((item: DatedItem) => itemLabel(item, copy.planner.routineBlockOn(weekdayName(item.day)), timeZone), [timeZone]);
  const frame = useRef<HTMLDivElement>(null);
  const fit = useFitHeight(frame, phone, "var(--spacing-calendar-min)");
  const total = read.data ? weeklyHours(read.data) : 0;
  const oneDay = phone && shown === "routine";
  const [picked, setPicked] = useState(today);
  const day = week.find((each) => weekdayOf(each) === weekdayOf(picked)) ?? today;
  const [followed, setFollowed] = useState("");
  const openOn = editing.openDays.join();
  if (followed !== openOn) {
    setFollowed(openOn);
    const [first] = editing.openDays;
    if (first !== undefined && !editing.openDays.includes(day)) setPicked(first);
  }
  const dayAt = (step: number) => week[(week.indexOf(day) + step + weekDays) % weekDays] ?? day;
  const pager = usePager(frame, day, (step: Step) => setPicked(dayAt(step)), { can: () => oneDay });
  const tabbed = pager.aim ?? (pager.heading === null ? day : dayAt(pager.heading));
  const besideAt = (step: Step) => {
    const { beside } = pager;
    if (beside?.step === step) return beside.at;
    return dayAt(step) === beside?.at ? null : dayAt(step);
  };
  const busy = read.data === undefined && failure === null;
  const previous = useBeside(oneDay, besideAt(-1), editing.items, busy);
  const next = useBeside(oneDay, besideAt(1), editing.items, busy);
  const days = useMemo(() => (oneDay ? [day] : week), [oneDay, day, week]);
  const pickDay = (to: string) => editing.leave(() => pager.to(to, () => setPicked(to)));
  const panelExit = useExit((docks && !editing.open) || null);
  const grid = (
    <div ref={frame} style={fit} className="flex min-h-0 min-w-0 flex-1 touch-pan-y touch-pinch-zoom flex-col">
      <Calendar
        days={days}
        items={editing.items}
        more={noMore}
        busy={busy}
        previous={previous}
        next={next}
        timeZone={timeZone}
        today={today}
        hours={hours}
        snap={snap}
        labelOf={labelOf}
        plan={plan}
        {...editing.grid}
      />
    </div>
  );
  const body = (
    <>
      {phone ? (
        <div data-fill-row="" className="sticky top-bar-clear z-10 bg-background px-edge pt-record-phone-y">
          <SegmentedNav label={copy.planner.show} items={shows} />
        </div>
      ) : (
        !docks && <PageNav label={copy.planner.show} items={shows} className="shrink-0 px-edge" />
      )}
      {oneDay && (
        <div className="border-b px-edge py-list-toolbar-rows">
          <WeekdayStrip days={week} value={tabbed} counts={counts} />
        </div>
      )}
      {shown === "routine" && read.data?.length === 0 && (
        <div className="border-b px-edge py-list-toolbar-y">
          <SectionDescription>{copy.planner.intro}</SectionDescription>
        </div>
      )}
      {failure && (
        <div className="border-b px-edge py-list-toolbar-y">
          <LoadError inline title={copy.planner.loadError} error={failure} onRetry={() => void read.refetch()} />
        </div>
      )}
      {shown !== "routine" ? (
        <SideColumn titleId={goalsTitle} shows={shown} />
      ) : (
        <WithSidePanel className="relative min-h-0">
          {oneDay ? (
            <Tabs.Content value={tabbed} asChild className="outline-none">
              {grid}
            </Tabs.Content>
          ) : (
            grid
          )}
          {panelExit.value && (
            <DockedPanel exit={panelExit.props} labelledBy={goalsTitle}>
              <PlannerGoals titleId={goalsTitle} shows="both" />
            </DockedPanel>
          )}
          {editing.panel}
        </WithSidePanel>
      )}
    </>
  );

  return (
    <Page title={title} parent={calendarParent} subtitle={total > 0 ? copy.planner.hoursAWeek(total) : undefined} layout="fill">
      {oneDay ? (
        <Tabs.Root value={tabbed} onValueChange={pickDay} className="contents">
          {body}
        </Tabs.Root>
      ) : (
        body
      )}
    </Page>
  );
}

function useBeside(drawn: boolean, day: string | null, items: readonly DatedItem[], busy: boolean): WeekItems | null {
  return useMemo(() => (drawn && day !== null ? { days: [day], items, more: noMore, busy } : null), [drawn, day, items, busy]);
}

function SideColumn({ titleId, shows }: { titleId: string; shows: Exclude<Shown, "routine"> }) {
  const scrollsPage = useInnerScrollsPage();
  const Wrapper = shows === "goals" ? "section" : "div";
  return (
    <div {...plannerGoalsScrollerProps} {...scrollsPage} className="flex min-w-0 flex-1 flex-col md:min-h-0 md:overflow-y-auto">
      <Wrapper aria-labelledby={shows === "goals" ? titleId : undefined} className="flex w-full max-w-panel flex-col gap-calendar-panel-gap py-calendar-panel-y">
        <PlannerGoals titleId={titleId} shows={shows} inset="px-edge" />
      </Wrapper>
    </div>
  );
}
