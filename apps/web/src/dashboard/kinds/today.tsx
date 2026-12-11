import { copy, type DatedItem, taskType } from "@nextrole/shared";
import { CalendarCheckIcon } from "lucide-react";
import { browserTimeZone } from "../../api/client";
import { todayRowKey, useTodayCut, useTodayTicksForgotten } from "../../calendar/api";
import { whenOf } from "../../calendar/DayTasks";
import { calendarPath } from "../../calendar/paths";
import { Loaded } from "../../components/LoadError";
import { entityLooks } from "../../entities/look";
import { useToday } from "../../hooks/use-today";
import { useWeekStart } from "../../settings/api";
import { TaskTick } from "../../tasks/TaskTick";
import { defineWidgetKind, type WidgetBodyProps } from "../kind";
import { OpenButton } from "../OpenButton";
import { showOption } from "../show";
import { WidgetList, WidgetRecordRow } from "../WidgetList";
import { WidgetLoading } from "../WidgetLoading";

const words = copy.dashboard.kinds.today;

const BlockIcon = entityLooks.blocks.icon;

function OpenCalendar({ title }: WidgetBodyProps<{ show: number }>) {
  return <OpenButton title={title} words={words} to={calendarPath} where={copy.app.nav.calendar} />;
}

export default defineWidgetKind({
  slug: "today",
  icon: CalendarCheckIcon,
  words,
  width: 1,
  several: false,
  rank: 1,
  options: { show: showOption(words.shown) },
  Action: OpenCalendar,
  Body: function Today({ options: { show } }) {
    const today = useToday();
    const timeZone = browserTimeZone();
    const weekStart = useWeekStart();
    const query = useTodayCut({ show, today, timeZone, weekStart });
    useTodayTicksForgotten();
    return (
      <Loaded query={query} title={words.loadError} loading={<WidgetLoading show={show} />}>
        {({ items, total }) => (
          <WidgetList items={items} rowKey={todayRowKey} total={total} show={show} empty={words.empty} adds={taskType} addSearch={{ day: today }}>
            {(item: DatedItem) => {
              const when = whenOf(item, today, timeZone);
              const task = item.type === taskType.slug;
              return (
                <WidgetRecordRow
                  key={todayRowKey(item)}
                  record={{ type: item.type, id: item.id }}
                  title={item.title}
                  when={when.text}
                  tone={when.tone}
                  done={item.done === true}
                  lead={
                    task ? (
                      <TaskTick task={{ id: item.id, title: item.title, done: item.done === true, due: item.rule ?? null }} />
                    ) : (
                      <BlockIcon aria-hidden className="size-row-lead text-muted-foreground" />
                    )
                  }
                />
              );
            }}
          </WidgetList>
        )}
      </Loaded>
    );
  },
});
