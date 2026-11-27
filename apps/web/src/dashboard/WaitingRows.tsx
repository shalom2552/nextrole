import type { WaitingList } from "@nextrole/shared";
import { Loaded } from "../components/LoadError";
import { useToday } from "../hooks/use-today";
import { useWaitingList } from "../interactions/api";
import { WidgetList, type WidgetRecordRowProps, WidgetRecordRow } from "./WidgetList";
import { WidgetLoading } from "./WidgetLoading";

export interface WaitingRow extends WidgetRecordRowProps {
  key: string;
}

interface WaitingRowsProps {
  show: number;
  words: { loadError: string; empty: { title: string; description: string } };
  rows: (list: WaitingList, today: string) => readonly WaitingRow[];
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
