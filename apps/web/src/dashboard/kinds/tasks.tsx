import { copy, type OpenTask, repeatWords, taskType, whenDay, whenText } from "@nextrole/shared";
import { openTaskKey, useOpenTasks, useOpenTasksTicksForgotten } from "../../calendar/api";
import { Loaded } from "../../components/LoadError";
import { useSteadyOrder } from "../../components/steady-order";
import { dueTone } from "../../components/when-tone";
import { dayTimeText } from "../../entities/fields/cells";
import { entityLooks } from "../../entities/look";
import { listPath } from "../../entities/paths";
import { useToday } from "../../hooks/use-today";
import { TaskTick } from "../../tasks/TaskTick";
import { defineWidgetKind, type WidgetBodyProps } from "../kind";
import { OpenButton } from "../OpenButton";
import { showOption } from "../show";
import { WidgetList, WidgetRecordRow } from "../WidgetList";
import { WidgetLoading } from "../WidgetLoading";

const words = copy.dashboard.kinds.tasks;

function OpenTasksPage({ title }: WidgetBodyProps<{ show: number }>) {
  return <OpenButton title={title} words={words} to={listPath(taskType)} where={taskType.labels.title.many} />;
}

function TaskRows({ items, total, show }: { items: readonly OpenTask[]; total: number; show: number }) {
  const today = useToday();
  const shown = useSteadyOrder(items, openTaskKey);
  return (
    <WidgetList items={shown} rowKey={openTaskKey} total={total} show={show} empty={words.empty} adds={taskType}>
      {(task: OpenTask) => {
        const done = task.done === true;
        return (
          <WidgetRecordRow
            key={openTaskKey(task)}
            record={{ type: task.type, id: task.id }}
            title={task.title}
            detail={task.rule && repeatWords(task.rule, whenDay(task.rule))}
            when={dayTimeText(task.due, today) ?? ""}
            tone={done ? "done" : task.due ? dueTone(whenText(task.due), today) : "due"}
            done={done}
            lead={<TaskTick task={{ id: task.id, title: task.title, done, due: task.due }} />}
          />
        );
      }}
    </WidgetList>
  );
}

export default defineWidgetKind({
  slug: "tasks",
  icon: entityLooks.tasks.icon,
  words,
  width: 1,
  several: false,
  rank: 2,
  options: { show: showOption(words.shown) },
  Action: OpenTasksPage,
  Body: function Tasks({ options: { show } }) {
    const query = useOpenTasks();
    useOpenTasksTicksForgotten();
    return (
      <Loaded query={query} title={words.loadError} loading={<WidgetLoading show={show} />}>
        {({ items, total }) => <TaskRows items={items} total={total} show={show} />}
      </Loaded>
    );
  },
});
