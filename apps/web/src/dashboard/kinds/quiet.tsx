import { copy } from "@nextrole/shared";
import { AlarmClockIcon } from "lucide-react";
import { defineWidgetKind } from "../kind";
import { showOption } from "../show";
import { threadRows, WaitingRows } from "../WaitingRows";

const words = copy.dashboard.kinds.quiet;

const rows = threadRows("quiet", words.since);

export default defineWidgetKind({
  slug: "quiet",
  icon: AlarmClockIcon,
  words,
  span: 1,
  several: false,
  options: { show: showOption(words.shown) },
  Body: ({ options: { show } }) => <WaitingRows show={show} words={words} rows={rows} />,
});
