import { daysSince, type NoticeState, sharedThreads, type WaitingList } from "@nextrole/shared";
import { Loaded } from "../components/LoadError";
import { useToday } from "../hooks/use-today";
import { useWaitingList } from "../interactions/api";
import { WidgetList, type WidgetRecordRowProps, WidgetRecordRow } from "./WidgetList";
import { WidgetLoading } from "./WidgetLoading";

export interface WaitingRow extends WidgetRecordRowProps {
  key: string;
}

type Rows = (list: WaitingList, today: string) => readonly WaitingRow[];

export const threadRows =
  (state: Exclude<NoticeState, "followUpDue">, since: (days: number) => string): Rows =>
  (list, today) =>
    sharedThreads(list.subjects, state)
      .map(({ thread, cause, record }) => ({
        key: thread,
        record,
        title: list.subjects.find((subject) => subject.type === record.type && subject.id === record.id)?.name ?? "",
        detail: list.messages[thread],
        when: since(daysSince(cause.at, today)),
        at: Date.parse(cause.at),
      }))
      .toSorted((a, b) => a.at - b.at || a.title.localeCompare(b.title));

interface WaitingRowsProps {
  show: number;
  words: { loadError: string; empty: { title: string; description: string } };
  rows: Rows;
}

export function WaitingRows({ show, words, rows }: WaitingRowsProps) {
  const query = useWaitingList();
  const today = useToday();
  return (
    <Loaded query={query} title={words.loadError} inline className="p-card" loading={<WidgetLoading />}>
      {(list) => (
        <WidgetList items={rows(list, today)} show={show} empty={words.empty}>
          {({ key, ...row }) => <WidgetRecordRow key={key} {...row} />}
        </WidgetList>
      )}
    </Loaded>
  );
}
