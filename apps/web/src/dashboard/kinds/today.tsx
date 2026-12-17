import { copy, type DatedItem, formatClockRange } from "@nextrole/shared";
import { Link } from "@tanstack/react-router";
import { CalendarCheckIcon, CalendarDaysIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { browserTimeZone } from "../../api/client";
import { todayRowKey, useTodayCut } from "../../calendar/api";
import { blockInDay, calendarPath } from "../../calendar/paths";
import { Loaded } from "../../components/LoadError";
import { useMinuteClock } from "../../hooks/use-minute-clock";
import { useToday } from "../../hooks/use-today";
import { usePaletteHex } from "../../option-lists/colors";
import { ColorDot } from "../../option-lists/OptionBadge";
import { useWeekStart } from "../../settings/api";
import { defineWidgetKind, type WidgetBodyProps } from "../kind";
import { OpenButton } from "../OpenButton";
import { showOption } from "../show";
import { WidgetList, WidgetRecordRow } from "../WidgetList";
import { WidgetLoading } from "../WidgetLoading";

const words = copy.dashboard.kinds.today;

const dayView = { view: "day" };

function OpenDay({ title }: WidgetBodyProps<{ show: number }>) {
  return <OpenButton title={title} words={words} to={calendarPath} search={dayView} where={copy.app.nav.calendar} />;
}

const openCalendar = (
  <Button asChild variant="outline">
    <Link to={calendarPath} search={dayView}>
      <CalendarDaysIcon />
      {words.openCalendar}
    </Link>
  </Button>
);

export default defineWidgetKind({
  slug: "today",
  icon: CalendarCheckIcon,
  words,
  width: 1,
  several: false,
  rank: 1,
  hidesWhenEmpty: true,
  options: { show: showOption(words.shown) },
  Action: OpenDay,
  Body: function Today({ options: { show } }) {
    const today = useToday();
    const timeZone = browserTimeZone();
    const weekStart = useWeekStart();
    const query = useTodayCut({ show, today, timeZone, weekStart });
    const now = useMinuteClock().getTime();
    const hexOf = usePaletteHex();
    return (
      <Loaded query={query} title={words.loadError} loading={<WidgetLoading show={show} />}>
        {({ items, total }) => (
          <WidgetList items={items} rowKey={todayRowKey} total={total} show={show} empty={words.empty} emptyAction={openCalendar}>
            {(block: DatedItem) => {
              const over = block.end !== null && Date.parse(block.end) <= now;
              return (
                <WidgetRecordRow
                  key={todayRowKey(block)}
                  record={{ type: block.type, id: block.id }}
                  link={{ to: calendarPath, search: blockInDay(block, today) }}
                  title={block.title}
                  when={block.at && block.end ? formatClockRange(block.at, block.end, timeZone) : ""}
                  tone={over ? "done" : "due"}
                  muted={over}
                  lead={<ColorDot hex={hexOf(block.color)} />}
                />
              );
            }}
          </WidgetList>
        )}
      </Loaded>
    );
  },
});
