import { copy } from "@nextrole/shared";
import { CheckIcon, CircleCheckIcon } from "lucide-react";
import { ActionButton } from "./Actions";
import { useConfirmPulse } from "./confirm-pulse";
import { IconSwap } from "./IconSwap";
import { useRecordActionRoom } from "./RecordLayout";

const words = copy.records.notes;

export function DoneAction({ done, busy, reopen = words.markNotDone.label, onPress }: { done: boolean; busy: boolean; reopen?: string; onPress: () => void }) {
  const room = useRecordActionRoom();
  const pulse = useConfirmPulse(done);
  const mark = done ? (
    <CircleCheckIcon data-slot="done-mark" data-confirm={pulse["data-confirm"]} onAnimationEnd={pulse.onAnimationEnd} className="fill-primary text-primary-foreground [&_circle]:stroke-primary" />
  ) : (
    CheckIcon
  );
  const icon = <IconSwap state={done} icon={mark} />;
  return <ActionButton action={{ label: done ? reopen : words.markDone.tooltip, text: words.markDone.button, icon, primary: !done, pressed: done, busy, onClick: onPress }} labeled={room} />;
}
