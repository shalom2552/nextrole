import { copy } from "@nextrole/shared";
import { ReplyIcon } from "lucide-react";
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
  Body: ({ options: { show } }) => <WaitingRows state="waitingOnMe" show={show} words={words} when={when} />,
});
