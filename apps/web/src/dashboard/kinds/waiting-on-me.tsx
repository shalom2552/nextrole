import { copy } from "@nextrole/shared";
import { MessageSquarePlusIcon, ReplyIcon } from "lucide-react";
import { defineWidgetKind } from "../kind";
import { showOption } from "../show";
import { ThreadRows } from "../ThreadRows";
import { sinceWords } from "../WaitingRows";

const words = copy.dashboard.kinds.waitingOnMe;

const when = sinceWords(words.since);

export default defineWidgetKind({
  slug: "waitingOnMe",
  icon: ReplyIcon,
  words,
  width: 1,
  several: false,
  options: { show: showOption(words.shown) },
  Body: ({ options: { show } }) => <ThreadRows state="waitingOnMe" show={show} words={words} when={when} logIcon={MessageSquarePlusIcon} />,
});
