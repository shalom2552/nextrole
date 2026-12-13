import { clockMinutes, copy, type DatedItem, entityTypeOf, entityTypes, isBlockItem, resolveEntityType, settingDefaults, zonedWall } from "@nextrole/shared";
import { useNavigate } from "@tanstack/react-router";
import { CalendarClockIcon } from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import { cn } from "@/lib/utils";
import { browserTimeZone } from "../../api/client";
import { Calendar, type CalendarGlance, itemLabel, nounsOf } from "../../calendar/Calendar";
import { useDated } from "../../calendar/api";
import { withoutTasks } from "../../calendar/DayTasks";
import { blockInDay, calendarPath } from "../../calendar/paths";
import { LoadError } from "../../components/LoadError";
import { recordPath } from "../../entities/paths";
import { useBelow } from "../../hooks/use-below";
import { useToday } from "../../hooks/use-today";
import { useSettings } from "../../settings/api";
import { defineWidgetKind, type WidgetBodyProps, type WidgetPickOption } from "../kind";
import { OpenButton } from "../OpenButton";

const words = copy.dashboard.kinds.timeline;
const dayView = { view: "day" };
const nounOf = nounsOf(entityTypes.map((type) => resolveEntityType(type, [])));
const noMore = {};
const sizes = ["compact", "tall", "day"] as const;
type Size = (typeof sizes)[number];
const sizeOption: WidgetPickOption<Size> = { label: words.size, choices: sizes.map((value) => ({ value, label: words.sizes[value] })), default: "compact" };

function OpenDay({ title }: WidgetBodyProps<{ size: Size }>) {
  return <OpenButton title={title} words={words} to={calendarPath} search={dayView} where={copy.app.nav.calendar} />;
}

function Timeline({ options: { size } }: WidgetBodyProps<{ size: Size }>) {
  const navigate = useNavigate();
  const today = useToday();
  const timeZone = browserTimeZone();
  const settings = useSettings().data ?? settingDefaults;
  const { weekStart } = settings;
  const range = useMemo(() => ({ from: today, to: today, timeZone, weekStart }), [today, weekStart, timeZone]);
  const dated = useDated(range);
  const fits = size === "day";
  const scrolls = !useBelow("md") && !fits;
  const [opens] = useState(() => Math.max(0, Math.floor(zonedWall(new Date().toISOString(), timeZone).minutes / 60) * 60 - 60));
  const hours = useMemo(() => ({ from: clockMinutes(settings.calendarFrom), to: clockMinutes(settings.calendarTo) }), [settings.calendarFrom, settings.calendarTo]);
  const items = useMemo(() => withoutTasks(dated.data?.items ?? []), [dated.data]);
  const days = useMemo(() => [today], [today]);
  const labelOf = useCallback((item: DatedItem) => itemLabel(item, nounOf(item), timeZone), [timeZone]);
  const onOpen = useCallback(
    (opened: DatedItem) => {
      if (isBlockItem(opened)) {
        void navigate({ to: calendarPath, search: blockInDay(opened, today) });
        return;
      }
      const type = entityTypeOf(opened.type);
      if (type) void navigate({ to: recordPath(type, opened.id) });
    },
    [navigate, today],
  );
  const glance = useMemo<CalendarGlance>(() => ({ opens, scrolls, fits, onEmpty: (day) => void navigate({ to: calendarPath, search: { ...dayView, day } }) }), [opens, scrolls, fits, navigate]);
  if (dated.isError && dated.data === undefined) return <LoadError inline title={words.loadError} error={dated.error} onRetry={() => void dated.refetch()} />;
  return (
    <div data-slot="widget-timeline" className={cn("flex flex-col", size === "compact" ? "h-widget-timeline" : "h-widget-timeline-tall")}>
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
  options: { size: sizeOption },
  Action: OpenDay,
  Body: Timeline,
});
