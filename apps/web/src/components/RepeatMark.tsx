import { readReminder, repeatWords, whenDay } from "@nextrole/shared";
import { RepeatIcon } from "lucide-react";

export function RepeatMark({ value }: { value: unknown }) {
  const rule = readReminder(value);
  const words = rule && rule.repeat !== "never" ? repeatWords(rule, whenDay(rule)) : null;
  return words ? <RepeatIcon role="img" aria-label={words} className="inline size-icon shrink-0 align-text-bottom text-muted-foreground" /> : null;
}
