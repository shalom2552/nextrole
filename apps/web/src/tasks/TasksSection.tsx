import { copy, type EntityRecord, type EntityType, type EntityValues, listFieldsOf, recordOrder, resolveEntityType, taskDayField, taskLinkField, taskType } from "@nextrole/shared";
import { Loaded, LoadingBlock } from "../components/LoadError";
import { RecordSectionEmpty } from "../components/RecordLayout";
import { TitledCard } from "../components/TitledCard";
import { useDependents } from "../entities/api";
import { ReminderCell } from "../entities/fields/cells";
import { useToday } from "../hooks/use-today";
import { LinkedRecordRow } from "../links/LinkedRecordRow";
import { AddTaskRow } from "./AddTaskRow";
import { TaskTick } from "./TaskTick";
import { tickable } from "./use-tick";

const toDo = recordOrder({ field: "day", direction: "asc" }, listFieldsOf(resolveEntityType(taskType, [])), { options: () => [], linked: () => [] });
const isDone = (record: EntityRecord) => taskType.done?.is(record.values) ?? false;
const order = (a: EntityRecord, b: EntityRecord) => Number(isDone(a)) - Number(isDone(b)) || toDo(a, b);

function linkTo(of: EntityType, id: string): EntityValues | undefined {
  const field = taskLinkField(of.slug);
  return field && { [field.key]: id };
}

export function TasksSection({ of, id }: { of: EntityType; id: string }) {
  const list = useDependents(of, id, taskType);
  const link = linkTo(of, id);
  const today = useToday();
  const rows = list.data?.toSorted(order);
  const { labels } = taskType;
  return (
    <TitledCard title={labels.title.many} count={rows?.length || undefined} flush={link !== undefined || (rows?.length ?? 0) > 0}>
      {link && <AddTaskRow values={link} inCard />}
      <Loaded query={list} title={copy.common.loadError(labels.title.many)} inline loading={<LoadingBlock size="row" />}>
        {() =>
          rows && rows.length > 0 ? (
            <ul className="flex flex-col">
              {rows.map((record) => {
                const task = tickable(record);
                return (
                  <LinkedRecordRow
                    key={record.id}
                    type={taskType}
                    id={record.id}
                    title={task.title}
                    avatar={false}
                    done={task.done}
                    lead={<TaskTick task={task} />}
                    trailing={<ReminderCell field={taskDayField} value={record.values[taskDayField.key]} values={record.values} today={today} />}
                    inCard
                  />
                );
              })}
            </ul>
          ) : (
            !link && <RecordSectionEmpty>{copy.common.components.record.empty(labels)}</RecordSectionEmpty>
          )
        }
      </Loaded>
    </TitledCard>
  );
}
