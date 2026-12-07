import {
  blockType,
  copy,
  type DatedItem,
  datedGroupOf,
  datedGroups,
  daysAfter,
  entityTypeOf,
  entityTypes,
  formatClock,
  formatDayRange,
  isCalendarDay,
  resolveEntityType,
  type Settings,
  shownTypes,
  weekDays,
  weekOf,
} from "@nextrole/shared";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { useCallback, useMemo, useRef } from "react";
import { Button } from "@/components/ui/button";
import { browserTimeZone } from "../api/client";
import { loadFailure } from "../api/query-client";
import { useFitHeight } from "../components/fit-height";
import { IconButton } from "../components/IconButton";
import { Loaded, LoadError, LoadingBlock } from "../components/LoadError";
import { Page } from "../components/Page";
import { ActionRow } from "../components/page-parts";
import { useAllCustomFields } from "../custom-fields/api";
import { recordPath } from "../entities/paths";
import { useBelow } from "../hooks/use-below";
import { useToday } from "../hooks/use-today";
import { useSettings } from "../settings/api";
import { useDated } from "./api";
import { Calendar } from "./Calendar";
import { calendarPath } from "./paths";
import { ShowMenu } from "./ShowMenu";
import { useHiddenGroups } from "./shown-groups";

const noItems: readonly DatedItem[] = [];
const minutesOf = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));

export function CalendarPage() {
  const settings = useSettings();
  return (
    <Page title={copy.app.nav.calendar} layout="fill">
      <Loaded query={settings} title={copy.app.settings.loadError} loading={<LoadingBlock size="card" className="m-edge" />}>
        {(data) => <CalendarWeek settings={data} />}
      </Loaded>
    </Page>
  );
}

function useDatedKinds() {
  const definitions = useAllCustomFields(shownTypes).data;
  return useMemo(() => {
    const resolved = entityTypes.map((type) => resolveEntityType(type, definitions ?? []));
    const nouns = new Map(resolved.flatMap((type) => type.fields.map((field) => [`${type.slug}:${field.key}`, field.calendarNoun?.title.one ?? field.label] as const)));
    return { groups: datedGroups(resolved), nounOf: (item: DatedItem) => nouns.get(`${item.type}:${item.field}`) ?? "" };
  }, [definitions]);
}

function whenOf(item: DatedItem, timeZone: string): string {
  if (item.at === null) return copy.calendar.allDay;
  if (item.end === null) return formatClock(item.at, timeZone);
  return copy.calendar.timeRange(formatClock(item.at, timeZone), formatClock(item.end, timeZone));
}

function CalendarWeek({ settings }: { settings: Settings }) {
  const today = useToday();
  const phone = useBelow("md");
  const search: Record<string, unknown> = useSearch({ strict: false });
  const day = isCalendarDay(search.day) ? search.day : today;
  const selected = typeof search.block === "string" ? search.block : null;
  const { from, to } = weekOf(day, settings.weekStart);
  const days = useMemo(() => Array.from({ length: weekDays }, (_, index) => daysAfter(from, index)), [from]);
  const timeZone = browserTimeZone();
  const dated = useDated({ from, to, timeZone });
  const failure = loadFailure(dated);
  const kinds = useDatedKinds();
  const { hidden, toggle, showAll } = useHiddenGroups();
  const answered = dated.data?.items;
  const items = useMemo(() => (answered ? answered.filter((item) => !hidden.has(datedGroupOf(item, kinds.groups)?.key ?? "")) : noItems), [answered, hidden, kinds.groups]);
  const hours = useMemo(() => ({ from: minutesOf(settings.calendarFrom), to: minutesOf(settings.calendarTo) }), [settings.calendarFrom, settings.calendarTo]);
  const navigate = useNavigate();
  const goTo = (next: string | null) => void navigate({ to: calendarPath, search: next === null ? {} : { day: next }, resetScroll: false });
  const onOpen = useCallback(
    (item: DatedItem) => {
      if (item.type === blockType.slug) {
        void navigate({ to: calendarPath, search: (current: Record<string, unknown>) => ({ ...current, block: item.id }), resetScroll: false });
        return;
      }
      const type = entityTypeOf(item.type);
      if (type) void navigate({ to: recordPath(type, item.id) });
    },
    [navigate],
  );
  const labelOf = useCallback((item: DatedItem) => copy.calendar.itemName(item.title, kinds.nounOf(item), whenOf(item, timeZone)), [kinds, timeZone]);
  const frame = useRef<HTMLDivElement>(null);
  const fit = useFitHeight(frame, phone, "var(--spacing-calendar-min)");
  const thisYear = today.slice(0, 4);

  return (
    <>
      <div className="border-b px-edge py-list-toolbar-y">
        <ActionRow>
          <Button variant="outline" onClick={() => goTo(null)}>
            {copy.common.when.today}
          </Button>
          <IconButton label={copy.calendar.previousWeek} icon={ChevronLeftIcon} variant="outline" size="icon" onClick={() => goTo(daysAfter(day, -weekDays))} />
          <IconButton label={copy.calendar.nextWeek} icon={ChevronRightIcon} variant="outline" size="icon" onClick={() => goTo(daysAfter(day, weekDays))} />
          <h2 aria-live="polite" className="min-w-0 flex-1 truncate text-group-title">
            {formatDayRange(from, to, !phone || from.slice(0, 4) !== thisYear || to.slice(0, 4) !== thisYear)}
          </h2>
          <ShowMenu groups={kinds.groups} hidden={hidden} onToggle={toggle} onShowAll={showAll} />
        </ActionRow>
      </div>
      {failure && (
        <div className="border-b px-edge py-list-toolbar-y">
          <LoadError inline title={copy.calendar.loadError} error={failure} onRetry={() => void dated.refetch()} />
        </div>
      )}
      <div ref={frame} style={fit} className="flex min-h-0 flex-1 flex-col">
        <Calendar days={days} items={items} timeZone={timeZone} today={today} hours={hours} selected={selected} busy={dated.data === undefined && failure === null} labelOf={labelOf} onOpen={onOpen} />
      </div>
    </>
  );
}
