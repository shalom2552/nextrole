import { copy, dueWords } from "@nextrole/shared";
import { BellRingIcon, CheckIcon } from "lucide-react";
import { useWaitingFollowUp } from "../../interactions/api";
import { defineWidgetKind } from "../kind";
import { showOption } from "../show";
import { DayMenu } from "../DayMenu";
import { followUpAt } from "../days";
import { WaitingRows } from "../WaitingRows";
import { RowActionButton } from "../../components/RowActions";
import { dueTone } from "../../components/when-tone";

const words = copy.dashboard.kinds.followUpsDue;

export default defineWidgetKind({
  slug: "followUpsDue",
  icon: BellRingIcon,
  words,
  width: 1,
  several: false,
  rank: 8,
  hidesWhenEmpty: true,
  options: { show: showOption(words.shown) },
  Body: function FollowUpsDue({ options: { show } }) {
    const { mutateAsync: setFollowUp } = useWaitingFollowUp("followUpDue");
    return (
      <WaitingRows
        state="followUpDue"
        show={show}
        words={words}
        when={dueWords}
        tone={dueTone}
        actions={(row, write) => (
          <>
            <RowActionButton
              write={write}
              action="done"
              icon={CheckIcon}
              tooltip={words.done.tooltip}
              label={words.done.label(row.name)}
              onPress={() => write.run(() => setFollowUp({ row, followUp: null }), words.done.error)}
            />
            <DayMenu
              write={write}
              action="push"
              tooltip={words.push.tooltip}
              label={words.push.label(row.name)}
              error={words.push.error}
              submit={copy.dashboard.days.push}
              kept={row.followUp}
              onPick={(at) => setFollowUp({ row, followUp: followUpAt(at, row.followUp) })}
            />
          </>
        )}
      />
    );
  },
});
