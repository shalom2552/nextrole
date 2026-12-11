import { copy } from "@nextrole/shared";
import { CheckIcon, CircleCheckIcon } from "lucide-react";
import { useBelow } from "../hooks/use-below";
import { ActionButton } from "./Actions";

const words = copy.records.notes;

export function DoneAction({ done, busy, reopen = words.markNotDone.label, onPress }: { done: boolean; busy: boolean; reopen?: string; onPress: () => void }) {
  const narrow = useBelow("sm");
  const icon = done ? <CircleCheckIcon data-slot="done-mark" className="fill-primary text-primary-foreground [&_circle]:stroke-primary" /> : CheckIcon;
  return <ActionButton action={{ label: done ? reopen : words.markDone.tooltip, text: words.markDone.button, icon, primary: !done, pressed: done, busy, onClick: onPress }} labeled={!narrow} />;
}
