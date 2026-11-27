import { copy, daysSince, sharedThreads, type WaitingList } from "@nextrole/shared";
import { ReplyIcon } from "lucide-react";
import { defineWidgetKind } from "../kind";
import { showOption } from "../show";
import { type WaitingRow, WaitingRows } from "../WaitingRows";

const words = copy.dashboard.kinds.waitingOnMe;

const rows = (list: WaitingList, today: string): WaitingRow[] =>
  sharedThreads(list.subjects, "waitingOnMe")
    .map(({ thread, cause, record }) => ({
      key: thread,
      record,
      title: list.subjects.find((subject) => subject.type === record.type && subject.id === record.id)?.name ?? "",
      detail: list.messages[thread],
      when: words.since(daysSince(cause.at, today)),
      at: Date.parse(cause.at),
    }))
    .toSorted((a, b) => a.at - b.at || a.title.localeCompare(b.title));

export default defineWidgetKind({
  slug: "waitingOnMe",
  icon: ReplyIcon,
  words,
  span: 1,
  several: false,
  options: { show: showOption(words.shown) },
  Body: ({ options: { show } }) => <WaitingRows show={show} words={words} rows={rows} />,
});
