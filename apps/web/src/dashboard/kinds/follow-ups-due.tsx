import { copy, dueWords } from "@nextrole/shared";
import { BellRingIcon, CheckIcon } from "lucide-react";
import { useWaitingFollowUp } from "../../interactions/api";
import { defineWidgetKind } from "../kind";
import { showOption } from "../show";
import { WaitingRows } from "../WaitingRows";
import { RowActionButton } from "../WidgetRowActions";

const words = copy.dashboard.kinds.followUpsDue;

export default defineWidgetKind({
  slug: "followUpsDue",
  icon: BellRingIcon,
  words,
  span: 1,
  several: false,
  options: { show: showOption(words.shown) },
  Body: function FollowUpsDue({ options: { show } }) {
    const { mutateAsync: setFollowUp } = useWaitingFollowUp("followUpDue");
    return (
      <WaitingRows
        state="followUpDue"
        show={show}
        words={words}
        when={dueWords}
        actions={(row, write) => (
          <RowActionButton
            write={write}
            action="done"
            icon={CheckIcon}
            tooltip={words.done.tooltip}
            label={words.done.label(row.name)}
            onPress={() => write.run(() => setFollowUp({ row, followUp: null }), words.done.error)}
          />
        )}
      />
    );
  },
});
