import { copy, dueWords } from "@nextrole/shared";
import { BellRingIcon } from "lucide-react";
import { defineWidgetKind } from "../kind";
import { showOption } from "../show";
import { WaitingRows } from "../WaitingRows";

const words = copy.dashboard.kinds.followUpsDue;

export default defineWidgetKind({
  slug: "followUpsDue",
  icon: BellRingIcon,
  words,
  span: 1,
  several: false,
  options: { show: showOption(words.shown) },
  Body: ({ options: { show } }) => <WaitingRows state="followUpDue" show={show} words={words} when={dueWords} />,
});
