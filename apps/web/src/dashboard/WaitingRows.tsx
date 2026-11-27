import { daysSince, type NoticeState } from "@nextrole/shared";
import { Loaded } from "../components/LoadError";
import { useToday } from "../hooks/use-today";
import { useWaitingRows } from "../interactions/api";
import { WidgetList, WidgetRecordRow } from "./WidgetList";
import { WidgetLoading } from "./WidgetLoading";

type When = (at: string, today: string) => string;

export const sinceWords =
  (since: (days: number) => string): When =>
  (at, today) =>
    since(daysSince(at, today));

interface WaitingRowsProps {
  state: NoticeState;
  show: number;
  words: { loadError: string; empty: { title: string; description: string } };
  when: When;
}

export function WaitingRows({ state, show, words, when }: WaitingRowsProps) {
  const query = useWaitingRows();
  const today = useToday();
  return (
    <Loaded query={query} title={words.loadError} inline className="p-card" loading={<WidgetLoading />}>
      {({ states }) => (
        <WidgetList items={states[state].rows} total={states[state].total} show={show} empty={words.empty}>
          {({ record, name, at, detail }) => <WidgetRecordRow key={`${record.type}:${record.id}`} record={record} title={name} detail={detail} when={when(at, today)} />}
        </WidgetList>
      )}
    </Loaded>
  );
}
