import { daysSince, type NoticeState, recordKey, type WaitingRow, type WaitingRows as WaitingAnswer } from "@nextrole/shared";
import type { ReactNode } from "react";
import { Loaded } from "../components/LoadError";
import { useToday } from "../hooks/use-today";
import { useWaitingRows } from "../interactions/api";
import { WidgetList, WidgetRecordRow } from "./WidgetList";
import { WidgetLoading } from "./WidgetLoading";
import type { RowWrite } from "../components/RowActions";
import type { WhenTone } from "../components/when-tone";

type When = (at: string, today: string) => string;

export const sinceWords =
  (since: (days: number) => string): When =>
  (at, today) =>
    since(daysSince(at, today));

type WaitingRowOf<State extends NoticeState> = WaitingAnswer["states"][State]["rows"][number];

interface WaitingRowsProps<State extends NoticeState> {
  state: State;
  show: number;
  words: { loadError: string; empty: { title: string; description: string } };
  when: When;
  tone?: (at: string, today: string) => WhenTone;
  actions?: (row: WaitingRowOf<State>, write: RowWrite) => ReactNode;
}

const rowKey = ({ record }: WaitingRow) => recordKey(record);

export function WaitingRows<State extends NoticeState>({ state, show, words, when, tone, actions }: WaitingRowsProps<State>) {
  const query = useWaitingRows();
  const today = useToday();
  return (
    <Loaded query={query} title={words.loadError} inline className="p-card" loading={<WidgetLoading show={show} />}>
      {({ states }) => {
        const cut: WaitingAnswer["states"][State] = states[state];
        return (
          <WidgetList items={cut.rows} rowKey={rowKey} total={cut.total} show={show} empty={words.empty}>
            {(row: WaitingRowOf<State>) => (
              <WidgetRecordRow
                key={rowKey(row)}
                record={row.record}
                title={row.name}
                detail={row.detail}
                when={when(row.at, today)}
                tone={tone?.(row.at, today)}
                actions={actions && ((write) => actions(row, write))}
              />
            )}
          </WidgetList>
        );
      }}
    </Loaded>
  );
}
