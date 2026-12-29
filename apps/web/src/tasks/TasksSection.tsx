import { copy, type EntityRecord, type EntityType, type EntityValues, linkableTypeOf, listFieldsOf, recordOrder, resolveEntityType, taskDayField, taskType } from "@nextrole/shared";
import { Loaded, LoadingBlock } from "../components/LoadError";
import { RecordSectionEmpty } from "../components/RecordLayout";
import { useSteadyOrder } from "../components/steady-order";
import { TitledCard } from "../components/TitledCard";
import { useDependents } from "../entities/api";
import { ReminderCell } from "../entities/fields/cells";
import { useToday } from "../hooks/use-today";
import { LinkedRecordRow } from "../links/LinkedRecordRow";
import { AddTaskRow } from "./AddTaskRow";
import { TaskTick, useShownDone } from "./TaskTick";
import { isTaskDone, tickable } from "./use-tick";

const toDo = recordOrder({ field: "day", direction: "asc" }, listFieldsOf(resolveEntityType(taskType, [])), { options: () => [], linked: () => [] });
const order = (a: EntityRecord, b: EntityRecord) => Number(isTaskDone(a)) - Number(isTaskDone(b)) || toDo(a, b);
const recordId = (record: EntityRecord) => record.id;

const linksField = taskType.fields.find((field) => field.kind === "recordLinks");

function linkTo(of: EntityType, id: string): EntityValues | undefined {
  return linksField && linkableTypeOf(of.slug) ? { [linksField.key]: [{ type: of.slug, id }] } : undefined;
}

function TaskRecordRow({ record, today }: { record: EntityRecord; today: string }) {
  const task = tickable(record);
  const { done } = useShownDone(task);
  return (
    <LinkedRecordRow
      type={taskType}
      id={record.id}
      title={task.title}
      avatar={false}
      done={done}
      lead={<TaskTick task={task} />}
      trailing={<ReminderCell field={taskDayField} value={record.values[taskDayField.key]} values={record.values} today={today} />}
      inCard
    />
  );
}

function TaskRecordRows({ records }: { records: readonly EntityRecord[] }) {
  const today = useToday();
  const shown = useSteadyOrder(records, recordId);
  return (
    <ul className="flex flex-col">
      {shown.map((record) => (
        <TaskRecordRow key={record.id} record={record} today={today} />
      ))}
    </ul>
  );
}

export function TasksSection({ of, id }: { of: EntityType; id: string }) {
  const list = useDependents(of, id, taskType);
  const link = linkTo(of, id);
  const rows = list.data?.toSorted(order);
  const { labels } = taskType;
  return (
    <TitledCard title={labels.title.many} count={rows?.length || undefined} flush={link !== undefined || (rows?.length ?? 0) > 0}>
      {link && <AddTaskRow values={link} inCard />}
      <Loaded query={list} title={copy.common.loadError(labels.title.many)} inline loading={<LoadingBlock size="row" />}>
        {() => (rows && rows.length > 0 ? <TaskRecordRows records={rows} /> : !link && <RecordSectionEmpty>{copy.common.components.record.empty(labels)}</RecordSectionEmpty>)}
      </Loaded>
    </TitledCard>
  );
}
