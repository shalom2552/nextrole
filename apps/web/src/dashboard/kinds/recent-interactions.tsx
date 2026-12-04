import { copy, type EntityRecord, interactionType, momentWords, type Option } from "@nextrole/shared";
import { bothLoaded } from "../../api/query-client";
import { Loaded } from "../../components/LoadError";
import { entityIcon } from "../../entities/look";
import { listPath } from "../../entities/paths";
import { useToday } from "../../hooks/use-today";
import { useRecentInteractions } from "../../interactions/api";
import { InteractionRow, mediumList } from "../../interactions/InteractionRow";
import { useListDefinition, useOptionList } from "../../option-lists/api";
import { defineWidgetKind } from "../kind";
import { OpenButton } from "../OpenButton";
import { showOption } from "../show";
import { useNarrowRows, WidgetList } from "../WidgetList";
import { WidgetLoading } from "../WidgetLoading";

const words = copy.dashboard.kinds.recentInteractions;

const recordId = (record: { id: string }) => record.id;

export default defineWidgetKind({
  slug: "recentInteractions",
  icon: entityIcon(interactionType),
  words,
  span: 1,
  several: false,
  options: { show: showOption(words.shown) },
  Action: ({ title }) => <OpenButton title={title} words={words} to={listPath(interactionType)} where={interactionType.labels.title.many} />,
  Body: function RecentInteractions({ options: { show } }) {
    const recent = useRecentInteractions();
    const media = useOptionList(useListDefinition(mediumList));
    const today = useToday();
    return (
      <Loaded query={bothLoaded(recent, media)} title={words.loadError} inline className="p-card" loading={<WidgetLoading show={show} />}>
        {({ interactions }) => (
          <WidgetList items={interactions} rowKey={recordId} show={show} empty={words.empty} adds={interactionType} more={null}>
            {(record) => <RecentRow key={record.id} record={record} options={media.data} date={momentWords(String(record.values.occurredAt), today)} />}
          </WidgetList>
        )}
      </Loaded>
    );
  },
});

function RecentRow({ record, options, date }: { record: EntityRecord; options: readonly Option[] | undefined; date: string }) {
  return <InteractionRow record={record} options={options} phone={useNarrowRows()} date={date} />;
}
