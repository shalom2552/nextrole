import { clockMinutes, copy, type DatedItem, entityTypeOf, entityTypes, isBlockItem, resolveEntityType, settingDefaults, weekOf, zonedWall } from "@nextrole/shared";
import { useNavigate } from "@tanstack/react-router";
import { CalendarClockIcon } from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import { browserTimeZone } from "../../api/client";
import { Calendar, type CalendarGlance, itemLabel, nounsOf } from "../../calendar/Calendar";
import { useDated } from "../../calendar/api";
import { withoutTasks } from "../../calendar/DayTasks";
import { calendarPath } from "../../calendar/paths";
import { LoadError } from "../../components/LoadError";
import { recordPath } from "../../entities/paths";
import { useBelow } from "../../hooks/use-below";
import { useToday } from "../../hooks/use-today";
import { useSettings } from "../../settings/api";
import { defineWidgetKind, type WidgetBodyProps } from "../kind";
import { OpenButton } from "../OpenButton";

const words = copy.dashboard.kinds.timeline;
const dayView = { view: "day" };
const nounOf = nounsOf(entityTypes.map((type) => resolveEntityType(type, [])));
const noMore = {};

function OpenDay({ title }: WidgetBodyProps) {
  return <OpenButton title={title} words={words} to={calendarPath} search={dayView} where={copy.app.nav.calendar} />;
}

function Timeline() {
  const navigate = useNavigate();
  const today = useToday();
  const timeZone = browserTimeZone();
  const settings = useSettings().data ?? settingDefaults;
  const { weekStart } = settings;
  const week = useMemo(() => ({ ...weekOf(today, weekStart), timeZone, weekStart }), [today, weekStart, timeZone]);
  const dated = useDated(week);
  const scrolls = !useBelow("md");
  const [opens] = useState(() => Math.max(0, Math.floor(zonedWall(new Date().toISOString(), timeZone).minutes / 60) * 60 - 60));
  const hours = useMemo(() => ({ from: clockMinutes(settings.calendarFrom), to: clockMinutes(settings.calendarTo) }), [settings.calendarFrom, settings.calendarTo]);
  const items = useMemo(() => withoutTasks(dated.data?.items ?? []), [dated.data]);
  const days = useMemo(() => [today], [today]);
  const labelOf = useCallback((item: DatedItem) => itemLabel(item, nounOf(item), timeZone), [timeZone]);
  const onOpen = useCallback(
    (opened: DatedItem) => {
      if (isBlockItem(opened)) {
        void navigate({ to: calendarPath, search: { ...dayView, day: today, block: opened.series ?? opened.id, ...(opened.occurrence && { on: opened.occurrence }) } });
        return;
      }
      const type = entityTypeOf(opened.type);
      if (type) void navigate({ to: recordPath(type, opened.id) });
    },
    [navigate, today],
  );
  const glance = useMemo<CalendarGlance>(() => ({ opens, scrolls, onEmpty: (day) => void navigate({ to: calendarPath, search: { ...dayView, day } }) }), [opens, scrolls, navigate]);
  if (dated.isError && dated.data === undefined) return <LoadError inline title={words.loadError} error={dated.error} onRetry={() => void dated.refetch()} />;
  return (
    <div data-slot="widget-timeline" className="flex h-widget-timeline flex-col">
      <Calendar
        days={days}
        items={items}
        more={noMore}
        busy={dated.data === undefined}
        timeZone={timeZone}
        today={today}
        hours={hours}
        selected={null}
        labelOf={labelOf}
        onOpen={onOpen}
        chips={false}
        glance={glance}
      />
    </div>
  );
}

export default defineWidgetKind({
  slug: "timeline",
  icon: CalendarClockIcon,
  words,
  width: 1,
  several: false,
  rank: 3,
  options: {},
  Action: OpenDay,
  Body: Timeline,
});
