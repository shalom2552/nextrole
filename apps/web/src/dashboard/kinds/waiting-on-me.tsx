import { copy } from "@nextrole/shared";
import { ReplyIcon } from "lucide-react";
import { useWaitingFollowUp } from "../../interactions/api";
import { FollowUpDayMenu } from "../FollowUpDayMenu";
import { defineWidgetKind } from "../kind";
import { showOption } from "../show";
import { sinceWords, WaitingRows } from "../WaitingRows";

const words = copy.dashboard.kinds.waitingOnMe;

const when = sinceWords(words.since);

export default defineWidgetKind({
  slug: "waitingOnMe",
  icon: ReplyIcon,
  words,
  span: 1,
  several: false,
  options: { show: showOption(words.shown) },
  Body: function WaitingOnMe({ options: { show } }) {
    const { mutateAsync: setFollowUp } = useWaitingFollowUp("waitingOnMe");
    return (
      <WaitingRows
        state="waitingOnMe"
        show={show}
        words={words}
        when={when}
        actions={(row, write) => (
          <FollowUpDayMenu
            write={write}
            action="later"
            tooltip={words.later.tooltip}
            label={words.later.label(row.name)}
            error={words.later.error}
            kept={null}
            onPick={(followUp) => setFollowUp({ row, followUp })}
          />
        )}
      />
    );
  },
});
