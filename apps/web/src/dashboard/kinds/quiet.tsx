import { applicationType, copy, type ListFilter, waitingField } from "@nextrole/shared";
import { HourglassIcon, SendIcon } from "lucide-react";
import { listPath } from "../../entities/paths";
import { defineWidgetKind } from "../kind";
import { OpenButton } from "../OpenButton";
import { showOption } from "../show";
import { ThreadRows } from "../ThreadRows";
import { sinceWords } from "../WaitingRows";

const words = copy.dashboard.kinds.quiet;

const when = sinceWords(words.since);

const quietFilters: ListFilter[] = [{ field: waitingField.key, type: "fixed", values: ["quiet"] }];

export default defineWidgetKind({
  slug: "quiet",
  icon: HourglassIcon,
  words,
  width: 1,
  several: false,
  rank: 10,
  hidesWhenEmpty: true,
  options: { show: showOption },
  Action: ({ title }) => <OpenButton title={title} words={words} to={listPath(applicationType)} search={{ filters: quietFilters }} where={applicationType.labels.title.many} />,
  Body: ({ options: { show } }) => <ThreadRows show={show} words={words} when={when} logIcon={SendIcon} />,
});
