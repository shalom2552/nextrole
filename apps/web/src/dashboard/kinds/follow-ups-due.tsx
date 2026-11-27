import { copy, daysSince, type WaitingList } from "@nextrole/shared";
import { BellRingIcon } from "lucide-react";
import { defineWidgetKind } from "../kind";
import { showOption } from "../show";
import { type WaitingRow, WaitingRows } from "../WaitingRows";

const words = copy.dashboard.kinds.followUpsDue;
const due = copy.app.notifications.followUpDue;

const rows = (list: WaitingList, today: string): WaitingRow[] =>
  list.subjects
    .filter((subject) => subject.state === "followUpDue")
    .toSorted((a, b) => Date.parse(a.cause.at) - Date.parse(b.cause.at) || a.name.localeCompare(b.name))
    .map(({ type, id, cause, followUp, name }) => {
      const days = daysSince(cause.at, today);
      return { key: `${type}:${id}`, record: { type, id }, title: name, detail: followUp?.note, when: days === 0 ? due.dueToday : due.overdue(days) };
    });

export default defineWidgetKind({
  slug: "followUpsDue",
  icon: BellRingIcon,
  words,
  span: 1,
  several: false,
  options: { show: showOption(words.shown) },
  Body: ({ options: { show } }) => <WaitingRows show={show} words={words} rows={rows} />,
});
