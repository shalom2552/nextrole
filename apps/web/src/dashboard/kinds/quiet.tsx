import { copy } from "@nextrole/shared";
import { AlarmClockIcon, SendIcon } from "lucide-react";
import { defineWidgetKind } from "../kind";
import { showOption } from "../show";
import { ThreadRows } from "../ThreadRows";
import { sinceWords } from "../WaitingRows";

const words = copy.dashboard.kinds.quiet;

const when = sinceWords(words.since);

export default defineWidgetKind({
  slug: "quiet",
  icon: AlarmClockIcon,
  words,
  span: 1,
  several: false,
  options: { show: showOption(words.shown) },
  Body: ({ options: { show } }) => <ThreadRows state="quiet" show={show} words={words} when={when} logIcon={SendIcon} />,
});
