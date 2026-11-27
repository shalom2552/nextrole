import { copy } from "@nextrole/shared";
import { AlarmClockIcon } from "lucide-react";
import { defineWidgetKind } from "../kind";
import { showOption } from "../show";
import { sinceWords, WaitingRows } from "../WaitingRows";

const words = copy.dashboard.kinds.quiet;

const when = sinceWords(words.since);

export default defineWidgetKind({
  slug: "quiet",
  icon: AlarmClockIcon,
  words,
  span: 1,
  several: false,
  options: { show: showOption(words.shown) },
  Body: ({ options: { show } }) => <WaitingRows state="quiet" show={show} words={words} when={when} />,
});
