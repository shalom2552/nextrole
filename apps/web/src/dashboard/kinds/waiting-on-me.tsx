import { copy } from "@nextrole/shared";
import { ReplyIcon } from "lucide-react";
import { defineWidgetKind } from "../kind";
import { showOption } from "../show";
import { threadRows, WaitingRows } from "../WaitingRows";

const words = copy.dashboard.kinds.waitingOnMe;

const rows = threadRows("waitingOnMe", words.since);

export default defineWidgetKind({
  slug: "waitingOnMe",
  icon: ReplyIcon,
  words,
  span: 1,
  several: false,
  options: { show: showOption(words.shown) },
  Body: ({ options: { show } }) => <WaitingRows show={show} words={words} rows={rows} />,
});
