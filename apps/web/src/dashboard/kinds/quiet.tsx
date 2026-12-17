import { copy } from "@nextrole/shared";
import { HourglassIcon, SendIcon } from "lucide-react";
import { defineWidgetKind } from "../kind";
import { showOption } from "../show";
import { ThreadRows } from "../ThreadRows";
import { sinceWords } from "../WaitingRows";

const words = copy.dashboard.kinds.quiet;

const when = sinceWords(words.since);

export default defineWidgetKind({
  slug: "quiet",
  icon: HourglassIcon,
  words,
  width: 1,
  several: false,
  rank: 10,
  hidesWhenEmpty: true,
  options: { show: showOption(words.shown) },
  Body: ({ options: { show } }) => <ThreadRows show={show} words={words} when={when} logIcon={SendIcon} />,
});
