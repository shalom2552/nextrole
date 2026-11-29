import { copy, type NoticeState } from "@nextrole/shared";
import type { LucideIcon } from "lucide-react";
import { linkingAll, useLogInteraction, useWaitingFollowUp } from "../interactions/api";
import { FollowUpDayMenu } from "./FollowUpDayMenu";
import { WaitingRows } from "./WaitingRows";
import { RowActionButton } from "../components/RowActions";

interface ThreadWords {
  loadError: string;
  empty: { title: string; description: string };
  log: { tooltip: string; label: (name: string) => string };
  later: { tooltip: string; label: (name: string) => string; error: string };
}

interface ThreadRowsProps {
  state: Exclude<NoticeState, "followUpDue">;
  show: number;
  words: ThreadWords;
  when: (at: string, today: string) => string;
  logIcon: LucideIcon;
}

export function ThreadRows({ state, show, words, when, logIcon }: ThreadRowsProps) {
  const { mutateAsync: log } = useLogInteraction();
  const { mutateAsync: setFollowUp } = useWaitingFollowUp(state);
  return (
    <WaitingRows
      state={state}
      show={show}
      words={words}
      when={when}
      actions={(row, write) => (
        <>
          <RowActionButton
            write={write}
            action="log"
            icon={logIcon}
            tooltip={words.log.tooltip}
            label={words.log.label(row.name)}
            onPress={() => write.run(() => log({ values: { kind: "message", direction: "outgoing", ...linkingAll(row.records) }, leaves: { state, row } }))}
          />
          <FollowUpDayMenu
            write={write}
            action="later"
            tooltip={words.later.tooltip}
            label={words.later.label(row.name)}
            error={words.later.error}
            submit={copy.dashboard.days.set}
            kept={row.followUp}
            onPick={(followUp) => setFollowUp({ row, followUp })}
          />
        </>
      )}
    />
  );
}
